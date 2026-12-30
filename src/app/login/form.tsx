"use client";

import { useActionState } from "react";
import { entrar, type EstadoLogin } from "./actions";

export function FormLogin() {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(entrar, {});
  return (
    <form action={acao} className="space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-forte-900">E-mail</span>
        <input name="email" type="email" autoComplete="email" required
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-forte-600 focus:ring-2 focus:ring-forte-100" />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-forte-900">Senha</span>
        <input name="senha" type="password" autoComplete="current-password" required
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-forte-600 focus:ring-2 focus:ring-forte-100" />
      </label>
      {estado.erro && <p role="alert" className="text-sm text-red-700">{estado.erro}</p>}
      <button disabled={enviando}
        className="w-full rounded-lg bg-forte-700 py-2.5 font-semibold text-white hover:bg-forte-600 disabled:opacity-60">
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
