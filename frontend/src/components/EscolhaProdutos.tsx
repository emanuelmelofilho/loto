// frontend/src/components/EscolhaProdutos.tsx
import React from 'react';
import { FaCheck } from 'react-icons/fa';
import { Planos, formatarReais, valorMensal } from '../assinatura';
import { IdModalidade, LISTA_MODALIDADES } from '../modalidades';

type Props = {
  planos: Planos | null;
  selecionados: IdModalidade[];
  aoMudar: (produtos: IdModalidade[]) => void;
};

const EscolhaProdutos = ({ planos, selecionados, aoMudar }: Props) => {
  const alternar = (id: IdModalidade) =>
    aoMudar(selecionados.includes(id) ? selecionados.filter((p) => p !== id) : [...selecionados, id]);
  const todos = LISTA_MODALIDADES.map((m) => m.id);
  const todosMarcados = selecionados.length === todos.length;
  const valor = planos ? valorMensal(planos, selecionados) : null;
  const economia = planos ? planos.precoPorProduto * todos.length - planos.precoCombo : 0;
  // Quando o combo desconta exatamente um produto, a oferta é apresentada como "o terceiro sai de graça".
  const terceiroGratis = planos !== null && economia === planos.precoPorProduto;
  const faltaUm = selecionados.length === todos.length - 1;
  const convite = terceiroGratis
    ? faltaUm
      ? 'Adicione o terceiro produto de graça'
      : 'Promoção: leve 3, pague 2'
    : `Leve os três por ${planos ? formatarReais(planos.precoCombo) : ''}`;

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-slate-700">Quais produtos você quer acessar?</legend>
      <div className="space-y-2">
        {LISTA_MODALIDADES.map((modalidade) => {
          const marcado = selecionados.includes(modalidade.id);
          return (
            <button
              key={modalidade.id}
              type="button"
              data-modalidade={modalidade.id}
              onClick={() => alternar(modalidade.id)}
              aria-pressed={marcado}
              className={`flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                marcado ? 'border-marca-500 bg-marca-50 ring-2 ring-marca-500/20' : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[10px] text-white ${
                  marcado ? 'bg-marca-600' : 'bg-white ring-1 ring-inset ring-slate-300'
                }`}
              >
                {marcado && <FaCheck />}
              </span>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-marca-600" />
              <span className="flex-1 text-sm font-semibold text-slate-800">{modalidade.nome}</span>
              {planos && <span className="text-sm tabular-nums text-slate-500">{formatarReais(planos.precoPorProduto)}/mês</span>}
            </button>
          );
        })}
      </div>
      {planos && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm">
          {todosMarcados || economia <= 0 ? (
            <span className="text-slate-500">
              {todosMarcados && economia > 0
                ? terceiroGratis
                  ? 'Promoção: o terceiro sai de graça'
                  : 'Combo com os três produtos'
                : 'Total mensal'}
            </span>
          ) : (
            <button type="button" onClick={() => aoMudar(todos)} className="font-medium text-marca-600 hover:text-marca-700">
              {convite}
            </button>
          )}
          <span className="tabular-nums">
            {todosMarcados && economia > 0 && (
              <span className="mr-1.5 text-slate-400 line-through">{formatarReais(planos.precoPorProduto * todos.length)}</span>
            )}
            <span className="font-bold text-slate-900">{formatarReais(valor ?? 0)}/mês</span>
          </span>
        </div>
      )}
    </fieldset>
  );
};

export default EscolhaProdutos;
