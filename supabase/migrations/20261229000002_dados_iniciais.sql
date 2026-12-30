-- =====================================================================
-- Lume Forte CRM — dados iniciais (sem nenhum cliente ou usuário)
-- =====================================================================

-- ---------- Permissões por papel ----------
insert into public.permissoes (papel, acao) values
  -- admin: tudo
  ('admin', 'usuarios.gerenciar'), ('admin', 'config.editar'), ('admin', 'cards.ver_todas_unidades'),
  ('admin', 'cards.excluir'), ('admin', 'lead.qualificar'), ('admin', 'venda.data_retroativa'),
  ('admin', 'contratos.ver_todos'), ('admin', 'contratos.modelos'), ('admin', 'relatorios.ver'),
  -- gestor: a própria unidade
  ('gestor', 'cards.ver_unidade'), ('gestor', 'lead.qualificar'), ('gestor', 'venda.data_retroativa'),
  ('gestor', 'relatorios.ver'),
  -- sdr
  ('sdr', 'cards.ver_unidade'), ('sdr', 'lead.qualificar'),
  -- vendedor: só os próprios cards (nenhuma permissão extra)
  -- engenharia e pós-venda: cards da unidade
  ('engenharia', 'cards.ver_unidade'),
  ('posvenda', 'cards.ver_unidade'),
  -- financeiro
  ('financeiro', 'cards.ver_todas_unidades'), ('financeiro', 'contratos.ver_todos'), ('financeiro', 'relatorios.ver'),
  -- leitura
  ('leitura', 'cards.ver_unidade'), ('leitura', 'somente.leitura');

-- ---------- Funis ----------
insert into public.funis (id, nome, ordem) values
  ('leads', 'Leads', 1),
  ('vendas', 'Vendas', 2),
  ('engenharia', 'Engenharia', 3),
  ('posvenda', 'Pós-venda', 4);

-- ---------- Etapas (editáveis em Configurações) ----------
insert into public.etapas (funil_id, ordem, nome, tipo, dias_alerta, instrucao) values
  ('leads', 1, 'Entrada',            'normal', 1, 'Primeiro contato no mesmo dia. Quanto mais rápido, maior a chance.'),
  ('leads', 2, 'Tentando contato',   'normal', 3, 'Alterne ligação e WhatsApp. Registre cada tentativa.'),
  ('leads', 3, 'Conversando',        'normal', 3, 'Peça uma foto da conta de luz e entenda o objetivo do cliente.'),
  ('leads', 4, 'Qualificado',        'normal', 2, 'Tem consumo, local para instalar e quem decide está envolvido.'),
  ('leads', 5, 'Enviado para vendas','ganho',  null, null),
  ('leads', 6, 'Descartado',         'perda',  null, null),

  ('vendas', 1, 'Novo',                 'normal', 2, 'Apresente-se e marque a visita ou a reunião online.'),
  ('vendas', 2, 'Visita técnica',       'normal', 5, 'Confira telhado, sombreamento e padrão de entrada.'),
  ('vendas', 3, 'Proposta enviada',     'normal', 3, 'Explique a proposta por chamada, não só por mensagem.'),
  ('vendas', 4, 'Negociação',           'normal', 4, 'Trate objeções e combine a forma de pagamento.'),
  ('vendas', 5, 'Análise de crédito',   'normal', 7, 'Acompanhe o banco. Se reprovar, tente outra instituição.'),
  ('vendas', 6, 'Contrato em assinatura','normal', 3, null),
  ('vendas', 7, 'Venda fechada',        'ganho',  null, null),
  ('vendas', 8, 'Perdido',              'perda',  null, null),

  ('engenharia', 1, 'Documentação',          'normal', 5, null),
  ('engenharia', 2, 'Projeto e ART',         'normal', 7, null),
  ('engenharia', 3, 'Compra de equipamentos','normal', 7, null),
  ('engenharia', 4, 'Homologação',           'normal', 15, null),
  ('engenharia', 5, 'Instalação',            'normal', 7, null),
  ('engenharia', 6, 'Vistoria e ligação',    'normal', 15, null),
  ('engenharia', 7, 'Concluído',             'normal', null, null),

  ('posvenda', 1, 'Boas-vindas',   'normal', 3, null),
  ('posvenda', 2, 'Monitoramento', 'normal', 30, null),
  ('posvenda', 3, 'Atendimento',   'normal', 5, null),
  ('posvenda', 4, 'Avaliação',     'normal', 7, null),
  ('posvenda', 5, 'Indicações',    'normal', null, null);

-- ---------- Motivos de perda ----------
insert into public.motivos_perda (id, nome, ordem) values
  ('preco', 'Achou caro', 1),
  ('credito', 'Crédito reprovado', 2),
  ('concorrente', 'Fechou com concorrente', 3),
  ('sem_retorno', 'Parou de responder', 4),
  ('inviavel', 'Inviável (telhado, consumo ou sombra)', 5),
  ('adiou', 'Adiou a decisão', 6),
  ('duplicado', 'Cadastro duplicado', 7),
  ('outro', 'Outro', 8);

-- ---------- Configurações e premissas da proposta ----------
insert into public.config (chave, valor) values
  ('metas', '{"faturamento_mensal_unidade": 0, "faturamento_mensal_vendedor": 0, "ligacoes_dia": 20, "propostas_dia": 2}'),
  ('premissas_solar', '{
     "taxa_desempenho": 0.78,
     "irradiacao_media_kwh_m2_dia": 4.5,
     "tarifa_kwh": 0.95,
     "reajuste_tarifa_ano": 0.06,
     "degradacao_modulo_ano": 0.005,
     "anos_analise": 25
   }');

-- ---------- Modelo de contrato (versão 1) ----------
insert into public.contrato_modelos (nome, versao, ativo, corpo) values (
'Fornecimento e instalação de sistema fotovoltaico', 1, true,
$contrato$
> MODELO INICIAL — REVISAR COM ADVOGADO ANTES DE USAR COM CLIENTES.

# Contrato de Fornecimento e Instalação de Sistema de Energia Solar nº {{contrato.numero}}

## Partes

**CONTRATADA:** {{empresa.razao_social}}, CNPJ {{empresa.cnpj}}, com sede em {{empresa.endereco}}, {{empresa.cidade}}/{{empresa.uf}}.

**CONTRATANTE:** {{cliente.nome}}, {{cliente.tipo_documento}} {{cliente.documento}}, residente/sediado em {{cliente.endereco}}.

## 1. Objeto
A CONTRATADA fornecerá e instalará um sistema de geração de energia solar conectado à rede, com potência de {{sistema.potencia_kwp}} kWp, composto por {{sistema.qtd_modulos}} módulos {{sistema.modulo}} e {{sistema.qtd_inversores}} inversor(es) {{sistema.inversor}}, no endereço {{sistema.endereco_instalacao}}.

## 2. Preço e pagamento
O valor total é de {{valor.total}} ({{valor.extenso}}), pago da seguinte forma: {{valor.forma_pagamento}}.

## 3. Prazos
A instalação será concluída em até {{prazo.instalacao_dias}} dias após a aprovação do projeto pela distribuidora de energia. Prazos que dependem da distribuidora (análise, vistoria e troca de medidor) não estão sob controle da CONTRATADA.

## 4. Responsabilidades da CONTRATADA
a) Elaborar o projeto e obter a ART;
b) Solicitar o acesso à rede junto à distribuidora;
c) Instalar o sistema conforme as normas técnicas aplicáveis;
d) Orientar a CONTRATANTE sobre uso, limpeza e monitoramento.

## 5. Responsabilidades da CONTRATANTE
a) Fornecer os documentos e informações solicitados;
b) Garantir acesso seguro ao local de instalação;
c) Manter a estrutura (telhado, laje ou solo) em condições de receber o sistema;
d) Realizar as adequações elétricas indicadas pela distribuidora, quando houver.

## 6. Estimativa de geração
A geração estimada é de {{sistema.geracao_kwh_mes}} kWh/mês em média, calculada com as premissas da proposta nº {{proposta.numero}}. A geração real varia com clima, sombreamento, limpeza e condições da rede, e não constitui garantia de economia.

## 7. Garantias
{{garantias}}

## 8. Cancelamento
{{cancelamento}}

## 9. Proteção de dados pessoais
Os dados da CONTRATANTE serão usados somente para executar este contrato, cumprir obrigações legais e prestar suporte, conforme a Lei 13.709/2018 (LGPD) e a política de privacidade da CONTRATADA.

## 10. Condições específicas
{{condicoes_especificas}}

## 11. Foro
Fica eleito o foro da comarca de {{foro.cidade}}/{{foro.uf}}.

{{empresa.cidade}}, {{contrato.data_extenso}}.

_____________________________ CONTRATADA

_____________________________ CONTRATANTE
$contrato$
);
