import { IdModalidade } from "../modalidades";

export type Pagamento = {
  id: string;
  produtos: IdModalidade[];
  valor: number;
  registradoEm: string;
};

export type AceiteTermo = {
  versao: string;
  aceitoEm: string;
  // sha256 do texto aceito, do e-mail e da data: identifica o que foi aceito, por quem e quando.
  hash: string;
};

export type Usuario = {
  id: string;
  nome: string;
  email: string;
  senhaHash: string;
  criadoEm: string;
  atualizadoEm?: string;
  // Ausente nas contas criadas antes da confirmação por e-mail, que contam como confirmadas.
  emailConfirmado?: boolean;
  // Só o hash do token vai para o disco; o token em si existe apenas no link enviado.
  confirmacaoHash?: string;
  confirmacaoExpiraEm?: string;
  produtosSolicitados?: IdModalidade[];
  // Data (ISO) até quando cada produto está liberado.
  acessoAte?: Partial<Record<IdModalidade, string>>;
  pagamentos?: Pagamento[];
  // Ausente nas contas criadas antes do termo de ciência.
  aceiteTermo?: AceiteTermo;
};

export type UsuarioPublico = Pick<Usuario, "id" | "nome" | "email"> & {
  admin: boolean;
  produtosSolicitados: IdModalidade[];
  acessoAte: Partial<Record<IdModalidade, string>>;
};
