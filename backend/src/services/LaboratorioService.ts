import { ParametrosGerador } from "../parametrosGerador";
import { ResultadoConcurso } from "../types/ResultadoConcurso";

// Cliente do serviço Python (analytics-python), que só responde na rede interna do Docker.
const URL_LABORATORIO = (process.env.ANALYTICS_URL || "http://analytics:8000").replace(/\/$/, "");

export const TIPOS_TAREFA = ["frequencias", "backtest", "otimizacao", "montecarlo"] as const;
export type TipoTarefa = (typeof TIPOS_TAREFA)[number];

export class ErroLaboratorio extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export class LaboratorioService {
  async modalidades() {
    return this.chamar("GET", "/modalidades");
  }

  // `producao`: os parâmetros que o gerador do Node usa agora. O backtest e a otimização partem deles,
  // para que o laboratório teste exatamente o que os usuários recebem.
  async criarTarefa(
    tipo: TipoTarefa,
    modalidade: string,
    parametros: unknown,
    resultados: ResultadoConcurso[],
    producao: ParametrosGerador
  ) {
    // A simulação financeira não depende do histórico: não vale mandar milhares de concursos.
    const enviados = tipo === "montecarlo" ? [] : resultados;
    return this.chamar("POST", "/tarefas", { tipo, modalidade, parametros, resultados: enviados, producao });
  }

  async listarTarefas() {
    return this.chamar("GET", "/tarefas");
  }

  async obterTarefa(id: string) {
    return this.chamar("GET", `/tarefas/${encodeURIComponent(id)}`);
  }

  private async chamar(metodo: "GET" | "POST", caminho: string, corpo?: unknown) {
    let resposta: globalThis.Response;
    try {
      resposta = await fetch(`${URL_LABORATORIO}${caminho}`, {
        method: metodo,
        headers: corpo ? { "Content-Type": "application/json" } : undefined,
        body: corpo ? JSON.stringify(corpo) : undefined,
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new ErroLaboratorio(503, "O laboratório estatístico (serviço Python) não está respondendo.");
    }

    const dados: any = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      // FastAPI responde {detail}; a validação automática dele manda uma lista de erros.
      const detalhe = typeof dados?.detail === "string" ? dados.detail : "Parâmetros inválidos.";
      throw new ErroLaboratorio(resposta.status, detalhe);
    }
    return dados;
  }
}
