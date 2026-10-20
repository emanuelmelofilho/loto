import { Modalidade } from "../modalidades";
import { ResultadoConcurso } from "../types/ResultadoConcurso";

type ResultadoApi = {
  numero: number;
  listaDezenas: string[];
};

const TAMANHO_LOTE = 100;

export class ResultadosApiService {
  private readonly urlBase: string;

  constructor(private readonly modalidade: Modalidade) {
    this.urlBase = `https://servicebus2.caixa.gov.br/portaldeloterias/api/${modalidade.id}`;
  }

  /**
   * Busca os concursos que faltam. Numa base vazia isso pode significar milhares de requisições,
   * então `aoSalvarLote` recebe o progresso a cada lote e uma falha no meio não perde o que já veio.
   */
  async sincronizar(
    resultadosAtuais: ResultadoConcurso[],
    aoSalvarLote?: (parciais: ResultadoConcurso[]) => void
  ): Promise<ResultadoConcurso[]> {
    const ultimoDisponivel = await this.buscar();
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
      const resultado = numero === ultimoDisponivel.concurso ? ultimoDisponivel : await this.buscar(numero);
      novosResultados.push(resultado);
      if (aoSalvarLote && novosResultados.length % TAMANHO_LOTE === 0) aoSalvarLote(mesclar(novosResultados));
    }

    return mesclar(novosResultados);
  }

  private async buscar(numero?: number): Promise<ResultadoConcurso> {
    const url = numero ? `${this.urlBase}/${numero}` : this.urlBase;
    const resposta = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "loto-app/1.0" },
      signal: AbortSignal.timeout(15000),
    });

    if (!resposta.ok) {
      throw new Error(`API da Caixa retornou HTTP ${resposta.status}.`);
    }

    const dados = (await resposta.json()) as ResultadoApi;
    const dezenas = dados.listaDezenas?.map(Number).filter((numero) => Number.isFinite(numero));

    if (!dados.numero || !dezenas || dezenas.length !== this.modalidade.dezenasPorJogo) {
      throw new Error("A API da Caixa retornou um resultado inválido.");
    }

    return {
      concurso: dados.numero,
      dezenas: dezenas.sort((a, b) => a - b),
    };
  }
}
