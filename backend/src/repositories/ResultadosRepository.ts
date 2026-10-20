import fs from "fs";
import { ResultadoConcurso } from "../types/ResultadoConcurso";

export class ResultadosRepository {
  constructor(
    private readonly dbPath: string,
    private readonly dezenasPorConcurso: number
  ) {}

  listar(): ResultadoConcurso[] {
    if (!fs.existsSync(this.dbPath)) return [];

    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(this.dbPath, "utf-8"));

      if (this.isResultadoArray(parsed)) {
        return parsed
          .map((resultado) => ({
            concurso: Number(resultado.concurso),
            dezenas: this.normalizarDezenas(resultado.dezenas),
          }))
          .filter((resultado) => resultado.concurso > 0 && resultado.dezenas.length === this.dezenasPorConcurso);
      }

      if (this.isNumeroArray(parsed)) {
        return parsed
          .map((dezenas, index) => ({
            concurso: index + 1,
            dezenas: this.normalizarDezenas(dezenas),
          }))
          .filter((resultado) => resultado.dezenas.length === this.dezenasPorConcurso);
      }

      return [];
    } catch (error) {
      console.error(`Erro ao ler ${this.dbPath}:`, error);
      return [];
    }
  }

  salvar(resultados: ResultadoConcurso[]): void {
    fs.writeFileSync(this.dbPath, JSON.stringify(resultados, null, 2));
  }

  substituir(resultados: ResultadoConcurso[]): void {
    this.salvar(resultados);
  }

  private normalizarDezenas(dezenas: unknown): number[] {
    if (!Array.isArray(dezenas)) return [];

    return dezenas
      .map(Number)
      .filter((numero) => !Number.isNaN(numero))
      .sort((a, b) => a - b);
  }

  private isResultadoArray(value: unknown): value is Array<{ concurso: unknown; dezenas: unknown }> {
    return (
      Array.isArray(value) &&
      value.length > 0 &&
      typeof value[0] === "object" &&
      value[0] !== null &&
      "dezenas" in value[0]
    );
  }

  private isNumeroArray(value: unknown): value is number[][] {
    return Array.isArray(value) && (value.length === 0 || Array.isArray(value[0]));
  }
}
