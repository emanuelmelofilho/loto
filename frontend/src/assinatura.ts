// frontend/src/assinatura.ts
import { useEffect, useState } from 'react';
import axios from 'axios';
import { EVENTO_USUARIO_ATUALIZADO, Usuario, obterUsuario, salvarUsuario } from './auth';
import { IdModalidade, LISTA_MODALIDADES } from './modalidades';

export type Planos = {
  precoPorProduto: number;
  precoCombo: number;
  diasDeAcesso: number;
  minutosParaConfirmar: number;
  chavePix: string | null;
  termoCiencia: { versao: string; texto: string[]; declaracao: string };
};

// Mesma regra do backend (acesso.ts): os três juntos saem pelo combo, se ele for menor.
export const valorMensal = (planos: Planos, produtos: IdModalidade[]) => {
  const avulso = produtos.length * planos.precoPorProduto;
  return produtos.length === LISTA_MODALIDADES.length ? Math.min(avulso, planos.precoCombo) : avulso;
};

export const formatarReais = (valor: number) =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const formatarDataHora = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

export const acessoAtivoAte = (usuario: Usuario | null, produto: IdModalidade) => {
  const ate = usuario?.acessoAte?.[produto];
  return ate && new Date(ate) > new Date() ? ate : null;
};

export const temAcesso = (usuario: Usuario | null, produto: IdModalidade) =>
  Boolean(usuario?.admin || acessoAtivoAte(usuario, produto));

export const usePlanos = () => {
  const [planos, setPlanos] = useState<Planos | null>(null);
  useEffect(() => {
    axios.get('/api/planos').then(({ data }) => setPlanos(data)).catch(() => undefined);
  }, []);
  return planos;
};

// Usuário do localStorage na hora, e a versão do servidor logo em seguida (acesso pode ter mudado).
export const useUsuarioAtualizado = () => {
  const [usuario, setUsuario] = useState(obterUsuario);
  useEffect(() => {
    const atualizar = () => setUsuario(obterUsuario());
    window.addEventListener(EVENTO_USUARIO_ATUALIZADO, atualizar);
    axios.get('/api/usuarios/me').then(({ data }) => salvarUsuario(data.usuario)).catch(() => undefined);
    return () => window.removeEventListener(EVENTO_USUARIO_ATUALIZADO, atualizar);
  }, []);
  return usuario;
};
