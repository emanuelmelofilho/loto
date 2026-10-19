import { ResultadoConcurso } from "../types/ResultadoConcurso";
import { SimuladorService } from "./SimuladorService";

type Desempenho = {
  distribuicao: Record<number, number>;
  mediaAcertos: number;
  premiados: number;
  melhorAcerto: number;
};

type OpcoesBacktest = {
  concursos: number;
  jogosPorConcurso: number;
};

const FAIXAS = [11, 12, 13, 14, 15];
const JANELA_HISTORICO = 30;

export class BacktestService {
  // Menos candidatos que o gerador da tela: a seleção final é a mesma, só com uma busca mais curta.
  private readonly simulador = new SimuladorService(1500);
  private readonly universo = Array.from({ length: 25 }, (_, indice) => indice + 1);

  executar(resultados: ResultadoConcurso[], { concursos, jogosPorConcurso }: OpcoesBacktest) {
    const ordenados = [...resultados].sort((a, b) => a.concurso - b.concurso);
    const inicio = Math.max(JANELA_HISTORICO, ordenados.length - concursos);
    const alvos = ordenados.slice(inicio);
    if (alvos.length === 0) {
      throw new Error(`São necessários pelo menos ${JANELA_HISTORICO + 1} concursos para o backtest.`);
    }

    const acertosGerador: number[][] = [];
    const acertosAleatorio: number[][] = [];
    const porConcurso = alvos.map((alvo, indice) => {
      // O gerador só enxerga concursos anteriores ao alvo, como aconteceria de verdade.
      const historico = ordenados.slice(inicio + indice - JANELA_HISTORICO, inicio + indice);
      const sorteadas = new Set(alvo.dezenas);
      const contar = (jogo: number[]) => jogo.filter((numero) => sorteadas.has(numero)).length;

      const gerador = this.simulador
        .gerar(historico, jogosPorConcurso)
        .melhores.map((jogo) => contar(jogo.combinacao));
      const aleatorio = Array.from({ length: jogosPorConcurso }, () => contar(this.jogoAleatorio()));
      acertosGerador.push(gerador);
      acertosAleatorio.push(aleatorio);

      return {
        concurso: alvo.concurso,
        melhorGerador: Math.max(...gerador),
        melhorAleatorio: Math.max(...aleatorio),
      };
    });

    const totalJogos = alvos.length * jogosPorConcurso;
    return {
      concursosAvaliados: alvos.length,
      primeiroConcurso: alvos[0].concurso,
      ultimoConcurso: alvos[alvos.length - 1].concurso,
      jogosPorConcurso,
      totalJogos,
      gerador: this.resumir(acertosGerador.flat()),
      aleatorio: this.resumir(acertosAleatorio.flat()),
      teorico: this.teorico(totalJogos),
      comparacao: this.comparar(acertosGerador, acertosAleatorio),
      porConcurso,
    };
  }

  private jogoAleatorio(): number[] {
    const pool = [...this.universo];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 15);
  }

  private resumir(acertos: number[]): Desempenho {
    const distribuicao: Record<number, number> = {};
    for (let k = 0; k <= 15; k++) distribuicao[k] = 0;
    acertos.forEach((valor) => distribuicao[valor]++);

    return {
      distribuicao,
      mediaAcertos: Number((acertos.reduce((total, valor) => total + valor, 0) / acertos.length).toFixed(4)),
      premiados: FAIXAS.reduce((total, faixa) => total + distribuicao[faixa], 0),
      melhorAcerto: Math.max(...acertos),
    };
  }

  // Distribuição hipergeométrica: 15 dezenas apostadas, 15 sorteadas entre 25.
  private teorico(totalJogos: number) {
    const totalCombinacoes = this.combinacoes(25, 15);
    const probabilidades: Record<number, number> = {};
    const esperado: Record<number, number> = {};
    for (let k = 5; k <= 15; k++) {
      probabilidades[k] = (this.combinacoes(15, k) * this.combinacoes(10, 15 - k)) / totalCombinacoes;
      esperado[k] = Number((probabilidades[k] * totalJogos).toFixed(2));
    }
    return { mediaAcertos: 9, probabilidades, esperado };
  }

  // Teste pareado por concurso: os jogos de um mesmo sorteio não são independentes entre si.
  private comparar(gerador: number[][], aleatorio: number[][]) {
    const media = (valores: number[]) => valores.reduce((total, valor) => total + valor, 0) / valores.length;
    const diferencas = gerador.map((jogos, indice) => media(jogos) - media(aleatorio[indice]));
    const diferencaMedia = media(diferencas);
    const variancia =
      diferencas.reduce((total, valor) => total + (valor - diferencaMedia) ** 2, 0) /
      Math.max(1, diferencas.length - 1);
    const erroPadrao = Math.sqrt(variancia / diferencas.length);
    const zScore = erroPadrao > 0 ? diferencaMedia / erroPadrao : 0;

    const significativo = Math.abs(zScore) >= 2;
    const veredito = !significativo
      ? "Sem diferença estatisticamente significativa: o gerador se comporta como jogos aleatórios."
      : zScore > 0
        ? "O gerador ficou acima do aleatório nesta amostra. Rode de novo com mais concursos para ver se a vantagem se mantém."
        : "O gerador ficou abaixo do aleatório nesta amostra.";

    return {
      diferencaMedia: Number(diferencaMedia.toFixed(4)),
      zScore: Number(zScore.toFixed(2)),
      significativo,
      veredito,
    };
  }

  private combinacoes(n: number, k: number): number {
    let resultado = 1;
    for (let indice = 1; indice <= k; indice++) resultado = (resultado * (n - k + indice)) / indice;
    return resultado;
  }
}
