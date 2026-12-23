// Parâmetros do gerador de jogos: os pesos da nota de cada dezena e as janelas de histórico.
// O Node gera os jogos com eles; o laboratório em Python os testa e otimiza. A cópia em
// analytics-python/app/generator.py (ParametrosGerador) precisa ter o mesmo padrão e os mesmos limites.
export type ParametrosGerador = {
  pesoFrequencia: number;
  pesoTendencia: number;
  pesoAtraso: number;
  // Concursos usados nos perfis das dezenas (frequência, tendência e atraso).
  janelaPerfis: number;
  // Concursos usados no score dos jogos (repetidos do último).
  janelaBase: number;
};

export const PARAMETROS_PADRAO: ParametrosGerador = {
  pesoFrequencia: 0.45,
  pesoTendencia: 0.35,
  pesoAtraso: 0.2,
  janelaPerfis: 30,
  janelaBase: 10,
};

// Os mesmos limites da busca do Optuna (analytics-python/app/optimizer.py, LIMITES).
export const LIMITES_JANELAS = {
  janelaPerfis: [10, 60],
  janelaBase: [5, 20],
} as const;

export const historicoNecessario = (parametros: ParametrosGerador) =>
  Math.max(parametros.janelaPerfis, parametros.janelaBase);

const numeroFinito = (valor: unknown): valor is number => typeof valor === "number" && Number.isFinite(valor);

// Valida e normaliza (pesos somando 1). Devolve uma mensagem de erro em vez de lançar.
export function validarParametros(entrada: any): { parametros: ParametrosGerador } | { erro: string } {
  const pesos = [entrada?.pesoFrequencia, entrada?.pesoTendencia, entrada?.pesoAtraso];
  if (!pesos.every((peso) => numeroFinito(peso) && peso >= 0)) {
    return { erro: "Os pesos precisam ser números maiores ou iguais a zero." };
  }
  const total = pesos.reduce((soma, peso) => soma + peso, 0);
  if (total <= 0) return { erro: "Ao menos um peso precisa ser maior que zero." };

  for (const chave of ["janelaPerfis", "janelaBase"] as const) {
    const valor = entrada?.[chave];
    const [minimo, maximo] = LIMITES_JANELAS[chave];
    if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
      return { erro: `${chave} precisa ser um inteiro entre ${minimo} e ${maximo}.` };
    }
  }

  return {
    parametros: {
      pesoFrequencia: pesos[0] / total,
      pesoTendencia: pesos[1] / total,
      pesoAtraso: pesos[2] / total,
      janelaPerfis: entrada.janelaPerfis,
      janelaBase: entrada.janelaBase,
    },
  };
}
