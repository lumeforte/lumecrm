import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export type Usuario = {
  id: string;
  nome: string;
  papel: string;
  unidade_id: string | null;
  permissoes: string[];
};

/** Usuário logado + permissões. A tela usa isso só para mostrar/esconder botões: quem decide é o banco (RLS). */
export async function usuarioAtual(): Promise<Usuario> {
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  const id = claims?.claims?.sub;
  if (!id) redirect("/login");

  const { data: perfil } = await supabase
    .from("perfis")
    .select("id, nome, papel, unidade_id, ativo")
    .eq("id", id)
    .single();
  if (!perfil || !perfil.ativo) redirect("/login?motivo=inativo");

  const { data: perms } = await supabase.from("permissoes").select("acao").eq("papel", perfil.papel);
  return {
    id: perfil.id,
    nome: perfil.nome,
    papel: perfil.papel,
    unidade_id: perfil.unidade_id,
    permissoes: (perms ?? []).map((p) => p.acao),
  };
}
