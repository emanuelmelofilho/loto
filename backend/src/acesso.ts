import { IdModalidade, MODALIDADES } from "./modalidades";
import { Usuario } from "./types/Usuario";

export const EMAIL_ADMIN = (process.env.ADMIN_EMAIL || "emanuelmelofilho@gmail.com").toLowerCase();
export const PRECO_POR_PRODUTO = Number(process.env.PRECO_POR_PRODUTO) || 5;
export const PRECO_COMBO = Number(process.env.PRECO_COMBO) || 12;
export const DIAS_DE_ACESSO = 30;
export const MINUTOS_PARA_CONFIRMAR = 5;

const TODOS = Object.keys(MODALIDADES) as IdModalidade[];

export const ehAdmin = (usuario: Usuario) => usuario.email === EMAIL_ADMIN;

export const emailConfirmado = (usuario: Usuario) => usuario.emailConfirmado !== false;

export const produtosValidos = (produtos: unknown): produtos is IdModalidade[] =>
  Array.isArray(produtos) &&
  produtos.length > 0 &&
  new Set(produtos).size === produtos.length &&
  produtos.every((produto) => TODOS.includes(produto));

// Os três produtos juntos saem pelo preço do combo, se ele for menor que a soma.
export const valorMensal = (produtos: IdModalidade[]) => {
  const avulso = produtos.length * PRECO_POR_PRODUTO;
  return produtos.length === TODOS.length ? Math.min(avulso, PRECO_COMBO) : avulso;
};

export const temAcesso = (usuario: Usuario, produto: IdModalidade, agora = new Date()) =>
  ehAdmin(usuario) || new Date(usuario.acessoAte?.[produto] ?? 0) > agora;

// Pagar antes de vencer soma os dias ao que ainda resta; depois de vencido, conta a partir de agora.
export const estenderAcesso = (usuario: Usuario, produtos: IdModalidade[], agora = new Date()) => {
  const acessoAte = { ...usuario.acessoAte };
  produtos.forEach((produto) => {
    const atual = new Date(acessoAte[produto] ?? 0);
    const inicio = atual > agora ? atual : agora;
    acessoAte[produto] = new Date(inicio.getTime() + DIAS_DE_ACESSO * 24 * 60 * 60 * 1000).toISOString();
  });
  return acessoAte;
};

export const planos = () => ({
  precoPorProduto: PRECO_POR_PRODUTO,
  precoCombo: PRECO_COMBO,
  diasDeAcesso: DIAS_DE_ACESSO,
  minutosParaConfirmar: MINUTOS_PARA_CONFIRMAR,
  chavePix: process.env.PIX_CHAVE || null,
  produtos: TODOS.map((id) => ({ id, nome: MODALIDADES[id].nome })),
});
