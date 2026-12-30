import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

import { fileURLToPath } from "node:url";
const MIG = fileURLToPath(new URL("../migrations", import.meta.url));
const db = new PGlite();

// Simula o que o Supabase já traz pronto: schema auth, auth.uid(), papel authenticated, storage.
await db.exec(`
  create role authenticated; create role anon;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean);
`);
// Como no Supabase: permissões padrão dadas ANTES das migrações (as migrações podem revogar)
await db.exec(`
  grant usage on schema public, auth to authenticated, anon;
  grant execute on all functions in schema auth to authenticated, anon;
  alter default privileges in schema public grant all on tables to authenticated, anon;
  alter default privileges in schema public grant all on sequences to authenticated, anon;
  alter default privileges in schema public grant execute on functions to authenticated, anon;
`);
for (const f of ["20261229000001_base.sql", "20261229000002_dados_iniciais.sql", "20261229000003_ajustes_seguranca.sql"]) {
  await db.exec(readFileSync(`${MIG}/${f}`, "utf8"));
}

const U = {
  admin: "00000000-0000-0000-0000-00000000000a",
  vendA: "00000000-0000-0000-0000-0000000000a1",
  vendB: "00000000-0000-0000-0000-0000000000b1",
  gestor: "00000000-0000-0000-0000-0000000000c1",
  leitura: "00000000-0000-0000-0000-0000000000d1",
};
const { rows: [un] } = await db.query(`insert into unidades (nome) values ('Unidade 1') returning id`);
const { rows: [un2] } = await db.query(`insert into unidades (nome) values ('Unidade 2') returning id`);
for (const [k, id] of Object.entries(U)) await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, k + "@t.com"]);
const papel = { admin: "admin", vendA: "vendedor", vendB: "vendedor", gestor: "gestor", leitura: "leitura" };
for (const [k, id] of Object.entries(U)) await db.query(`update perfis set papel=$1, unidade_id=$2 where id=$3`, [papel[k], un.id, id]);

let ok = 0, falhas = 0;
async function como(user, sql, params) {
  await db.exec(`reset role; select set_config('app.uid', '${U[user] ?? ""}', false); set role ${user === 'anon_' ? 'anon' : 'authenticated'};`);
  try { return await db.query(sql, params); } finally { await db.exec("reset role"); }
}
async function espera(nome, fn, deveFalhar, contem) {
  try {
    const r = await fn();
    if (deveFalhar) { falhas++; console.log("FALHOU (devia dar erro):", nome); } else { ok++; console.log("ok:", nome); }
    return r;
  } catch (e) {
    if (deveFalhar && (!contem || e.message.includes(contem))) { ok++; console.log("ok:", nome, "→", e.message); }
    else { falhas++; console.log("FALHOU:", nome, "→", e.message); }
  }
}
const etapa = async (funil, nome) => (await db.query(`select id from etapas where funil_id=$1 and nome=$2`, [funil, nome])).rows[0].id;

// vendedor A cria cliente + card
const cli = (await como("vendA", `insert into clientes (nome, telefone) values ('Cliente Teste','11999999999') returning id`)).rows[0].id;
const card = (await como("vendA", `insert into cards (cliente_id, unidade_id) values ($1,$2) returning id, responsavel_id`, [cli, un.id])).rows[0];
await espera("card nasce com o criador como responsável", async () => { if (card.responsavel_id !== U.vendA) throw new Error("responsável errado"); });
await espera("vendedor A move para Novo", async () => como("vendA", `select mover_card($1,$2)`, [card.id, await etapa("vendas", "Novo")]));

await espera("vendedor B NÃO vê o card do A", async () => {
  const r = await como("vendB", `select count(*)::int n from cards where id=$1`, [card.id]);
  if (r.rows[0].n !== 0) throw new Error("vendedor B viu o card");
});
await espera("gestor da unidade vê o card", async () => {
  const r = await como("gestor", `select count(*)::int n from cards where id=$1`, [card.id]);
  if (r.rows[0].n !== 1) throw new Error("gestor não viu");
});
await espera("vendedor B não consegue mover o card do A", async () => como("vendB", `select mover_card($1,$2)`, [card.id, "00000000-0000-0000-0000-000000000000"]), true);

await espera("perda sem motivo é recusada", async () => como("vendA", `select mover_card($1,$2)`, [card.id, await etapa("vendas", "Perdido")]), true, "motivo");
await espera("update direto para 'perdido' sem motivo é recusado (constraint)", async () => como("vendA", `update cards set situacao='perdido' where id=$1`, [card.id]), true, "perda_tem_motivo");
await espera("ganho sem data é recusado", async () => como("vendA", `select mover_card($1,$2)`, [card.id, await etapa("vendas", "Venda fechada")]), true, "data");
await espera("ganho com data futura é recusado", async () => como("vendA", `select mover_card($1,$2,null,current_date+1)`, [card.id, await etapa("vendas", "Venda fechada")]), true, "futuro");
await espera("vendedor: data com mais de 45 dias é recusada", async () => como("vendA", `select mover_card($1,$2,null,current_date-60)`, [card.id, await etapa("vendas", "Venda fechada")]), true, "45 dias");
await espera("ganho válido", async () => como("vendA", `select mover_card($1,$2,null,current_date-2)`, [card.id, await etapa("vendas", "Venda fechada")]));
await espera("ganho abriu Engenharia e Pós-venda", async () => {
  const r = await como("vendA", `select funil_id from card_posicoes where card_id=$1 order by funil_id`, [card.id]);
  const f = r.rows.map((x) => x.funil_id).join(",");
  if (f !== "engenharia,posvenda,vendas") throw new Error("funis: " + f);
  const s = await como("vendA", `select situacao, fechado_em from cards where id=$1`, [card.id]);
  if (s.rows[0].situacao !== "ganho") throw new Error("situação " + s.rows[0].situacao);
});
await espera("voltar para Negociação reabre e limpa a data", async () => {
  await como("vendA", `select mover_card($1,$2)`, [card.id, await etapa("vendas", "Negociação")]);
  const s = await como("vendA", `select situacao, fechado_em from cards where id=$1`, [card.id]);
  if (s.rows[0].situacao !== "aberto" || s.rows[0].fechado_em !== null) throw new Error(JSON.stringify(s.rows[0]));
});
await espera("perda com motivo", async () => {
  await como("vendA", `select mover_card($1,$2,'preco')`, [card.id, await etapa("vendas", "Perdido")]);
  const s = await como("vendA", `select situacao, motivo_perda from cards where id=$1`, [card.id]);
  if (s.rows[0].situacao !== "perdido") throw new Error("situação " + s.rows[0].situacao);
});
await espera("histórico registra as mudanças de etapa", async () => {
  const r = await como("vendA", `select count(*)::int n from card_eventos where card_id=$1`, [card.id]);
  if (r.rows[0].n < 3) throw new Error("eventos: " + r.rows[0].n);
});

await espera("atividade atualiza último contato", async () => {
  await como("vendA", `insert into atividades (card_id, tipo) values ($1,'ligacao')`, [card.id]);
  const s = await como("vendA", `select ultimo_contato_em from cards where id=$1`, [card.id]);
  if (!s.rows[0].ultimo_contato_em) throw new Error("não atualizou");
});

await espera("vendedor NÃO consegue virar admin", async () => como("vendA", `update perfis set papel='admin' where id=$1`, [U.vendA]), true, "permissão");
await espera("vendedor pode mudar o próprio telefone", async () => como("vendA", `update perfis set telefone='1' where id=$1`, [U.vendA]));
await espera("admin promove vendedor B a gestor", async () => como("admin", `update perfis set papel='gestor' where id=$1`, [U.vendB]));
await espera("vendedor NÃO lê configurações", async () => {
  const r = await como("vendA", `select count(*)::int n from config`);
  if (r.rows[0].n !== 0) throw new Error("leu config");
});
await espera("vendedor NÃO exclui card", async () => {
  const r = await como("vendA", `delete from cards where id=$1 returning id`, [card.id]);
  if (r.rows.length !== 0) throw new Error("excluiu");
});
await espera("leitura NÃO cria card", async () => como("leitura", `insert into cards (cliente_id, unidade_id) values ($1,$2)`, [cli, un.id]), true);
await espera("leitura NÃO move card", async () => como("leitura", `select mover_card($1,$2)`, [card.id, await etapa("vendas", "Novo")]), true, "leitura");

// contrato assinado travado
const modelo = (await db.query(`select id from contrato_modelos where ativo`)).rows[0].id;
const ct = (await como("vendA", `insert into contratos (card_id, modelo_id, dados) values ($1,$2,'{}') returning id, numero`, [card.id, modelo])).rows[0];
await espera("contrato recebe número da sequência", async () => { if (!ct.numero) throw new Error("sem número"); });
await espera("contrato vira assinado", async () => como("vendA", `update contratos set status='assinado', assinado_em=now() where id=$1`, [ct.id]));
await espera("contrato assinado NÃO pode ser alterado", async () => como("admin", `update contratos set dados='{"x":1}' where id=$1`, [ct.id]), true, "assinado");
await espera("contrato assinado NÃO pode ser apagado (nem pelo dono do banco)", () => db.query(`delete from contratos where id=$1`, [ct.id]), true, "assinado");

// cards em outra unidade
const cli2 = (await como("admin", `insert into clientes (nome) values ('Outro') returning id`)).rows[0].id;
const card2 = (await como("admin", `insert into cards (cliente_id, unidade_id, responsavel_id) values ($1,$2,$3) returning id`, [cli2, un2.id, U.admin])).rows[0].id;
await espera("gestor da unidade 1 NÃO vê card da unidade 2", async () => {
  const r = await como("gestor", `select count(*)::int n from cards where id=$1`, [card2]);
  if (r.rows[0].n !== 0) throw new Error("viu");
});
await espera("vendedor NÃO vê cliente de outro card", async () => {
  const r = await como("vendA", `select count(*)::int n from clientes where id=$1`, [cli2]);
  if (r.rows[0].n !== 0) throw new Error("viu");
});


await espera("visitante sem login NÃO executa funções do banco", () => como("anon_", `select public.pode('config.editar')`), true, "permission denied");

console.log(`\n${ok} passaram, ${falhas} falharam`);
process.exit(falhas ? 1 : 0);
