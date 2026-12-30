import { Marca } from "@/components/marca";
import { FormLogin } from "./form";

export default function Login() {
  return (
    <main className="grid min-h-screen md:grid-cols-2">
      <section className="hidden flex-col justify-between bg-forte-900 p-10 md:flex">
        <Marca claro />
        <div>
          <h1 className="text-3xl font-semibold leading-tight text-white">
            Cada cliente, do primeiro contato<br />à usina ligada.
          </h1>
          <p className="mt-3 text-forte-100">Leads, vendas, engenharia e pós-venda num lugar só.</p>
        </div>
        <p className="text-xs text-forte-100/70">Acesso restrito à equipe Lume Forte.</p>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 md:hidden"><Marca /></div>
          <h2 className="text-2xl font-semibold text-forte-900">Entrar</h2>
          <p className="mb-6 mt-1 text-sm text-slate-600">Use o e-mail cadastrado pelo administrador.</p>
          <FormLogin />
        </div>
      </section>
    </main>
  );
}
