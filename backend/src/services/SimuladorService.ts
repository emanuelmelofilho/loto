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

export class SimuladorService {
  private readonly quantidadeConcursosBase = 10;
  private readonly universo = Array.from({ length: 25 }, (_, indice) => indice + 1);
  private readonly moldura = [1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 25];

  // O backtest usa menos candidatos para conseguir simular centenas de concursos em poucos segundos.
  constructor(private readonly quantidadeCandidatos = 8000) {}

  gerar(resultados: ResultadoConcurso[], quantidade = 10) {
    const ordenados = [...resultados].sort((a, b) => b.concurso - a.concurso);
    const ultimos10 = ordenados.slice(0, this.quantidadeConcursosBase);

    if (ultimos10.length === 0) {
      throw new Error("Nenhum resultado carregado.");
    }

    const janelaAmpliada = ordenados.slice(0, 30);
    const perfis = this.calcularPerfis(janelaAmpliada);
    const estrategias = ["equilibrada", "quentes", "contraria", "ciclica", "caotica"];
    const candidatosPorChave = new Map<string, Candidato>();
    for (let indice = 0; indice < this.quantidadeCandidatos; indice++) {
      const estrategia = estrategias[indice % estrategias.length];
      const combinacao = this.amostragemPonderada(perfis, estrategia);
      const candidato = {
        combinacao,
        score: this.pontuar(combinacao, perfis, ultimos10) + Math.random() * 12,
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
      baseConcursos: ultimos10.map((resultado) => resultado.concurso),
      totalBase: ultimos10.length,
      estrategia: "ensemble-adaptativo + aleatoriedade-controlada + portfolio-anticorrelacionado",
      melhores: jogos.map((jogo) => ({
        combinacao: jogo.combinacao,
        score: Number(jogo.score.toFixed(4)),
        estrategia: jogo.estrategia,
      })),
    };
  }

  private calcularPerfis(resultados: ResultadoConcurso[]): PerfilNumero[] {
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
          frequenciaNormalizada * 0.45 +
          tendenciaNormalizada * 0.35 +
          atrasoControlado * 0.2,
        frequencia: frequenciaNormalizada,
        atraso: atrasoControlado,
      };
    });
  }

  private amostragemPonderada(perfis: PerfilNumero[], estrategia: string): number[] {
    const disponiveis = [...perfis];
    const combinacao: number[] = [];

    while (combinacao.length < 15 && disponiveis.length > 0) {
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
    const perfilPorNumero = new Map(perfis.map((perfil) => [perfil.numero, perfil]));
    const soma = combinacao.reduce((total, numero) => total + numero, 0);
    const pares = combinacao.filter((numero) => numero % 2 === 0).length;
    const moldura = combinacao.filter((numero) => this.moldura.includes(numero)).length;
    const repetidosUltimo = combinacao.filter((numero) => resultados[0].dezenas.includes(numero)).length;
    const linhas = new Set(combinacao.map((numero) => Math.ceil(numero / 5))).size;
    const colunas = new Set(combinacao.map((numero) => ((numero - 1) % 5) + 1)).size;
    const qualidadeNumeros = combinacao.reduce(
      (total, numero) => total + (perfilPorNumero.get(numero)?.score || 0),
      0
    );

    let score = qualidadeNumeros * 100;
    score -= Math.abs(soma - 195) * 0.12;
    score += pares >= 6 && pares <= 9 ? 8 : -Math.abs(pares - 7.5) * 2;
    score += moldura >= 8 && moldura <= 11 ? 5 : -Math.abs(moldura - 9.5);
    score += linhas >= 4 && colunas >= 4 ? 4 : -3;
    score += repetidosUltimo >= 7 && repetidosUltimo <= 10 ? 3 : -1;

    return Number(score.toFixed(4));
  }

  private selecionarPortfolio(candidatos: Candidato[], quantidade: number): Candidato[] {
    const ordenados = [...candidatos]
      .sort((a, b) => b.score - a.score)
      .map((candidato) => ({ ...candidato, mascara: this.mascara(candidato.combinacao) }));
    const selecionados: typeof ordenados = [];

    while (selecionados.length < quantidade && ordenados.length > 0) {
      let melhorIndice = 0;
      let melhorValor = Number.NEGATIVE_INFINITY;

      ordenados.forEach((candidato, indice) => {
        const intersecoes = selecionados.map((selecionado) =>
          this.contarBits(candidato.mascara & selecionado.mascara)
        );
        const maiorIntersecao = intersecoes.length ? Math.max(...intersecoes) : 0;
        const limiteIntersecao = selecionados.length < 5 ? 10 : 11;
        if (selecionados.length > 0 && maiorIntersecao > limiteIntersecao) return;
        // Quantas vezes as dezenas do candidato já aparecem nos selecionados = soma das interseções.
        const usoDasDezenas = intersecoes.reduce((total, valor) => total + valor, 0);
        const repeticaoMedia = intersecoes.length ? usoDasDezenas / intersecoes.length : 0;
        const estrategiaNova = selecionados.some(
          (selecionado) => selecionado.estrategia === candidato.estrategia
        ) ? 0 : 40;
        const excessoIntersecao = Math.max(0, maiorIntersecao - 9);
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

  private mascara(combinacao: number[]): number {
    return combinacao.reduce((mascara, numero) => mascara | (1 << numero), 0);
  }

  private contarBits(valor: number): number {
    let total = 0;
    for (let resto = valor; resto; resto &= resto - 1) total++;
    return total;
  }
}
