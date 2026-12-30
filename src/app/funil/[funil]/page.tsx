import { Suspense } from "react";
import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { usuarioAtual } from "@/lib/auth";
import { Topo } from "@/components/topo";
import { Quadro, type CardQuadro, type EtapaQuadro } from "./quadro";

const FUNIS_VALIDOS = ["leads", "vendas", "engenharia", "posvenda"];

export default function PaginaFunil({ params }: PageProps<"/funil/[funil]">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/funil/[funil]">["params"] }) {
  const { funil } = await params;
  if (!FUNIS_VALIDOS.includes(funil)) notFound();

  const usuario = await usuarioAtual();
  const supabase = await supabaseServer();

  const [{ data: etapas }, { data: posicoes }, { data: motivos }] = await Promise.all([
    supabase.from("etapas").select("id, nome, ordem, tipo, dias_alerta, instrucao").eq("funil_id", funil).order("ordem"),
    supabase
      .from("card_posicoes")
      .select(`etapa_id, entrou_em,
        card:cards!inner(id, numero, valor, situacao, ultimo_contato_em, agendado_em, origem, conta_luz, potencia_kwp,
          cliente:clientes(nome, telefone),
          responsavel:perfis!cards_responsavel_id_fkey(nome))`)
      .eq("funil_id", funil),
    supabase.from("motivos_perda").select("id, nome").order("ordem"),
  ]);

  const cards: CardQuadro[] = (posicoes ?? []).map((p) => {
    const c = p.card as unknown as {
      id: string; numero: number; valor: number | null; situacao: string; ultimo_contato_em: string | null;
      agendado_em: string | null; origem: string | null; conta_luz: number | null; potencia_kwp: number | null;
      cliente: { nome: string; telefone: string | null } | null; responsavel: { nome: string } | null;
    };
    return {
      id: c.id,
      numero: c.numero,
      etapaId: p.etapa_id,
      entrouEm: p.entrou_em,
      valor: c.valor,
      situacao: c.situacao,
      ultimoContatoEm: c.ultimo_contato_em,
      agendadoEm: c.agendado_em,
      origem: c.origem,
      contaLuz: c.conta_luz,
      cliente: c.cliente?.nome ?? "Sem nome",
      telefone: c.cliente?.telefone ?? null,
      responsavel: c.responsavel?.nome ?? null,
    };
  });

  // momento da requisição: base para "dias sem contato" (mesmo valor no servidor e no navegador)
  const agora = momentoDaRequisicao();
  const podeCriar = (funil === "leads" || funil === "vendas") && !usuario.permissoes.includes("somente.leitura");

  return (
    <>
      <Topo usuario={usuario} ativo={funil} />
      <Quadro
        funil={funil}
        etapas={(etapas ?? []) as EtapaQuadro[]}
        cards={cards}
        motivos={motivos ?? []}
        podeCriar={podeCriar}
        somenteLeitura={usuario.permissoes.includes("somente.leitura")}
        agora={agora}
      />
    </>
  );
}

function Carregando() {
  return (
    <div className="flex flex-1 items-center justify-center text-sm text-slate-500">Carregando o funil…</div>
  );
}

function momentoDaRequisicao() {
  return Date.now();
}
