import { IdModalidade } from "../modalidades";

export type JogoAcompanhado = {
  id: string;
  modalidade?: IdModalidade;
  usuarioId?: string;
  combinacao: number[];
  concursoBase: number;
  concursoAlvo: number;
  criadoEm: string;
  dataAposta?: string;
  origem?: string;
};

export type DesempenhoJogoAcompanhado = JogoAcompanhado & {
  status: "aguardando" | "avaliado";
  acertos: number | null;
  dezenasAcertadas: number[];
};
