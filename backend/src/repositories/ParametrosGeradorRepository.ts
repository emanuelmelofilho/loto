import fs from "fs";
import { IdModalidade, ehIdModalidade } from "../modalidades";
import { PARAMETROS_PADRAO, ParametrosGerador, validarParametros } from "../parametrosGerador";

// Evidência do laboratório que justificou a troca, guardada para consulta.
export type EvidenciaOtimizacao = {
  tarefaId: string;
  periodoTeste: { primeiroConcurso: number; ultimoConcurso: number; concursos: number };
  excessoTeste: number;
  excessoTesteAnterior: number;
  pValorHolm: number | null;
  significativo: boolean;
};

export type RegistroParametros = ParametrosGerador & {
  aplicadoEm: string;
  origem: "padrao" | "otimizacao";
  evidencia?: EvidenciaOtimizacao;
};

type Arquivo = Partial<Record<IdModalidade, { atual: RegistroParametros | null; historico: RegistroParametros[] }>>;

const MAXIMO_HISTORICO = 20;

// Parâmetros do gerador em uso por produto. Sem registro, vale o padrão do código.
// Lido uma vez e mantido em memória: o gerador consulta a cada geração.
export class ParametrosGeradorRepository {
  private dados: Arquivo;

  constructor(private readonly filePath: string) {
    this.dados = this.ler();
  }

  obter(modalidade: IdModalidade): ParametrosGerador {
    const atual = this.dados[modalidade]?.atual;
    if (!atual) return PARAMETROS_PADRAO;
    const { pesoFrequencia, pesoTendencia, pesoAtraso, janelaPerfis, janelaBase } = atual;
    return { pesoFrequencia, pesoTendencia, pesoAtraso, janelaPerfis, janelaBase };
  }

  registro(modalidade: IdModalidade): { atual: RegistroParametros | null; historico: RegistroParametros[] } {
    return this.dados[modalidade] ?? { atual: null, historico: [] };
  }

  aplicar(modalidade: IdModalidade, parametros: ParametrosGerador, origem: RegistroParametros["origem"], evidencia?: EvidenciaOtimizacao) {
    const anterior = this.registro(modalidade);
    const novo: RegistroParametros = {
      ...parametros,
      aplicadoEm: new Date().toISOString(),
      origem,
      ...(evidencia ? { evidencia } : {}),
    };
    this.dados = {
      ...this.dados,
      [modalidade]: { atual: novo, historico: [novo, ...anterior.historico].slice(0, MAXIMO_HISTORICO) },
    };
    // Escreve num temporário e renomeia: um arquivo cortado no meio faria o gerador voltar ao padrão.
    const temporario = `${this.filePath}.tmp`;
    fs.writeFileSync(temporario, JSON.stringify(this.dados, null, 2));
    fs.renameSync(temporario, this.filePath);
    return novo;
  }

  private ler(): Arquivo {
    if (!fs.existsSync(this.filePath)) return {};
    try {
      const bruto = JSON.parse(fs.readFileSync(this.filePath, "utf-8"));
      const dados: Arquivo = {};
      for (const [id, valor] of Object.entries<any>(bruto ?? {})) {
        if (!ehIdModalidade(id)) continue;
        // Um registro inválido (editado à mão, por exemplo) é ignorado: vale o padrão.
        const valido = valor?.atual ? validarParametros(valor.atual) : null;
        dados[id] = {
          atual: valido && "parametros" in valido ? { ...valor.atual, ...valido.parametros } : null,
          historico: Array.isArray(valor?.historico) ? valor.historico : [],
        };
      }
      return dados;
    } catch (error) {
      console.error("Erro ao ler os parâmetros do gerador; usando o padrão:", error);
      return {};
    }
  }
}
