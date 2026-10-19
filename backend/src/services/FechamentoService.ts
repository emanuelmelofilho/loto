type OpcoesFechamento = {
  dezenas: number[];
  condicao: number;
  garantia: number;
};

// Acima disso o cálculo passa de alguns segundos; o limite é sobre pares (jogo candidato × cenário).
const LIMITE_OPERACOES = 300_000_000;
const MIN_DEZENAS = 16;
const MAX_DEZENAS = 20;

/**
 * Fechamento com garantia: escolhe o menor número de jogos (busca gulosa) tal que,
 * se pelo menos `condicao` das 15 sorteadas estiverem entre as `dezenas` escolhidas,
 * algum jogo faz no mínimo `garantia` pontos.
 */
export class FechamentoService {
  private bitsLigados?: Uint8Array;

  validar({ dezenas, condicao, garantia }: OpcoesFechamento): string | null {
    const n = dezenas.length;
    if (new Set(dezenas).size !== n || dezenas.some((d) => !Number.isInteger(d) || d < 1 || d > 25)) {
      return "As dezenas devem ser números diferentes entre 1 e 25.";
    }
    if (n < MIN_DEZENAS || n > MAX_DEZENAS) {
      return `Escolha entre ${MIN_DEZENAS} e ${MAX_DEZENAS} dezenas.`;
    }
    if (!Number.isInteger(garantia) || garantia < 11 || garantia > 15) {
      return "A garantia deve ser entre 11 e 15 pontos.";
    }
    if (!Number.isInteger(condicao) || condicao < garantia || condicao > 15) {
      return "A condição deve ficar entre a garantia e 15 acertos.";
    }
    const operacoes = this.combinacoes(n, 15) * this.combinacoes(n, condicao);
    if (operacoes > LIMITE_OPERACOES) {
      return "Essa combinação é pesada demais para calcular. Reduza as dezenas ou aumente a condição.";
    }
    return null;
  }

  gerar({ dezenas, condicao, garantia }: OpcoesFechamento) {
    const ordenadas = [...dezenas].sort((a, b) => a - b);
    const n = ordenadas.length;
    const popcount = this.tabelaBits();

    // Cada jogo e cada cenário vira uma máscara de bits sobre as n dezenas escolhidas.
    const candidatos = this.mascaras(n, 15);
    const cenarios = this.mascaras(n, condicao);
    const cobre = (jogo: number, cenario: number) => popcount[jogo & cenario] >= garantia;

    const cobertura = new Int32Array(candidatos.length);
    for (let c = 0; c < candidatos.length; c++) {
      let total = 0;
      for (let s = 0; s < cenarios.length; s++) if (cobre(candidatos[c], cenarios[s])) total++;
      cobertura[c] = total;
    }

    const coberto = new Uint8Array(cenarios.length);
    let restantes = cenarios.length;
    const escolhidos: number[] = [];
    while (restantes > 0) {
      let melhor = 0;
      for (let c = 1; c < candidatos.length; c++) if (cobertura[c] > cobertura[melhor]) melhor = c;
      const jogo = candidatos[melhor];
      escolhidos.push(jogo);

      // Atualiza a cobertura marginal só para os cenários que este jogo acabou de cobrir.
      for (let s = 0; s < cenarios.length; s++) {
        if (coberto[s] || !cobre(jogo, cenarios[s])) continue;
        coberto[s] = 1;
        restantes--;
        for (let c = 0; c < candidatos.length; c++) if (cobre(candidatos[c], cenarios[s])) cobertura[c]--;
      }
    }

    const garantido = cenarios.every((cenario) => escolhidos.some((jogo) => cobre(jogo, cenario)));
    if (!garantido) throw new Error("Falha interna ao verificar a garantia do fechamento.");

    const jogos = escolhidos.map((mascara) => ordenadas.filter((_, bit) => mascara & (1 << bit)));
    return {
      dezenas: ordenadas,
      condicao,
      garantia,
      totalJogos: jogos.length,
      desdobramentoCompleto: this.combinacoes(n, 15),
      probabilidadeCondicao: this.probabilidadeCondicao(n, condicao),
      jogos,
    };
  }

  // Chance de pelo menos `condicao` das 15 sorteadas caírem dentro das n dezenas escolhidas.
  private probabilidadeCondicao(n: number, condicao: number): number {
    const total = this.combinacoes(25, 15);
    let favoraveis = 0;
    for (let j = condicao; j <= Math.min(15, n); j++) {
      favoraveis += this.combinacoes(n, j) * this.combinacoes(25 - n, 15 - j);
    }
    return favoraveis / total;
  }

  private mascaras(n: number, k: number): Uint32Array {
    const resultado: number[] = [];
    const combinar = (inicio: number, tamanho: number, mascara: number) => {
      if (tamanho === k) {
        resultado.push(mascara);
        return;
      }
      for (let bit = inicio; bit <= n - (k - tamanho); bit++) combinar(bit + 1, tamanho + 1, mascara | (1 << bit));
    };
    combinar(0, 0, 0);
    return Uint32Array.from(resultado);
  }

  private tabelaBits(): Uint8Array {
    if (!this.bitsLigados) {
      const tabela = new Uint8Array(1 << MAX_DEZENAS);
      for (let i = 1; i < tabela.length; i++) tabela[i] = tabela[i >> 1] + (i & 1);
      this.bitsLigados = tabela;
    }
    return this.bitsLigados;
  }

  private combinacoes(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    let resultado = 1;
    for (let indice = 1; indice <= k; indice++) resultado = (resultado * (n - k + indice)) / indice;
    return Math.round(resultado);
  }
}
