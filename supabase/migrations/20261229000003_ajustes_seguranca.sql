-- =====================================================================
-- Ajustes apontados pelo verificador de segurança do Supabase
-- =====================================================================

-- 1) search_path fixo em todas as funções
alter function public.travar_contrato_assinado() set search_path = public;
alter function public.tocar_atualizado_em()      set search_path = public;

-- 2) Ninguém sem login executa funções do banco
revoke execute on all functions in schema public from anon, public;
alter default privileges in schema public revoke execute on functions from anon, public;

-- Funções de gatilho não precisam ser chamáveis pela API por ninguém
revoke execute on function public.criar_perfil()             from authenticated;
revoke execute on function public.proteger_perfil()          from authenticated;
revoke execute on function public.historico_posicao()        from authenticated;
revoke execute on function public.registrar_contato()        from authenticated;
revoke execute on function public.travar_contrato_assinado() from authenticated;
revoke execute on function public.tocar_atualizado_em()      from authenticated;

-- Usuários logados: só as funções que o app e as regras de acesso usam
grant execute on function public.meu_perfil()                    to authenticated;
grant execute on function public.pode(text)                      to authenticated;
grant execute on function public.pode_editar()                   to authenticated;
grant execute on function public.pode_ver_card(uuid, uuid, uuid) to authenticated;
grant execute on function public.pode_ver_card_id(uuid)          to authenticated;
grant execute on function public.mover_card(uuid, uuid, text, date)          to authenticated;
grant execute on function public.enviar_para_vendas(uuid, uuid, timestamptz) to authenticated;

-- 3) Regras mais rápidas: auth.uid() calculado uma vez por consulta, não por linha
drop policy ler    on public.perfis;
drop policy editar on public.perfis;
create policy ler on public.perfis for select to authenticated using (
  id = (select auth.uid()) or (select public.pode('usuarios.gerenciar'))
  or unidade_id = (select (public.meu_perfil()).unidade_id)
);
create policy editar on public.perfis for update to authenticated
  using (id = (select auth.uid()) or (select public.pode('usuarios.gerenciar')))
  with check (id = (select auth.uid()) or (select public.pode('usuarios.gerenciar')));

drop policy ler    on public.clientes;
drop policy editar on public.clientes;
create policy ler on public.clientes for select to authenticated using (
  criado_por = (select auth.uid()) or (select public.pode('cards.ver_todas_unidades'))
  or exists (select 1 from public.cards c where c.cliente_id = clientes.id)
);
create policy editar on public.clientes for update to authenticated using (
  (select public.pode_editar())
  and (criado_por = (select auth.uid()) or exists (select 1 from public.cards c where c.cliente_id = clientes.id))
);

drop policy gravar on public.atividades;
create policy gravar on public.atividades for insert to authenticated
  with check ((select public.pode_editar()) and autor_id = (select auth.uid()) and public.pode_ver_card_id(card_id));

drop policy ler   on public.contratos;
drop policy mudar on public.contratos;
create policy ler on public.contratos for select to authenticated using (
  (select public.pode('contratos.ver_todos'))
  or (criado_por = (select auth.uid()) and public.pode_ver_card_id(card_id))
);
create policy mudar on public.contratos for update to authenticated
  using ((select public.pode('contratos.ver_todos')) or criado_por = (select auth.uid()));

-- 4) Uma regra por ação (em vez de "ler" + "escrever para tudo" sobrepostas)
drop policy escrever on public.etapas;
create policy criar   on public.etapas for insert to authenticated with check ((select public.pode('config.editar')));
create policy editar  on public.etapas for update to authenticated using ((select public.pode('config.editar')));
create policy excluir on public.etapas for delete to authenticated using ((select public.pode('config.editar')));

drop policy escrever on public.motivos_perda;
create policy criar   on public.motivos_perda for insert to authenticated with check ((select public.pode('config.editar')));
create policy editar  on public.motivos_perda for update to authenticated using ((select public.pode('config.editar')));
create policy excluir on public.motivos_perda for delete to authenticated using ((select public.pode('config.editar')));

drop policy escrever on public.unidades;
create policy criar   on public.unidades for insert to authenticated with check ((select public.pode('config.editar')));
create policy editar  on public.unidades for update to authenticated using ((select public.pode('config.editar')));
create policy excluir on public.unidades for delete to authenticated using ((select public.pode('config.editar')));

drop policy admin on public.permissoes;
create policy criar   on public.permissoes for insert to authenticated with check ((select public.pode('usuarios.gerenciar')));
create policy excluir on public.permissoes for delete to authenticated using ((select public.pode('usuarios.gerenciar')));

drop policy escrever on public.contrato_modelos;
create policy criar  on public.contrato_modelos for insert to authenticated with check ((select public.pode('contratos.modelos')));
create policy editar on public.contrato_modelos for update to authenticated using ((select public.pode('contratos.modelos')));

drop policy gravar on public.tarefas;
create policy criar   on public.tarefas for insert to authenticated
  with check ((select public.pode_editar()) and public.pode_ver_card_id(card_id));
create policy editar  on public.tarefas for update to authenticated
  using ((select public.pode_editar()) and public.pode_ver_card_id(card_id));
create policy excluir on public.tarefas for delete to authenticated
  using ((select public.pode_editar()) and public.pode_ver_card_id(card_id));
