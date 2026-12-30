"use client";

import { useMemo, useState, useTransition } from "react";
import { moverCard, novoCard, registrarAtividade } from "../actions";

export type EtapaQuadro = {
  id: string;
  nome: string;
  ordem: number;
  tipo: "normal" | "ganho" | "perda";
  dias_alerta: number | null;
  instrucao: string | null;
};

export type CardQuadro = {
  id: string;
  numero: number;
  etapaId: string;
  entrouEm: string;
  valor: number | null;
  situacao: string;
  ultimoContatoEm: string | null;
  agendadoEm: string | null;
  origem: string | null;
  contaLuz: number | null;
  cliente: string;
  telefone: string | null;
  responsavel: string | null;
};

type Pendente = { card: CardQuadro; etapa: EtapaQuadro };

const brl = (v: number | null) =>
  (v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const DIA = 86_400_000;

export function Quadro(props: {
  funil: string;
  etapas: EtapaQuadro[];
  cards: CardQuadro[];
  motivos: { id: string; nome: string }[];
  podeCriar: boolean;
  somenteLeitura: boolean;
  agora: number;
}) {
  const { etapas, motivos, podeCriar, somenteLeitura, agora, funil } = props;
  const [cards, setCards] = useState(props.cards);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [pendente, setPendente] = useState<Pendente | null>(null);
  const [novo, setNovo] = useState(false);
  const [busca, setBusca] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [, iniciar] = useTransition();

  // mantém a lista em dia quando o servidor manda dados novos
  const [base, setBase] = useState(props.cards);
  if (base !== props.cards) { setBase(props.cards); setCards(props.cards); }

  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return t ? cards.filter((c) => `${c.cliente} ${c.telefone ?? ""} ${c.numero}`.toLowerCase().includes(t)) : cards;
  }, [cards, busca]);

  function aplicar(card: CardQuadro, etapa: EtapaQuadro, motivo?: string, data?: string) {
    const anterior = cards;
    setCards((cs) => cs.map((c) => (c.id === card.id ? { ...c, etapaId: etapa.id, entrouEm: new Date().toISOString() } : c)));
    iniciar(async () => {
      const r = await moverCard(card.id, etapa.id, motivo, data);
      if (!r.ok) { setCards(anterior); setAviso(r.erro); }
    });
  }

  function soltar(etapa: EtapaQuadro) {
    const card = cards.find((c) => c.id === arrastando);
    setArrastando(null);
    if (!card || card.etapaId === etapa.id || somenteLeitura) return;
    // perda e venda fechada pedem informação antes de mover
    if (etapa.tipo === "perda" || (etapa.tipo === "ganho" && funil === "vendas")) setPendente({ card, etapa });
    else aplicar(card, etapa);
  }

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cliente, telefone ou nº"
          className="w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-forte-600" />
        {podeCriar && (
          <button onClick={() => setNovo(true)}
            className="ml-auto rounded-lg bg-lume-500 px-4 py-2 text-sm font-semibold text-forte-900 hover:bg-lume-400">
            + Novo cliente
          </button>
        )}
      </div>

      {aviso && (
        <div role="alert" className="mx-4 mb-2 flex items-center justify-between rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {aviso}
          <button onClick={() => setAviso(null)} className="ml-4 font-semibold">Fechar</button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 snap-x gap-3 overflow-x-auto px-4 pb-4">
        {etapas.map((etapa) => {
          const lista = visiveis.filter((c) => c.etapaId === etapa.id);
          const total = lista.reduce((s, c) => s + (c.valor ?? 0), 0);
          const estilo = etapa.tipo === "ganho" ? "border-t-forte-600" : etapa.tipo === "perda" ? "border-t-slate-400" : "border-t-lume-500";
          return (
            <section key={etapa.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => soltar(etapa)}
              className={`flex w-72 shrink-0 snap-start flex-col rounded-xl border border-slate-200 border-t-4 ${estilo} bg-slate-50`}>
              <header className="px-3 pb-2 pt-3">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-sm font-semibold text-forte-900">{etapa.nome}</h2>
                  <span className="text-xs text-slate-500">{lista.length}</span>
                </div>
                <p className="text-xs text-slate-500">{brl(total)}</p>
                {etapa.instrucao && <p className="mt-1.5 text-xs leading-snug text-slate-600">{etapa.instrucao}</p>}
              </header>
              <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
                {lista.map((c) => (
                  <CartaoCliente key={c.id} card={c} etapa={etapa} agora={agora} somenteLeitura={somenteLeitura}
                    onArrastar={() => setArrastando(c.id)} onAviso={setAviso} />
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {pendente && (
        <DialogoMover pendente={pendente} motivos={motivos} onCancelar={() => setPendente(null)}
          onConfirmar={(motivo, data) => { aplicar(pendente.card, pendente.etapa, motivo, data); setPendente(null); }} />
      )}
      {novo && <DialogoNovo funil={funil} onFechar={() => setNovo(false)} onAviso={setAviso} />}
    </main>
  );
}

function CartaoCliente({ card, etapa, agora, somenteLeitura, onArrastar, onAviso }: {
  card: CardQuadro; etapa: EtapaQuadro; agora: number; somenteLeitura: boolean;
  onArrastar: () => void; onAviso: (m: string) => void;
}) {
  const [, iniciar] = useTransition();
  const referencia = Date.parse(card.ultimoContatoEm ?? card.entrouEm);
  const diasSemContato = Math.floor((agora - referencia) / DIA);
  const diasNaEtapa = Math.floor((agora - Date.parse(card.entrouEm)) / DIA);
  const atrasado = etapa.dias_alerta != null && diasSemContato >= etapa.dias_alerta;
  const fone = card.telefone?.replace(/\D/g, "");
  const foneBR = fone && fone.length <= 11 ? `55${fone}` : fone;

  function contato(tipo: "ligacao" | "whatsapp") {
    iniciar(async () => {
      const r = await registrarAtividade(card.id, tipo);
      if (!r.ok) onAviso(r.erro);
    });
  }

  return (
    <article draggable={!somenteLeitura} onDragStart={onArrastar}
      className={`cursor-grab rounded-lg border bg-white p-3 shadow-sm active:cursor-grabbing ${atrasado ? "border-red-300" : "border-slate-200"}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold leading-snug text-forte-900">{card.cliente}</h3>
        <span className="shrink-0 text-xs text-slate-400">#{card.numero}</span>
      </div>
      <div className="mt-1 flex items-center justify-between text-xs text-slate-600">
        <span>{card.responsavel ?? "Sem responsável"}</span>
        {card.valor ? <span className="font-medium text-forte-700">{brl(card.valor)}</span> : null}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
        {etapa.dias_alerta != null && (
          <span className={`rounded-full px-2 py-0.5 ${atrasado ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-600"}`}>
            {diasSemContato === 0 ? "contato hoje" : `${diasSemContato}d sem contato`}
          </span>
        )}
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{diasNaEtapa}d na etapa</span>
        {card.agendadoEm && (
          <span className="rounded-full bg-lume-50 px-2 py-0.5 text-lume-600">
            {new Date(card.agendadoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
          </span>
        )}
      </div>
      {foneBR && !somenteLeitura && (
        <div className="mt-2.5 flex gap-2 border-t border-slate-100 pt-2">
          <a href={`tel:+${foneBR}`} onClick={() => contato("ligacao")}
            className="flex-1 rounded-md bg-forte-50 py-1.5 text-center text-xs font-medium text-forte-700 hover:bg-forte-100">Ligar</a>
          <a href={`https://wa.me/${foneBR}`} target="_blank" rel="noopener noreferrer" onClick={() => contato("whatsapp")}
            className="flex-1 rounded-md bg-forte-50 py-1.5 text-center text-xs font-medium text-forte-700 hover:bg-forte-100">WhatsApp</a>
        </div>
      )}
    </article>
  );
}

function Dialogo({ titulo, children, onFechar }: { titulo: string; children: React.ReactNode; onFechar: () => void }) {
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" onClick={onFechar}>
      <div role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <h2 className="mb-4 text-lg font-semibold text-forte-900">{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

function DialogoMover({ pendente, motivos, onCancelar, onConfirmar }: {
  pendente: Pendente; motivos: { id: string; nome: string }[];
  onCancelar: () => void; onConfirmar: (motivo?: string, data?: string) => void;
}) {
  const perda = pendente.etapa.tipo === "perda";
  const hoje = new Date().toISOString().slice(0, 10);
  const [motivo, setMotivo] = useState("");
  const [data, setData] = useState(hoje);

  return (
    <Dialogo titulo={perda ? `Por que perdemos ${pendente.card.cliente}?` : `Venda fechada: ${pendente.card.cliente}`} onFechar={onCancelar}>
      {perda ? (
        <div className="grid gap-2">
          {motivos.map((m) => (
            <button key={m.id} onClick={() => setMotivo(m.id)}
              className={`rounded-lg border px-3 py-2 text-left text-sm ${motivo === m.id ? "border-forte-600 bg-forte-50 font-medium" : "border-slate-200 hover:bg-slate-50"}`}>
              {m.nome}
            </button>
          ))}
        </div>
      ) : (
        <label className="block">
          <span className="text-sm text-slate-700">Data em que o cliente fechou (conta nos relatórios e metas desse mês)</span>
          <input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </label>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onCancelar} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Cancelar</button>
        <button disabled={perda ? !motivo : !data} onClick={() => (perda ? onConfirmar(motivo) : onConfirmar(undefined, data))}
          className="rounded-lg bg-forte-700 px-4 py-2 text-sm font-semibold text-white hover:bg-forte-600 disabled:opacity-50">
          Confirmar
        </button>
      </div>
    </Dialogo>
  );
}

const ORIGENS = [
  ["site", "Site"], ["whatsapp", "WhatsApp"], ["instagram", "Instagram"], ["indicacao", "Indicação"],
  ["anuncio", "Anúncio"], ["loja", "Loja"], ["prospeccao", "Prospecção"], ["outro", "Outro"],
];

function DialogoNovo({ funil, onFechar, onAviso }: { funil: string; onFechar: () => void; onAviso: (m: string) => void }) {
  const [enviando, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  return (
    <Dialogo titulo="Novo cliente" onFechar={onFechar}>
      <form action={(form) => iniciar(async () => {
        const r = await novoCard(funil, form);
        if (r.ok) onFechar(); else { setErro(r.erro); onAviso(r.erro); }
      })} className="space-y-3">
        <Campo nome="nome" rotulo="Nome" obrigatorio />
        <Campo nome="telefone" rotulo="Telefone / WhatsApp" tipo="tel" obrigatorio />
        <label className="block">
          <span className="text-sm text-slate-700">Origem</span>
          <select name="origem" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
            <option value="">Selecione</option>
            {ORIGENS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </select>
        </label>
        <Campo nome="conta_luz" rotulo="Conta de luz média (R$/mês)" tipo="text" />
        <p className="text-xs text-slate-500">CPF e endereço completo só quando chegar a proposta (LGPD: pedir só o necessário).</p>
        {erro && <p role="alert" className="text-sm text-red-700">{erro}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onFechar} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Cancelar</button>
          <button disabled={enviando} className="rounded-lg bg-forte-700 px-4 py-2 text-sm font-semibold text-white hover:bg-forte-600 disabled:opacity-50">
            {enviando ? "Salvando…" : "Salvar"}
          </button>
        </div>
      </form>
    </Dialogo>
  );
}

function Campo({ nome, rotulo, tipo = "text", obrigatorio }: { nome: string; rotulo: string; tipo?: string; obrigatorio?: boolean }) {
  return (
    <label className="block">
      <span className="text-sm text-slate-700">{rotulo}</span>
      <input name={nome} type={tipo} required={obrigatorio}
        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-forte-600" />
    </label>
  );
}
