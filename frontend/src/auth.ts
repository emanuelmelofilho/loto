// frontend/src/auth.ts
import axios from 'axios';
import { IdModalidade, modalidadeDaUrl } from './modalidades';

export type Usuario = {
  id: string;
  nome: string;
  email: string;
  admin: boolean;
  produtosSolicitados: IdModalidade[];
  acessoAte: Partial<Record<IdModalidade, string>>;
};

const CHAVE_TOKEN = 'token';
const CHAVE_USUARIO = 'usuario';
export const EVENTO_USUARIO_ATUALIZADO = 'usuario-atualizado';

export const obterToken = () => localStorage.getItem(CHAVE_TOKEN);

export const obterUsuario = (): Usuario | null => {
  try {
    const usuario = JSON.parse(localStorage.getItem(CHAVE_USUARIO) || 'null');
    // Sessões salvas antes das assinaturas não têm esses campos até o /api/usuarios/me responder.
    return usuario && { produtosSolicitados: [], acessoAte: {}, ...usuario };
  } catch {
    return null;
  }
};

export const salvarUsuario = (usuario: Usuario) => {
  localStorage.setItem(CHAVE_USUARIO, JSON.stringify(usuario));
  window.dispatchEvent(new Event(EVENTO_USUARIO_ATUALIZADO));
};

export const iniciarSessao = (token: string, usuario: Usuario) => {
  localStorage.setItem(CHAVE_TOKEN, token);
  salvarUsuario(usuario);
};

export const encerrarSessao = () => {
  localStorage.removeItem(CHAVE_TOKEN);
  localStorage.removeItem(CHAVE_USUARIO);
};

export const mensagemErro = (erro: any, padrao: string) => erro?.response?.data?.error || padrao;

export const configurarAxios = () => {
  axios.interceptors.request.use((config) => {
    const token = obterToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    const modalidade = modalidadeDaUrl();
    if (modalidade) config.headers['X-Modalidade'] = modalidade;
    return config;
  });

  axios.interceptors.response.use(undefined, (erro) => {
    const ehRotaDeLogin = String(erro?.config?.url || '').startsWith('/api/auth/');
    if (erro?.response?.status === 401 && !ehRotaDeLogin && obterToken()) {
      encerrarSessao();
      window.location.assign('/login');
    }
    // O acesso ao produto venceu ou foi revogado: volta para a escolha de produtos.
    if (erro?.response?.data?.codigo === 'SEM_ACESSO' && modalidadeDaUrl()) {
      window.location.assign('/');
    }
    return Promise.reject(erro);
  });
};
