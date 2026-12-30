import Link from "next/link";
import { Marca } from "./marca";
import { sair } from "@/app/login/actions";
import type { Usuario } from "@/lib/auth";

const FUNIS = [
  { id: "leads", nome: "Leads" },
  { id: "vendas", nome: "Vendas" },
  { id: "engenharia", nome: "Engenharia" },
  { id: "posvenda", nome: "Pós-venda" },
];

export function Topo({ usuario, ativo }: { usuario: Usuario; ativo: string }) {
  return (
    <header className="sticky top-0 z-20 border-b border-forte-700 bg-forte-900">
      <div className="flex items-center gap-4 px-4 py-2.5">
        <Marca claro />
        <nav className="flex gap-1 overflow-x-auto">
          {FUNIS.map((f) => (
            <Link key={f.id} href={`/funil/${f.id}`}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${
                f.id === ativo ? "bg-white/15 text-white" : "text-forte-100 hover:bg-white/10"}`}>
              {f.nome}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <span className="hidden text-forte-100 sm:inline">{usuario.nome}</span>
          <form action={sair}>
            <button className="rounded-md px-2 py-1 text-forte-100 hover:bg-white/10">Sair</button>
          </form>
        </div>
      </div>
    </header>
  );
}
