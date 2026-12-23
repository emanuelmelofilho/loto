import { Modalidade, combinacoes, universo } from "../modalidades";
import { ResultadoConcurso } from "../types/ResultadoConcurso";
import { PARAMETROS_PADRAO, ParametrosGerador, historicoNecessario } from "../parametrosGerador";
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

export class BacktestService {
  // Menos candidatos que o gerador da tela: a seleção final é a mesma, só com uma busca mais curta.
  private readonly simulador: SimuladorService;
  private readonly universo: number[];

  constructor(
    private readonly modalidade: Modalidade,
    private readonly parametros: () => ParametrosGerador = () => PARAMETROS_PADRAO
  ) {
    this.simulador = new SimuladorService(modalidade, 1500, parametros);
    this.universo = universo(modalidade);
  }

  executar(resultados: ResultadoConcurso[], { concursos, jogosPorConcurso }: OpcoesBacktest) {
    // Histórico que o gerador consulta antes de cada alvo, conforme os parâmetros em uso.
    const janelaHistorico = historicoNecessario(this.parametros());
    const ordenados = [...resultados].sort((a, b) => a.concurso - b.concurso);
    const inicio = Math.max(janelaHistorico, ordenados.length - concursos);
    const alvos = ordenados.slice(inicio);
    if (alvos.length === 0) {
      throw new Error(`São necessários pelo menos ${janelaHistorico + 1} concursos para o backtest.`);
    }

    const acertosGerador: number[][] = [];
    const acertosAleatorio: number[][] = [];
    const porConcurso = alvos.map((alvo, indice) => {
      // O gerador só enxerga concursos anteriores ao alvo, como aconteceria de verdade.
      const historico = ordenados.slice(inicio + indice - janelaHistorico, inicio + indice);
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
    return pool.slice(0, this.modalidade.dezenasPorJogo);
  }

  private resumir(acertos: number[]): Desempenho {
    const distribuicao: Record<number, number> = {};
    for (let k = 0; k <= this.modalidade.dezenasPorJogo; k++) distribuicao[k] = 0;
    acertos.forEach((valor) => distribuicao[valor]++);

    return {
      distribuicao,
      mediaAcertos: Number((acertos.reduce((total, valor) => total + valor, 0) / acertos.length).toFixed(4)),
      premiados: this.modalidade.faixasPremio.reduce((total, faixa) => total + distribuicao[faixa], 0),
      melhorAcerto: Math.max(...acertos),
    };
  }

  // Distribuição hipergeométrica: as dezenas apostadas contra as sorteadas, no universo da modalidade.
  private teorico(totalJogos: number) {
    const { totalNumeros: n, dezenasPorJogo: d } = this.modalidade;
    const totalCombinacoes = combinacoes(n, d);
    const probabilidades: Record<number, number> = {};
    const esperado: Record<number, number> = {};
    for (let k = 0; k <= d; k++) {
      probabilidades[k] = (combinacoes(d, k) * combinacoes(n - d, d - k)) / totalCombinacoes;
      esperado[k] = Number((probabilidades[k] * totalJogos).toFixed(2));
    }
    return { mediaAcertos: (d * d) / n, probabilidades, esperado };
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
}
