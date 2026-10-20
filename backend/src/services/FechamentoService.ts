import { Modalidade, combinacoes } from "../modalidades";

type OpcoesFechamento = {
  dezenas: number[];
  condicao: number;
  garantia: number;
};

// Acima disso o cálculo passa de alguns segundos; o limite é sobre pares (jogo candidato × cenário).
const LIMITE_OPERACOES = 300_000_000;
// As máscaras usam um bit por dezena escolhida e a tabela de bits tem 2^20 posições.
const MAX_BITS = 20;

/**
 * Fechamento com garantia: escolhe o menor número de jogos (busca gulosa) tal que,
 * se pelo menos `condicao` das sorteadas estiverem entre as `dezenas` escolhidas,
 * algum jogo faz no mínimo `garantia` pontos.
 */
export class FechamentoService {
  private bitsLigados?: Uint8Array;

  constructor(private readonly modalidade: Modalidade) {}

  validar({ dezenas, condicao, garantia }: OpcoesFechamento): string | null {
    const { totalNumeros, dezenasPorJogo, faixasPremio, fechamento } = this.modalidade;
    const minimaGarantia = faixasPremio[0];
    const maxDezenas = Math.min(fechamento.maxDezenas, MAX_BITS);
    const n = dezenas.length;
    if (new Set(dezenas).size !== n || dezenas.some((d) => !Number.isInteger(d) || d < 1 || d > totalNumeros)) {
      return `As dezenas devem ser números diferentes entre 1 e ${totalNumeros}.`;
    }
    if (n < fechamento.minDezenas || n > maxDezenas) {
      return `Escolha entre ${fechamento.minDezenas} e ${maxDezenas} dezenas.`;
    }
    if (!Number.isInteger(garantia) || garantia < minimaGarantia || garantia > dezenasPorJogo) {
      return `A garantia deve ser entre ${minimaGarantia} e ${dezenasPorJogo} pontos.`;
    }
    if (!Number.isInteger(condicao) || condicao < garantia || condicao > dezenasPorJogo) {
      return `A condição deve ficar entre a garantia e ${dezenasPorJogo} acertos.`;
    }
    const operacoes = combinacoes(n, dezenasPorJogo) * combinacoes(n, condicao);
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
    const candidatos = this.mascaras(n, this.modalidade.dezenasPorJogo);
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
      desdobramentoCompleto: combinacoes(n, this.modalidade.dezenasPorJogo),
      probabilidadeCondicao: this.probabilidadeCondicao(n, condicao),
      jogos,
    };
  }

  // Chance de pelo menos `condicao` das sorteadas caírem dentro das n dezenas escolhidas.
  private probabilidadeCondicao(n: number, condicao: number): number {
    const { totalNumeros, dezenasPorJogo } = this.modalidade;
    const total = combinacoes(totalNumeros, dezenasPorJogo);
    let favoraveis = 0;
    for (let j = condicao; j <= Math.min(dezenasPorJogo, n); j++) {
      favoraveis += combinacoes(n, j) * combinacoes(totalNumeros - n, dezenasPorJogo - j);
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
      const tabela = new Uint8Array(1 << MAX_BITS);
      for (let i = 1; i < tabela.length; i++) tabela[i] = tabela[i >> 1] + (i & 1);
      this.bitsLigados = tabela;
    }
    return this.bitsLigados;
  }
}
