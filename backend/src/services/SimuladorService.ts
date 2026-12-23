import { Modalidade, moldura, universo } from "../modalidades";
import { PARAMETROS_PADRAO, ParametrosGerador } from "../parametrosGerador";
import { ResultadoConcurso } from "../types/ResultadoConcurso";

type Candidato = {
  combinacao: number[];
  score: number;
  estrategia: string;
};

type PerfilNumero = {
  numero: number;
  score: number;
  frequencia: number;
  atraso: number;
};

// Três palavras de 32 bits cobrem até a dezena 95 (a Quina vai até 80).
type Mascara = [number, number, number];

export class SimuladorService {
  private readonly universo: number[];
  private readonly moldura: Set<number>;
  private readonly tamanho: number;
  private readonly linhasVolante: number;
  private readonly somaMedia: number;
  private readonly somaDesvio: number;

  // O backtest usa menos candidatos para conseguir simular centenas de concursos em poucos segundos.
  // Os parâmetros vêm de uma função para que uma troca aplicada pelo laboratório valha na próxima geração.
  constructor(
    private readonly modalidade: Modalidade,
    private readonly quantidadeCandidatos = 8000,
    private readonly parametros: () => ParametrosGerador = () => PARAMETROS_PADRAO
  ) {
    const { totalNumeros: n, dezenasPorJogo: k, colunasVolante } = modalidade;
    this.universo = universo(modalidade);
    this.moldura = new Set(moldura(modalidade));
    this.tamanho = k;
    this.linhasVolante = Math.ceil(n / colunasVolante);
    // Média e desvio-padrão da soma de k dezenas sorteadas sem reposição entre 1 e n.
    this.somaMedia = (k * (n + 1)) / 2;
    this.somaDesvio = Math.sqrt(((k * (n * n - 1)) / 12) * ((n - k) / (n - 1)));
  }

  gerar(resultados: ResultadoConcurso[], quantidade = 10) {
    const parametros = this.parametros();
    const ordenados = [...resultados].sort((a, b) => b.concurso - a.concurso);
    const base = ordenados.slice(0, parametros.janelaBase);

    if (base.length === 0) {
      throw new Error("Nenhum resultado carregado.");
    }

    const perfis = this.calcularPerfis(ordenados.slice(0, parametros.janelaPerfis), parametros);
    const estrategias = ["equilibrada", "quentes", "contraria", "ciclica", "caotica"];
    const candidatosPorChave = new Map<string, Candidato>();
    for (let indice = 0; indice < this.quantidadeCandidatos; indice++) {
      const estrategia = estrategias[indice % estrategias.length];
      const combinacao = this.amostragemPonderada(perfis, estrategia);
      const candidato = {
        combinacao,
        score: this.pontuar(combinacao, perfis, base) + Math.random() * 12,
        estrategia,
      };
      const chave = combinacao.join(",");
      const anterior = candidatosPorChave.get(chave);
      if (!anterior || candidato.score > anterior.score) {
        candidatosPorChave.set(chave, candidato);
      }
    }
    const candidatos = [...candidatosPorChave.values()];
    const jogos = this.selecionarPortfolio(candidatos, quantidade);

    return {
      baseConcursos: base.map((resultado) => resultado.concurso),
      totalBase: base.length,
      estrategia: "ensemble-adaptativo + aleatoriedade-controlada + portfolio-anticorrelacionado",
      melhores: jogos.map((jogo) => ({
        combinacao: jogo.combinacao,
        score: Number(jogo.score.toFixed(4)),
        estrategia: jogo.estrategia,
      })),
    };
  }

  private calcularPerfis(resultados: ResultadoConcurso[], parametros = this.parametros()): PerfilNumero[] {
    return this.universo.map((numero) => {
      let frequencia = 0;
      let tendencia = 0;
      let atraso = resultados.length;

      resultados.forEach((resultado, indice) => {
        if (resultado.dezenas.includes(numero)) {
          frequencia++;
          tendencia += resultados.length - indice;
          atraso = Math.min(atraso, indice);
        }
      });

      const frequenciaNormalizada = frequencia / resultados.length;
      const tendenciaNormalizada = tendencia / (resultados.length * (resultados.length + 1) / 2);
      const atrasoControlado = atraso / resultados.length;

      return {
        numero,
        score:
          frequenciaNormalizada * parametros.pesoFrequencia +
          tendenciaNormalizada * parametros.pesoTendencia +
          atrasoControlado * parametros.pesoAtraso,
        frequencia: frequenciaNormalizada,
        atraso: atrasoControlado,
      };
    });
  }

  private amostragemPonderada(perfis: PerfilNumero[], estrategia: string): number[] {
    const disponiveis = [...perfis];
    const combinacao: number[] = [];

    while (combinacao.length < this.tamanho && disponiveis.length > 0) {
      const peso = (perfil: PerfilNumero) => {
        if (estrategia === "quentes") return 0.1 + perfil.score ** 2;
        if (estrategia === "contraria") return 0.1 + (1 - perfil.frequencia) * 0.7 + perfil.atraso * 0.3;
        if (estrategia === "ciclica") return 0.1 + Math.abs(0.45 - perfil.atraso) + Math.random() * 0.25;
        if (estrategia === "caotica") return 0.2 + Math.random();
        return 0.2 + perfil.score * 0.55 + Math.random() * 0.35;
      };
      const pesos = disponiveis.map(peso);
      const totalPeso = pesos.reduce((total, valor) => total + valor, 0);
      let alvo = Math.random() * totalPeso;
      let escolhido = disponiveis[disponiveis.length - 1];

      for (let indice = 0; indice < disponiveis.length; indice++) {
        const perfil = disponiveis[indice];
        alvo -= pesos[indice];
        if (alvo <= 0) {
          escolhido = perfil;
          break;
        }
      }

      combinacao.push(escolhido.numero);
      disponiveis.splice(disponiveis.indexOf(escolhido), 1);
    }

    return combinacao.sort((a, b) => a - b);
  }

  private pontuar(
    combinacao: number[],
    perfis: PerfilNumero[],
    resultados: ResultadoConcurso[]
  ): number {
    const { referencias, colunasVolante } = this.modalidade;
    const meio = ([minimo, maximo]: [number, number]) => (minimo + maximo) / 2;
    const dentro = (valor: number, [minimo, maximo]: [number, number]) => valor >= minimo && valor <= maximo;
    // Exige que o jogo ocupe ~80% das linhas/colunas que ele conseguiria ocupar.
    const espalhamentoMinimo = (dimensao: number) => Math.floor(Math.min(dimensao, this.tamanho) * 0.8);

    const perfilPorNumero = new Map(perfis.map((perfil) => [perfil.numero, perfil]));
    const soma = combinacao.reduce((total, numero) => total + numero, 0);
    const pares = combinacao.filter((numero) => numero % 2 === 0).length;
    const moldura = combinacao.filter((numero) => this.moldura.has(numero)).length;
    const repetidosUltimo = combinacao.filter((numero) => resultados[0].dezenas.includes(numero)).length;
    const linhas = new Set(combinacao.map((numero) => Math.ceil(numero / colunasVolante))).size;
    const colunas = new Set(combinacao.map((numero) => ((numero - 1) % colunasVolante) + 1)).size;
    const qualidadeNumeros = combinacao.reduce(
      (total, numero) => total + (perfilPorNumero.get(numero)?.score || 0),
      0
    );

    // Pesos calibrados na Lotofácil (15 dezenas); a qualidade e a soma são normalizadas para valer igual nas outras.
    let score = qualidadeNumeros * (1500 / this.tamanho);
    score -= (Math.abs(soma - this.somaMedia) / this.somaDesvio) * 2.2;
    score += dentro(pares, referencias.pares) ? 8 : -Math.abs(pares - meio(referencias.pares)) * 2;
    score += dentro(moldura, referencias.moldura) ? 5 : -Math.abs(moldura - meio(referencias.moldura));
    score += linhas >= espalhamentoMinimo(this.linhasVolante) && colunas >= espalhamentoMinimo(colunasVolante) ? 4 : -3;
    score += dentro(repetidosUltimo, referencias.repetidos) ? 3 : -1;

    return Number(score.toFixed(4));
  }

  private selecionarPortfolio(candidatos: Candidato[], quantidade: number): Candidato[] {
    const ordenados = [...candidatos]
      .sort((a, b) => b.score - a.score)
      .map((candidato) => ({ ...candidato, mascara: this.mascara(candidato.combinacao) }));
    const selecionados: typeof ordenados = [];
    // Limites de sobreposição entre jogos, proporcionais ao tamanho (10, 11 e 9 de 15 na Lotofácil).
    const limiteInicial = Math.round(this.tamanho * (10 / 15));
    const limiteFinal = Math.round(this.tamanho * (11 / 15));
    const sobreposicaoTolerada = Math.round(this.tamanho * (9 / 15));

    while (selecionados.length < quantidade && ordenados.length > 0) {
      let melhorIndice = 0;
      let melhorValor = Number.NEGATIVE_INFINITY;

      ordenados.forEach((candidato, indice) => {
        const intersecoes = selecionados.map((selecionado) =>
          this.contarIntersecao(candidato.mascara, selecionado.mascara)
        );
        const maiorIntersecao = intersecoes.length ? Math.max(...intersecoes) : 0;
        const limiteIntersecao = selecionados.length < 5 ? limiteInicial : limiteFinal;
        if (selecionados.length > 0 && maiorIntersecao > limiteIntersecao) return;
        // Quantas vezes as dezenas do candidato já aparecem nos selecionados = soma das interseções.
        const usoDasDezenas = intersecoes.reduce((total, valor) => total + valor, 0);
        const repeticaoMedia = intersecoes.length ? usoDasDezenas / intersecoes.length : 0;
        const estrategiaNova = selecionados.some(
          (selecionado) => selecionado.estrategia === candidato.estrategia
        ) ? 0 : 40;
        const excessoIntersecao = Math.max(0, maiorIntersecao - sobreposicaoTolerada);
        const valor = candidato.score + estrategiaNova - repeticaoMedia * 2.5 -
          excessoIntersecao ** 2 * 5 - usoDasDezenas * 0.45 + Math.random() * 5;

        if (valor > melhorValor) {
          melhorValor = valor;
          melhorIndice = indice;
        }
      });

      selecionados.push(ordenados.splice(melhorIndice, 1)[0]);
    }

    return selecionados.map(({ mascara, ...candidato }) => candidato);
  }

  private mascara(combinacao: number[]): Mascara {
    const mascara: Mascara = [0, 0, 0];
    combinacao.forEach((numero) => {
      mascara[numero >> 5] |= 1 << (numero & 31);
    });
    return mascara;
  }

  private contarIntersecao(a: Mascara, b: Mascara): number {
    return this.contarBits(a[0] & b[0]) + this.contarBits(a[1] & b[1]) + this.contarBits(a[2] & b[2]);
  }

  private contarBits(valor: number): number {
    let total = 0;
    for (let resto = valor; resto; resto &= resto - 1) total++;
    return total;
  }
}
