import { ResultadoConcurso } from "../types/ResultadoConcurso";
import { DesempenhoJogoAcompanhado } from "../types/JogoAcompanhado";

export class EstatisticasService {
  calcular(resultados: ResultadoConcurso[], jogosAcompanhados: DesempenhoJogoAcompanhado[] = []) {
    const dezenas = resultados.map((resultado) => resultado.dezenas);
    return {
      frequencia: this.calcularFrequencia(dezenas),
      porPosicao: this.calcularPorPosicao(dezenas),
      repeticoes: this.calcularRepeticoes(dezenas),
      jogosAcompanhados,
    };
  }

  private calcularFrequencia(dezenas: number[][]): Record<number, number> {
    const frequencia: Record<number, number> = {};
    dezenas.flat().forEach((numero) => {
      frequencia[numero] = (frequencia[numero] || 0) + 1;
    });
    return frequencia;
  }

  private calcularPorPosicao(dezenas: number[][]): Record<number, Record<number, number>> {
    const porPosicao: Record<number, Record<number, number>> = {};
    dezenas.forEach((linha) => {
      linha.forEach((numero, indice) => {
        const posicao = indice + 1;
        porPosicao[posicao] ??= {};
        porPosicao[posicao][numero] = (porPosicao[posicao][numero] || 0) + 1;
      });
    });
    return porPosicao;
  }

  private calcularRepeticoes(dezenas: number[][]): number[] {
    const repeticoes: number[] = [];
    for (let indice = 1; indice < dezenas.length; indice++) {
      const atual = new Set(dezenas[indice]);
      const anterior = new Set(dezenas[indice - 1]);
      repeticoes.push([...atual].filter((numero) => anterior.has(numero)).length);
    }
    return repeticoes;
  }
}
