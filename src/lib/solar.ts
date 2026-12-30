/**
 * Cálculo da proposta de energia solar.
 *
 * Diferente de uma conta "kWp × sol", aqui entram as perdas reais do sistema
 * (taxa de desempenho), o reajuste da tarifa e a perda de rendimento dos módulos
 * ao longo dos anos — para a proposta não prometer mais do que o sistema entrega.
 */

export type Premissas = {
  /** Fração da energia teórica que chega à rede depois de perdas (calor, sujeira, cabos, inversor). Usual: 0,75–0,82 */
  taxa_desempenho: number;
  /** Irradiação solar média da cidade, em kWh/m²/dia (horas de sol pleno) */
  irradiacao_media_kwh_m2_dia: number;
  /** Tarifa de energia em R$/kWh, com impostos */
  tarifa_kwh: number;
  /** Reajuste anual estimado da tarifa (0,06 = 6%) */
  reajuste_tarifa_ano: number;
  /** Perda anual de rendimento dos módulos (0,005 = 0,5%) */
  degradacao_modulo_ano: number;
  /** Horizonte da análise, em anos */
  anos_analise: number;
};

export const PREMISSAS_PADRAO: Premissas = {
  taxa_desempenho: 0.78,
  irradiacao_media_kwh_m2_dia: 4.5,
  tarifa_kwh: 0.95,
  reajuste_tarifa_ano: 0.06,
  degradacao_modulo_ano: 0.005,
  anos_analise: 25,
};

const DIAS_MES = 365 / 12;

/** Geração média mensal no primeiro ano, em kWh */
export function geracaoMensalKwh(potenciaKwp: number, p: Premissas): number {
  return potenciaKwp * p.irradiacao_media_kwh_m2_dia * DIAS_MES * p.taxa_desempenho;
}

/** Potência necessária (kWp) para gerar um consumo mensal em kWh */
export function potenciaParaConsumo(consumoKwhMes: number, p: Premissas): number {
  return consumoKwhMes / (p.irradiacao_media_kwh_m2_dia * DIAS_MES * p.taxa_desempenho);
}

export type AnoFluxo = { ano: number; geracaoKwh: number; economia: number; acumulado: number };

export type ResultadoProposta = {
  geracaoMensalKwh: number;
  economiaPrimeiroAno: number;
  /** Anos até a economia acumulada pagar o investimento (null se não paga no horizonte) */
  paybackAnos: number | null;
  economiaTotal: number;
  fluxo: AnoFluxo[];
};

export function calcularProposta(potenciaKwp: number, investimento: number, p: Premissas = PREMISSAS_PADRAO): ResultadoProposta {
  const geracaoAno1 = geracaoMensalKwh(potenciaKwp, p) * 12;
  const fluxo: AnoFluxo[] = [];
  let acumulado = -investimento;
  let paybackAnos: number | null = null;

  for (let ano = 1; ano <= p.anos_analise; ano++) {
    const geracaoKwh = geracaoAno1 * Math.pow(1 - p.degradacao_modulo_ano, ano - 1);
    const tarifa = p.tarifa_kwh * Math.pow(1 + p.reajuste_tarifa_ano, ano - 1);
    const economia = geracaoKwh * tarifa;
    const antes = acumulado;
    acumulado += economia;
    if (paybackAnos === null && acumulado >= 0) {
      // interpola dentro do ano para não arredondar para cima
      paybackAnos = ano - 1 + -antes / economia;
    }
    fluxo.push({ ano, geracaoKwh, economia, acumulado });
  }

  return {
    geracaoMensalKwh: geracaoAno1 / 12,
    economiaPrimeiroAno: fluxo[0]?.economia ?? 0,
    paybackAnos,
    economiaTotal: fluxo.reduce((s, f) => s + f.economia, 0),
    fluxo,
  };
}
