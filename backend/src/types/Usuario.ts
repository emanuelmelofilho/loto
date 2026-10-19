export type Usuario = {
  id: string;
  nome: string;
  email: string;
  senhaHash: string;
  criadoEm: string;
  atualizadoEm?: string;
};

export type UsuarioPublico = Pick<Usuario, "id" | "nome" | "email">;
