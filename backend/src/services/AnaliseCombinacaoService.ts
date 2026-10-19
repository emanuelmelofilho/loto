export type ResultadoAnalise = {
  soma: number;
  pares: number;
  impares: number;
  primos: number;
  repetidosComUltimoConcurso: number;
  scoreHeuristico: number;
};

export class AnaliseCombinacaoService {
  private readonly primos = [2, 3, 5, 7, 11, 13, 17, 19, 23];
  private readonly moldura = [1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 25];

  analisar(combinacao: number[], ultimoConcurso: number[]): ResultadoAnalise {
    const soma = combinacao.reduce((total, numero) => total + numero, 0);
    const pares = combinacao.filter((numero) => numero % 2 === 0).length;
    const primos = combinacao.filter((numero) => this.primos.includes(numero)).length;

    return {
      soma,
      pares,
      impares: 15 - pares,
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
    let score = 0;
    if (soma >= 180 && soma <= 220) score += 2;
    if (pares >= 6 && pares <= 9) score += 2;

    const naMoldura = combinacao.filter((numero) => this.moldura.includes(numero)).length;
    if (naMoldura >= 8 && naMoldura <= 11) score += 1;
    if (primos >= 3 && primos <= 6) score += 1;

    return score;
  }
}
