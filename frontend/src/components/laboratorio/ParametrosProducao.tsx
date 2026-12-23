// Ponte entre o laboratório (Python) e o gerador dos usuários (Node): mostra os parâmetros em uso
// e leva para produção os escolhidos numa otimização.
import React, { useState } from 'react';
import axios from 'axios';
import { FaCheck, FaUndo } from 'react-icons/fa';
import { Aviso } from '../ui';
import { mensagemErro } from '../../auth';
import { pValor, porcentagem, sinal } from './formatos';

export type Parametros = { pesoFrequencia: number; pesoTendencia: number; pesoAtraso: number; janelaPerfis: number; janelaBase: number };
export type Registro = Parametros & {
  aplicadoEm: string;
  origem: 'padrao' | 'otimizacao';
  evidencia?: { tarefaId: string; excessoTeste: number; excessoTesteAnterior: number; pValorHolm: number | null; significativo: boolean };
};
export type EstadoProduto = { emUso: Parametros; atual: Registro | null; historico: Registro[] };

const pesos = (p: Parametros) =>
  `${porcentagem(p.pesoFrequencia, 0)} / ${porcentagem(p.pesoTendencia, 0)} / ${porcentagem(p.pesoAtraso, 0)}`;

const iguais = (a: Parametros, b: Parametros) =>
  a.janelaPerfis === b.janelaPerfis &&
  a.janelaBase === b.janelaBase &&
  (['pesoFrequencia', 'pesoTendencia', 'pesoAtraso'] as const).every((k) => Math.abs(a[k] - b[k]) < 1e-3);

const data = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export const GeradorEmProducao = ({
  modalidade,
  estado,
  padrao,
  aoMudar,
}: {
  modalidade: string;
  estado: EstadoProduto | undefined;
  padrao: Parametros | undefined;
  aoMudar: () => void;
}) => {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  if (!estado || !padrao) return null;
  const ehPadrao = iguais(estado.emUso, padrao);

  const restaurar = async () => {
    if (!window.confirm('Voltar o gerador deste produto para os pesos padrão (45% / 35% / 20%, janelas 30 e 10)?')) return;
    setErro(null);
    setEnviando(true);
    try {
      await axios.post(`/api/admin/laboratorio/parametros/${modalidade}/restaurar`);
      aoMudar();
    } catch (e) {
      setErro(mensagemErro(e, 'Não foi possível restaurar o padrão.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className="cartao p-5">
      <h2 className="text-sm font-semibold text-slate-900">Gerador dos usuários (Node)</h2>
      <p className="mb-3 mt-1 text-xs text-slate-500">O que o site usa agora neste produto. O backtest e a otimização partem destes valores.</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-slate-500">Pesos</dt>
        <dd className="text-right font-medium tabular-nums text-slate-800">{pesos(estado.emUso)}</dd>
        <dt className="text-slate-500">Janela dos perfis</dt>
        <dd className="text-right font-medium tabular-nums text-slate-800">{estado.emUso.janelaPerfis} concursos</dd>
        <dt className="text-slate-500">Janela base</dt>
        <dd className="text-right font-medium tabular-nums text-slate-800">{estado.emUso.janelaBase} concursos</dd>
      </dl>
      <p className="mt-3 text-[11px] text-slate-500">
        Pesos: frequência / tendência / atraso.{' '}
        {estado.atual
          ? `${estado.atual.origem === 'otimizacao' ? 'Aplicados de uma otimização' : 'Padrão restaurado'} em ${data(estado.atual.aplicadoEm)}.`
          : 'Padrão do código.'}
      </p>
      {estado.atual?.evidencia && !estado.atual.evidencia.significativo && (
        <p className="mt-1 text-[11px] text-amber-700">Aplicados sem superar a configuração anterior no teste.</p>
      )}
      {!ehPadrao && (
        <button type="button" className="botao-secundario mt-3 w-full text-xs" onClick={restaurar} disabled={enviando}>
          <FaUndo /> Restaurar padrão
        </button>
      )}
      {erro && <div className="mt-3"><Aviso tipo="erro">{erro}</Aviso></div>}
    </section>
  );
};

export const AplicarOtimizacao = ({
  tarefaId,
  modalidade,
  r,
  emUso,
  aoAplicar,
}: {
  tarefaId: string;
  modalidade: string;
  r: any;
  emUso: Parametros | undefined;
  aoAplicar: () => void;
}) => {
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const recomendada = Boolean(r.recomendacao?.aplicar);
  const e = r.escolhido;
  // A otimização comparou com a configuração que estava em uso quando rodou.
  const desatualizada = emUso && !iguais(r.producao, emUso);
  const jaEmUso = emUso && iguais(e, emUso);

  const aplicar = async () => {
    const aviso = recomendada
      ? 'Levar estes pesos para o gerador dos usuários?'
      : 'Esta otimização NÃO superou a produção no teste com significância estatística. Aplicar mesmo assim?';
    if (!window.confirm(aviso)) return;
    setErro(null);
    setEnviando(true);
    try {
      await axios.post(`/api/admin/laboratorio/parametros/${modalidade}/aplicar`, { tarefaId, confirmarSemEvidencia: !recomendada });
      setFeito(true);
      aoAplicar();
    } catch (err) {
      setErro(mensagemErro(err, 'Não foi possível aplicar.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className="cartao p-5">
      <h3 className="text-sm font-semibold text-slate-900">Levar para o gerador dos usuários</h3>
      <p className="mt-1 text-xs text-slate-600">
        Otimizado: <span className="font-medium tabular-nums">{pesos(e)}</span>, janelas {e.janelaPerfis} e {e.janelaBase}. No teste:{' '}
        {sinal(e.excessoTeste)} acerto/jogo contra {sinal(r.producao.excessoTeste)} da produção · p (Holm) {pValor(r.recomendacao?.pHolmContraProducao)}.
      </p>
      <div className="mt-3">
        <Aviso tipo={recomendada ? 'sucesso' : 'info'}>{r.recomendacao?.motivo ?? 'Resultado sem recomendação (rode a otimização de novo).'}</Aviso>
      </div>
      {feito || jaEmUso ? (
        <p className="mt-3 flex items-center gap-2 text-sm font-medium text-emerald-700"><FaCheck /> Em uso no gerador dos usuários.</p>
      ) : desatualizada ? (
        <p className="mt-3 text-xs text-amber-700">Os parâmetros em uso mudaram depois desta otimização. Rode de novo para comparar com eles.</p>
      ) : (
        <button type="button" className={`${recomendada ? 'botao-primario' : 'botao-secundario'} mt-3`} onClick={aplicar} disabled={enviando || !r.recomendacao}>
          <FaCheck /> {enviando ? 'Aplicando...' : recomendada ? 'Aplicar no gerador' : 'Aplicar mesmo assim'}
        </button>
      )}
      {erro && <div className="mt-3"><Aviso tipo="erro">{erro}</Aviso></div>}
    </section>
  );
};
