import { Modalidade } from "../modalidades";
import { ResultadoConcurso } from "../types/ResultadoConcurso";

type Fonte = {
  nome: string;
  url: (numero?: number) => string;
  converter: (dados: any) => { numero: unknown; dezenas: unknown };
};

const TAMANHO_LOTE = 100;

export class ResultadosApiService {
  private readonly fontes: Fonte[];

  constructor(private readonly modalidade: Modalidade) {
    const urlCaixa = `https://servicebus2.caixa.gov.br/portaldeloterias/api/${modalidade.id}`;
    // A Caixa recusa IPs de fora do Brasil (caso do servidor de produção), então o espelho
    // comunitário dos mesmos resultados entra quando ela falha.
    const urlEspelho = `https://loteriascaixa-api.herokuapp.com/api/${modalidade.id}`;
    this.fontes = [
      {
        nome: "Caixa",
        url: (numero) => (numero ? `${urlCaixa}/${numero}` : urlCaixa),
        converter: (dados) => ({ numero: dados?.numero, dezenas: dados?.listaDezenas }),
      },
      {
        nome: "espelho",
        url: (numero) => `${urlEspelho}/${numero ?? "latest"}`,
        converter: (dados) => ({ numero: dados?.concurso, dezenas: dados?.dezenas }),
      },
    ];
  }

  /**
   * Busca os concursos que faltam. Numa base vazia isso pode significar milhares de requisições,
   * então `aoSalvarLote` recebe o progresso a cada lote e uma falha no meio não perde o que já veio.
   * Tenta as fontes em ordem; a seguinte só é usada se a anterior falhar.
   */
  async sincronizar(
    resultadosAtuais: ResultadoConcurso[],
    aoSalvarLote?: (parciais: ResultadoConcurso[]) => void
  ): Promise<ResultadoConcurso[]> {
    let atuais = resultadosAtuais;
    const salvarLote = (parciais: ResultadoConcurso[]) => {
      atuais = parciais;
      aoSalvarLote?.(parciais);
    };

    let ultimoErro: unknown;
    for (const fonte of this.fontes) {
      try {
        return await this.sincronizarCom(fonte, atuais, salvarLote);
      } catch (error) {
        ultimoErro = error;
      }
    }
    throw ultimoErro;
  }

  private async sincronizarCom(
    fonte: Fonte,
    resultadosAtuais: ResultadoConcurso[],
    aoSalvarLote: (parciais: ResultadoConcurso[]) => void
  ): Promise<ResultadoConcurso[]> {
    const ultimoDisponivel = await this.buscar(fonte);
    const maiorConcursoAtual = resultadosAtuais.reduce(
      (maior, resultado) => Math.max(maior, resultado.concurso),
      0
    );

    if (ultimoDisponivel.concurso <= maiorConcursoAtual) {
      return resultadosAtuais;
    }

    const mesclar = (novos: ResultadoConcurso[]) =>
      [...resultadosAtuais, ...novos].sort((a, b) => a.concurso - b.concurso);
    const novosResultados: ResultadoConcurso[] = [];
    for (let numero = maiorConcursoAtual + 1; numero <= ultimoDisponivel.concurso; numero++) {
      const resultado = numero === ultimoDisponivel.concurso ? ultimoDisponivel : await this.buscar(fonte, numero);
      novosResultados.push(resultado);
      if (novosResultados.length % TAMANHO_LOTE === 0) aoSalvarLote(mesclar(novosResultados));
    }

    return mesclar(novosResultados);
  }

  private async buscar(fonte: Fonte, numero?: number): Promise<ResultadoConcurso> {
    const resposta = await fetch(fonte.url(numero), {
      headers: { Accept: "application/json", "User-Agent": "loto-app/1.0" },
      signal: AbortSignal.timeout(15000),
    });

    if (!resposta.ok) {
      throw new Error(`API ${fonte.nome} retornou HTTP ${resposta.status}.`);
    }

    const { numero: concurso, dezenas: brutas } = fonte.converter(await resposta.json());
    const dezenas = Array.isArray(brutas)
      ? brutas.map(Number).filter((dezena) => Number.isFinite(dezena))
      : undefined;

    if (!Number.isInteger(concurso) || !dezenas || dezenas.length !== this.modalidade.dezenasPorJogo) {
      throw new Error(`A API ${fonte.nome} retornou um resultado inválido.`);
    }

    return {
      concurso: concurso as number,
      dezenas: dezenas.sort((a, b) => a - b),
    };
  }
}
