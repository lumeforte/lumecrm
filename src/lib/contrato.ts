/**
 * Preenche um modelo de contrato com os dados do card.
 * Campos no formato {{grupo.campo}}. Campo sem valor fica destacado como [PREENCHER: grupo.campo]
 * para ninguém enviar contrato incompleto sem perceber.
 */
export type DadosContrato = Record<string, unknown>;

function ler(dados: DadosContrato, caminho: string): unknown {
  return caminho.split(".").reduce<unknown>((obj, chave) => {
    if (obj && typeof obj === "object" && chave in (obj as Record<string, unknown>)) {
      return (obj as Record<string, unknown>)[chave];
    }
    return undefined;
  }, dados);
}

export function preencherModelo(corpo: string, dados: DadosContrato): { texto: string; faltando: string[] } {
  const faltando = new Set<string>();
  const texto = corpo.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, campo: string) => {
    const v = ler(dados, campo);
    if (v === undefined || v === null || v === "") {
      faltando.add(campo);
      return `[PREENCHER: ${campo}]`;
    }
    return String(v);
  });
  return { texto, faltando: [...faltando] };
}
