export type JogoAcompanhado = {
  id: string;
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
