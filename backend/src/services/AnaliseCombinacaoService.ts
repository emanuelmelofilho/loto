import { Modalidade, ehPrimo, moldura } from "../modalidades";

export type ResultadoAnalise = {
  soma: number;
  pares: number;
  impares: number;
  primos: number;
  repetidosComUltimoConcurso: number;
  scoreHeuristico: number;
};

const dentro = (valor: number, [minimo, maximo]: [number, number]) => valor >= minimo && valor <= maximo;

export class AnaliseCombinacaoService {
  private readonly moldura: Set<number>;

  constructor(private readonly modalidade: Modalidade) {
    this.moldura = new Set(moldura(modalidade));
  }

  analisar(combinacao: number[], ultimoConcurso: number[]): ResultadoAnalise {
    const soma = combinacao.reduce((total, numero) => total + numero, 0);
    const pares = combinacao.filter((numero) => numero % 2 === 0).length;
    const primos = combinacao.filter(ehPrimo).length;

    return {
      soma,
      pares,
      impares: combinacao.length - pares,
      primos,
      repetidosComUltimoConcurso: combinacao.filter((numero) => ultimoConcurso.includes(numero)).length,
      scoreHeuristico: this.calcularScoreHeuristico(combinacao, soma, pares, primos),
    };
  }

  analisarUltimos(resultados: Array<{ concurso: number; dezenas: number[] }>, limite = 15) {
    const ordenados = [...resultados].sort((a, b) => b.concurso - a.concurso).slice(0, limite);
    const melhores = ordenados.map((resultado, indice) => {
      const anterior = ordenados[indice + 1]?.dezenas || [];
      return {
        concurso: resultado.concurso,
        combinacao: resultado.dezenas,
        ...this.analisar(resultado.dezenas, anterior),
      };
    });

    return { total: resultados.length, melhores };
  }

  private calcularScoreHeuristico(
    combinacao: number[],
    soma: number,
    pares: number,
    primos: number
  ): number {
    const { referencias } = this.modalidade;
    let score = 0;
    if (dentro(soma, referencias.soma)) score += 2;
    if (dentro(pares, referencias.pares)) score += 2;

    const naMoldura = combinacao.filter((numero) => this.moldura.has(numero)).length;
    if (dentro(naMoldura, referencias.moldura)) score += 1;
    if (dentro(primos, referencias.primos)) score += 1;

    return score;
  }
}
