-- =====================================================================
-- Lume Forte CRM — estrutura base
-- Regras de negócio e permissões ficam NO BANCO (não só na tela).
-- =====================================================================


-- ---------- Tipos ----------
create type public.papel as enum (
  'admin',       -- tudo, inclusive usuários e configurações
  'gestor',      -- gerencia a(s) unidade(s), vê relatórios
  'sdr',         -- qualifica leads
  'vendedor',    -- trabalha os próprios cards
  'engenharia',  -- projeto, homologação, instalação
  'posvenda',    -- atendimento após a instalação
  'financeiro',  -- pagamentos e contratos
  'leitura'      -- só visualiza
);
create type public.situacao_card as enum ('aberto', 'ganho', 'perdido');
create type public.tipo_etapa    as enum ('normal', 'ganho', 'perda');
create type public.tipo_atividade as enum ('ligacao', 'whatsapp', 'email', 'visita', 'reuniao', 'nota');
create type public.status_documento as enum ('rascunho', 'enviado', 'assinado', 'recusado', 'cancelado');

-- ---------- Empresa e unidades ----------
create table public.empresa (
  id            int primary key default 1 check (id = 1),
  razao_social  text,
  nome_fantasia text not null default 'Lume Forte',
  cnpj          text,
  endereco      text,
  cidade        text,
  uf            text,
  telefone      text,
  email         text
);
insert into public.empresa (id) values (1);

create table public.unidades (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null unique,
  cidade    text,
  uf        text,
  ativa     boolean not null default true,
  criado_em timestamptz not null default now()
);

-- ---------- Pessoas e permissões ----------
create table public.perfis (
  id         uuid primary key references auth.users on delete cascade,
  nome       text not null,
  email      text,
  telefone   text,
  papel      public.papel not null default 'leitura',
  unidade_id uuid references public.unidades,
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);

-- Uma lista única de permissões por papel (em vez de listas espalhadas pelo código)
create table public.permissoes (
  papel public.papel not null,
  acao  text not null,
  primary key (papel, acao)
);

-- Perfil do usuário logado (security definer: não depende da RLS de perfis)
create or replace function public.meu_perfil()
returns public.perfis
language sql stable security definer set search_path = public as $$
  select * from public.perfis where id = auth.uid() and ativo
$$;

create or replace function public.pode(p_acao text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.perfis p
    join public.permissoes x on x.papel = p.papel
    where p.id = auth.uid() and p.ativo and x.acao = p_acao
  )
$$;

-- Cria o perfil quando alguém é convidado/cadastrado no Supabase Auth.
-- Começa como 'leitura' e sem unidade: um admin libera o acesso.
create or replace function public.criar_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.perfis (id, nome, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email, '@', 1)), new.email);
  return new;
end $$;
create trigger trg_criar_perfil after insert on auth.users
  for each row execute function public.criar_perfil();

-- Ninguém muda o próprio papel, unidade ou status — só quem gerencia usuários.
-- Sem usuário logado (painel SQL do Supabase ou servidor com chave secreta) é permitido:
-- é assim que o primeiro admin é definido.
create or replace function public.proteger_perfil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and not public.pode('usuarios.gerenciar')
     and (new.papel is distinct from old.papel
          or new.unidade_id is distinct from old.unidade_id
          or new.ativo is distinct from old.ativo
          or new.id <> old.id) then
    raise exception 'Sem permissão para alterar papel, unidade ou status';
  end if;
  return new;
end $$;
create trigger trg_proteger_perfil before update on public.perfis
  for each row execute function public.proteger_perfil();

-- ---------- Funis e etapas ----------
create table public.funis (
  id    text primary key,          -- 'leads', 'vendas', 'engenharia', 'posvenda'
  nome  text not null,
  ordem int  not null
);

create table public.etapas (
  id          uuid primary key default gen_random_uuid(),
  funil_id    text not null references public.funis on delete cascade,
  nome        text not null,
  ordem       int  not null,
  tipo        public.tipo_etapa not null default 'normal',
  dias_alerta int,                 -- dias sem contato até o card ficar em alerta (null = sem alerta)
  instrucao   text,
  unique (funil_id, nome)
);

create table public.motivos_perda (
  id    text primary key,
  nome  text not null,
  ordem int  not null
);

-- ---------- Clientes e cards ----------
create table public.clientes (
  id                     uuid primary key default gen_random_uuid(),
  nome                   text not null,
  tipo_pessoa            text not null default 'pf' check (tipo_pessoa in ('pf', 'pj')),
  documento              text,     -- CPF/CNPJ: pedir só quando chegar a proposta/contrato (LGPD)
  telefone               text,
  email                  text,
  cep text, logradouro text, numero text, bairro text, cidade text, uf text,
  consentimento_marketing boolean not null default false,
  criado_por             uuid references public.perfis default auth.uid(),
  criado_em              timestamptz not null default now(),
  anonimizado_em         timestamptz
);

create sequence public.seq_card;
create table public.cards (
  id               uuid primary key default gen_random_uuid(),
  numero           bigint not null default nextval('public.seq_card') unique,
  cliente_id       uuid not null references public.clientes,
  unidade_id       uuid references public.unidades,
  responsavel_id   uuid references public.perfis default auth.uid(),
  sdr_id           uuid references public.perfis,
  origem           text,           -- site, indicacao, whatsapp, instagram, anuncio, loja, prospeccao, outro
  campanha         text,
  conta_luz        numeric(12,2),  -- R$ por mês
  consumo_kwh      numeric(12,2),
  potencia_kwp     numeric(8,2),
  valor            numeric(14,2),
  situacao         public.situacao_card not null default 'aberto',
  motivo_perda     text references public.motivos_perda,
  fechado_em       date,           -- data REAL da venda (relatórios, metas, comissões)
  agendado_em      timestamptz,
  ultimo_contato_em timestamptz,   -- alimentado pelas atividades, não por qualquer edição
  observacoes      text,
  criado_por       uuid references public.perfis default auth.uid(),
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  -- regras que valem mesmo para quem chama a API direto
  constraint perda_tem_motivo check (situacao <> 'perdido' or motivo_perda is not null),
  constraint ganho_tem_data   check (situacao <> 'ganho'   or fechado_em  is not null)
);
create index on public.cards (unidade_id);
create index on public.cards (responsavel_id);

-- Em qual etapa o card está em cada funil (um card pode estar em engenharia e pós-venda ao mesmo tempo).
-- Aponta para a etapa pelo ID: renomear etapa não "perde" cards.
create table public.card_posicoes (
  card_id  uuid not null references public.cards on delete cascade,
  funil_id text not null references public.funis,
  etapa_id uuid not null references public.etapas,
  entrou_em timestamptz not null default now(),
  primary key (card_id, funil_id)
);

create table public.card_eventos (
  id        bigint generated always as identity primary key,
  card_id   uuid not null references public.cards on delete cascade,
  autor_id  uuid references public.perfis default auth.uid(),
  tipo      text not null,
  descricao text,
  criado_em timestamptz not null default now()
);

create table public.atividades (
  id        uuid primary key default gen_random_uuid(),
  card_id   uuid not null references public.cards on delete cascade,
  autor_id  uuid not null references public.perfis default auth.uid(),
  tipo      public.tipo_atividade not null,
  descricao text,
  criado_em timestamptz not null default now()
);

create table public.tarefas (
  id             uuid primary key default gen_random_uuid(),
  card_id        uuid not null references public.cards on delete cascade,
  titulo         text not null,
  prazo          timestamptz,
  responsavel_id uuid references public.perfis,
  concluida_em   timestamptz,
  criado_por     uuid references public.perfis default auth.uid(),
  criado_em      timestamptz not null default now()
);

-- ---------- Propostas e contratos ----------
create sequence public.seq_proposta;
create table public.propostas (
  id            uuid primary key default gen_random_uuid(),
  numero        bigint not null default nextval('public.seq_proposta') unique,  -- nunca repete
  card_id       uuid not null references public.cards on delete cascade,
  dados         jsonb not null,           -- entradas e premissas do cálculo
  potencia_kwp  numeric(8,2),
  valor         numeric(14,2),
  geracao_kwh_mes numeric(10,1),
  payback_anos  numeric(5,1),
  status        public.status_documento not null default 'rascunho',
  pdf_path      text,
  criado_por    uuid references public.perfis default auth.uid(),
  criado_em     timestamptz not null default now()
);

create table public.contrato_modelos (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null,
  versao    int  not null,
  corpo     text not null,               -- texto com campos {{cliente.nome}}, {{valor}}...
  ativo     boolean not null default false,
  criado_por uuid references public.perfis default auth.uid(),
  criado_em timestamptz not null default now(),
  unique (nome, versao)
);

create sequence public.seq_contrato;
create table public.contratos (
  id          uuid primary key default gen_random_uuid(),
  numero      bigint not null default nextval('public.seq_contrato') unique,
  card_id     uuid not null references public.cards,
  modelo_id   uuid not null references public.contrato_modelos,  -- guarda QUAL versão foi usada
  dados       jsonb not null,
  status      public.status_documento not null default 'rascunho',
  pdf_path    text,
  pdf_sha256  text,                         -- prova de que o PDF assinado não foi alterado
  assinado_em timestamptz,
  criado_por  uuid references public.perfis default auth.uid(),
  criado_em   timestamptz not null default now()
);

-- Contrato assinado não pode ser alterado nem apagado (nem por admin).
create or replace function public.travar_contrato_assinado()
returns trigger language plpgsql as $$
begin
  if old.status = 'assinado' then
    raise exception 'Contrato assinado não pode ser alterado ou excluído';
  end if;
  return coalesce(new, old);
end $$;
create trigger trg_travar_contrato before update or delete on public.contratos
  for each row execute function public.travar_contrato_assinado();

-- Configurações gerais (metas, alertas). NUNCA guardar senhas ou tokens aqui:
-- segredos ficam nas variáveis de ambiente da Vercel ou no Supabase Vault.
create table public.config (
  chave text primary key,
  valor jsonb not null
);

-- ---------- Automação ----------
create or replace function public.tocar_atualizado_em()
returns trigger language plpgsql as $$
begin new.atualizado_em := now(); return new; end $$;
create trigger trg_cards_atualizado before update on public.cards
  for each row execute function public.tocar_atualizado_em();

-- Contato registrado atualiza "último contato" (é o que alimenta o alerta de card parado)
create or replace function public.registrar_contato()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tipo <> 'nota' then
    update public.cards set ultimo_contato_em = new.criado_em where id = new.card_id;
  end if;
  return new;
end $$;
create trigger trg_registrar_contato after insert on public.atividades
  for each row execute function public.registrar_contato();

-- Histórico automático de mudança de etapa
create or replace function public.historico_posicao()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_nome text;
begin
  select nome into v_nome from public.etapas where id = new.etapa_id;
  insert into public.card_eventos (card_id, tipo, descricao)
  values (new.card_id, 'etapa', new.funil_id || ': ' || v_nome);
  return new;
end $$;
create trigger trg_historico_posicao after insert or update of etapa_id on public.card_posicoes
  for each row execute function public.historico_posicao();

-- ---------- Ações do funil (regras no servidor) ----------

-- Move o card de etapa. Perda exige motivo; ganho (em Vendas) exige a data real da venda
-- e abre automaticamente Engenharia e Pós-venda.
create or replace function public.mover_card(
  p_card uuid, p_etapa uuid, p_motivo text default null, p_data_venda date default null
) returns void
language plpgsql security invoker set search_path = public as $$
declare
  e public.etapas;
  c public.cards;
begin
  if public.pode('somente.leitura') then raise exception 'Perfil somente leitura'; end if;

  select * into e from public.etapas where id = p_etapa;
  if not found then raise exception 'Etapa não encontrada'; end if;
  select * into c from public.cards where id = p_card;   -- RLS: só acha se puder ver
  if not found then raise exception 'Card não encontrado'; end if;

  if e.tipo = 'perda' and p_motivo is null then
    raise exception 'Informe o motivo da perda';
  end if;
  if e.tipo = 'ganho' and e.funil_id = 'vendas' then
    if p_data_venda is null then raise exception 'Informe a data da venda'; end if;
    if p_data_venda > current_date then raise exception 'A data da venda não pode ser no futuro'; end if;
    if p_data_venda < current_date - 45 and not public.pode('venda.data_retroativa') then
      raise exception 'Data com mais de 45 dias: peça a um gestor';
    end if;
  end if;

  insert into public.card_posicoes (card_id, funil_id, etapa_id)
  values (p_card, e.funil_id, p_etapa)
  on conflict (card_id, funil_id) do update set etapa_id = excluded.etapa_id, entrou_em = now();

  if e.tipo = 'perda' then
    update public.cards set situacao = 'perdido', motivo_perda = p_motivo, fechado_em = null where id = p_card;
  elsif e.tipo = 'ganho' and e.funil_id = 'vendas' then
    update public.cards set situacao = 'ganho', fechado_em = p_data_venda, motivo_perda = null where id = p_card;
    -- abre as trilhas de execução na primeira etapa de cada uma
    insert into public.card_posicoes (card_id, funil_id, etapa_id)
    select p_card, f.id, (select id from public.etapas where funil_id = f.id order by ordem limit 1)
    from public.funis f where f.id in ('engenharia', 'posvenda')
    on conflict (card_id, funil_id) do nothing;
  elsif e.funil_id in ('leads', 'vendas') and c.situacao <> 'aberto' then
    -- voltou de ganho/perda para uma etapa normal: reabre e limpa a data (não infla relatório)
    update public.cards set situacao = 'aberto', motivo_perda = null, fechado_em = null where id = p_card;
  end if;
end $$;

-- SDR passa o lead para um vendedor. O card entra em Vendas e continua visível em Leads.
create or replace function public.enviar_para_vendas(
  p_card uuid, p_vendedor uuid, p_agendado_em timestamptz default null
) returns void
language plpgsql security invoker set search_path = public as $$
declare v_etapa uuid;
begin
  if not public.pode('lead.qualificar') then raise exception 'Sem permissão para enviar leads'; end if;
  if not exists (select 1 from public.perfis where id = p_vendedor and ativo and papel in ('vendedor', 'gestor')) then
    raise exception 'Vendedor inválido';
  end if;

  update public.cards
     set responsavel_id = p_vendedor, sdr_id = coalesce(sdr_id, auth.uid()), agendado_em = p_agendado_em
   where id = p_card;
  if not found then raise exception 'Card não encontrado'; end if;

  select id into v_etapa from public.etapas where funil_id = 'vendas' order by ordem limit 1;
  insert into public.card_posicoes (card_id, funil_id, etapa_id) values (p_card, 'vendas', v_etapa)
  on conflict (card_id, funil_id) do nothing;

  -- no funil de leads, vai para a etapa de convertido
  update public.card_posicoes set etapa_id = (
      select id from public.etapas where funil_id = 'leads' and tipo = 'ganho' order by ordem limit 1)
   where card_id = p_card and funil_id = 'leads';
end $$;

-- =====================================================================
-- Segurança: RLS em TODAS as tabelas
-- =====================================================================
alter table public.empresa          enable row level security;
alter table public.unidades         enable row level security;
alter table public.perfis           enable row level security;
alter table public.permissoes       enable row level security;
alter table public.funis            enable row level security;
alter table public.etapas           enable row level security;
alter table public.motivos_perda    enable row level security;
alter table public.clientes         enable row level security;
alter table public.cards            enable row level security;
alter table public.card_posicoes    enable row level security;
alter table public.card_eventos     enable row level security;
alter table public.atividades       enable row level security;
alter table public.tarefas          enable row level security;
alter table public.propostas        enable row level security;
alter table public.contrato_modelos enable row level security;
alter table public.contratos        enable row level security;
alter table public.config           enable row level security;

-- Quem pode ver um card: quem vê todas as unidades; gestores/equipes da unidade; o responsável e o SDR.
create or replace function public.pode_ver_card(p_unidade uuid, p_resp uuid, p_sdr uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.pode('cards.ver_todas_unidades')
      or p_resp = auth.uid() or p_sdr = auth.uid()
      or (public.pode('cards.ver_unidade') and p_unidade = (public.meu_perfil()).unidade_id)
$$;

create or replace function public.pode_ver_card_id(p_card uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.cards c
                 where c.id = p_card and public.pode_ver_card(c.unidade_id, c.responsavel_id, c.sdr_id))
$$;

create or replace function public.pode_editar()
returns boolean language sql stable security definer set search_path = public as $$
  select (public.meu_perfil()).id is not null and not public.pode('somente.leitura')
$$;

-- Tabelas de referência: todos logados leem; só quem configura escreve
create policy ler on public.funis         for select to authenticated using (true);
create policy ler on public.etapas        for select to authenticated using (true);
create policy ler on public.motivos_perda for select to authenticated using (true);
create policy ler on public.unidades      for select to authenticated using (true);
create policy ler on public.empresa       for select to authenticated using (true);
create policy escrever on public.etapas        for all to authenticated using (public.pode('config.editar')) with check (public.pode('config.editar'));
create policy escrever on public.motivos_perda for all to authenticated using (public.pode('config.editar')) with check (public.pode('config.editar'));
create policy escrever on public.unidades      for all to authenticated using (public.pode('config.editar')) with check (public.pode('config.editar'));
create policy escrever on public.empresa       for update to authenticated using (public.pode('config.editar')) with check (public.pode('config.editar'));
create policy admin on public.config     for all to authenticated using (public.pode('config.editar')) with check (public.pode('config.editar'));
create policy ler on public.permissoes for select to authenticated using (true);
create policy admin on public.permissoes for all to authenticated using (public.pode('usuarios.gerenciar')) with check (public.pode('usuarios.gerenciar'));

-- Perfis: cada um vê o próprio; quem gerencia usuários vê todos; colegas da unidade veem nome/papel
create policy ler on public.perfis for select to authenticated using (
  id = auth.uid() or public.pode('usuarios.gerenciar')
  or unidade_id = (public.meu_perfil()).unidade_id
);
create policy editar on public.perfis for update to authenticated
  using (id = auth.uid() or public.pode('usuarios.gerenciar'))
  with check (id = auth.uid() or public.pode('usuarios.gerenciar'));  -- o trigger protege papel/unidade/ativo

-- Cards
create policy ler on public.cards for select to authenticated
  using (public.pode_ver_card(unidade_id, responsavel_id, sdr_id));
create policy criar on public.cards for insert to authenticated
  with check (public.pode_editar());
create policy editar on public.cards for update to authenticated
  using (public.pode_editar() and public.pode_ver_card(unidade_id, responsavel_id, sdr_id))
  with check (public.pode_editar());
create policy excluir on public.cards for delete to authenticated
  using (public.pode('cards.excluir'));

-- Clientes: visíveis para quem criou ou vê algum card do cliente
create policy ler on public.clientes for select to authenticated using (
  criado_por = auth.uid() or public.pode('cards.ver_todas_unidades')
  or exists (select 1 from public.cards c where c.cliente_id = clientes.id)
);
create policy criar on public.clientes for insert to authenticated with check (public.pode_editar());
create policy editar on public.clientes for update to authenticated using (
  public.pode_editar() and (criado_por = auth.uid() or exists (select 1 from public.cards c where c.cliente_id = clientes.id))
);

-- Tabelas filhas do card: seguem a visibilidade do card
create policy ler    on public.card_posicoes for select to authenticated using (public.pode_ver_card_id(card_id));
create policy gravar on public.card_posicoes for insert to authenticated with check (public.pode_editar() and public.pode_ver_card_id(card_id));
create policy mudar  on public.card_posicoes for update to authenticated using (public.pode_editar() and public.pode_ver_card_id(card_id));
create policy ler    on public.card_eventos  for select to authenticated using (public.pode_ver_card_id(card_id));
create policy ler    on public.atividades    for select to authenticated using (public.pode_ver_card_id(card_id));
create policy gravar on public.atividades    for insert to authenticated with check (public.pode_editar() and autor_id = auth.uid() and public.pode_ver_card_id(card_id));
create policy ler    on public.tarefas       for select to authenticated using (public.pode_ver_card_id(card_id));
create policy gravar on public.tarefas       for all    to authenticated using (public.pode_editar() and public.pode_ver_card_id(card_id)) with check (public.pode_editar() and public.pode_ver_card_id(card_id));
create policy ler    on public.propostas     for select to authenticated using (public.pode_ver_card_id(card_id));
create policy gravar on public.propostas     for insert to authenticated with check (public.pode_editar() and public.pode_ver_card_id(card_id));

-- Contratos: dados pessoais (CPF/RG) → acesso mais restrito
create policy ler on public.contratos for select to authenticated using (
  public.pode('contratos.ver_todos') or (public.pode_ver_card_id(card_id) and criado_por = auth.uid())
);
create policy gravar on public.contratos for insert to authenticated
  with check (public.pode_editar() and public.pode_ver_card_id(card_id));
create policy mudar on public.contratos for update to authenticated
  using (public.pode('contratos.ver_todos') or criado_por = auth.uid());
create policy ler on public.contrato_modelos for select to authenticated using (true);
create policy escrever on public.contrato_modelos for all to authenticated
  using (public.pode('contratos.modelos')) with check (public.pode('contratos.modelos'));

-- ---------- Storage: cofre de contratos e propostas (privado) ----------
insert into storage.buckets (id, name, public) values ('documentos', 'documentos', false)
on conflict (id) do nothing;
-- Arquivos são lidos só por links temporários gerados no servidor; sem acesso direto pelo navegador.
