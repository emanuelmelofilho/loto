import { Modalidade, combinacoes } from "../modalidades";

export class DesdobramentoService {
  constructor(private readonly modalidade: Modalidade) {}

  gerar(escolhidas: number[], excluidas: number[]) {
    const tamanho = this.modalidade.dezenasPorJogo;
    const restantes = escolhidas.filter((numero) => !excluidas.includes(numero));
    const total = combinacoes(restantes.length, tamanho);
    if (total > 1000) {
      throw new Error(
        `Essa combinação geraria ${total} jogos. Tente reduzir a quantidade de números escolhidos.`
      );
    }

    const jogos = this.combinations(restantes, tamanho).map((jogo) => jogo.sort((a, b) => a - b));
    return { total: jogos.length, jogos };
  }

  private combinations(valores: number[], tamanho: number): number[][] {
    const resultado: number[][] = [];
    const combinar = (inicio: number, atual: number[]) => {
      if (atual.length === tamanho) {
        resultado.push([...atual]);
        return;
      }
      for (let indice = inicio; indice < valores.length; indice++) {
        combinar(indice + 1, [...atual, valores[indice]]);
      }
    };
    combinar(0, []);
    return resultado;
  }
}
