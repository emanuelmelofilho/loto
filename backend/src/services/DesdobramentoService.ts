export class DesdobramentoService {
  calcularCombinacoes(n: number, k: number): number {
    if (k > n) return 0;
    let resultado = 1;
    for (let indice = 1; indice <= k; indice++) {
      resultado *= (n - indice + 1) / indice;
    }
    return Math.round(resultado);
  }

  gerar(escolhidas: number[], excluidas: number[]) {
    const restantes = escolhidas.filter((numero) => !excluidas.includes(numero));
    const total = this.calcularCombinacoes(restantes.length, 15);
    if (total > 1000) {
      throw new Error(
        `Essa combinação geraria ${total} jogos. Tente reduzir a quantidade de números escolhidos.`
      );
    }

    const jogos = this.combinations(restantes, 15).map((jogo) => jogo.sort((a, b) => a - b));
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
