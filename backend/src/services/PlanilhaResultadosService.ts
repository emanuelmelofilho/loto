import fs from "fs";
import * as XLSX from "xlsx";
import { ResultadoConcurso } from "../types/ResultadoConcurso";

export class PlanilhaResultadosService {
  constructor(private readonly dezenasPorConcurso: number) {}

  importar(filePath: string): ResultadoConcurso[] {
    try {
      const workbook = XLSX.readFile(filePath);
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const dados: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

      return dados
        .slice(1)
        .map((linha) => this.converterLinha(linha))
        .filter((resultado): resultado is ResultadoConcurso => resultado !== null);
    } finally {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
  }

  private converterLinha(linha: unknown[]): ResultadoConcurso | null {
    if (Array.isArray(linha)) {
      const concurso = Number(linha[0]);
      const dezenas = linha
        .slice(2, 2 + this.dezenasPorConcurso)
        .map(Number)
        .filter((numero) => !Number.isNaN(numero))
        .sort((a, b) => a - b);
      return concurso && dezenas.length === this.dezenasPorConcurso ? { concurso, dezenas } : null;
    }

    const registro = linha as Record<string, unknown>;
    const concurso = Number(registro.concurso ?? registro.Concurso ?? registro.CONCURSO);
    const dezenas = Array.from({ length: this.dezenasPorConcurso }, (_, indice) => {
      const numero = indice + 1;
      return Number(
        registro[`bola ${numero}`] ??
          registro[`BOLA ${numero}`] ??
          registro[`Bola ${numero}`] ??
          registro[`Dezena ${numero}`] ??
          registro[`dezena ${numero}`]
      );
    })
      .filter((numero) => !Number.isNaN(numero))
      .sort((a, b) => a - b);

    return concurso && dezenas.length === this.dezenasPorConcurso ? { concurso, dezenas } : null;
  }
}
