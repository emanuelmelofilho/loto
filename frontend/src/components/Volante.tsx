// frontend/src/components/Volante.tsx
import React from 'react';
import { pad2 } from './ui';
import { universo, useModalidade } from '../modalidades';

type Props = {
  marcadas: number[];
  limite: number;
  aoAlternar: (numero: number) => void;
  cor?: 'marca' | 'ambar';
};

const estilosMarcada = {
  marca: 'bg-gradient-to-br from-marca-500 to-marca-700',
  ambar: 'bg-gradient-to-br from-amber-400 to-amber-600',
};

const estilosLivre = {
  marca: 'hover:bg-marca-50 hover:text-marca-700 hover:ring-marca-300',
  ambar: 'hover:bg-amber-50 hover:text-amber-700 hover:ring-amber-300',
};

// O volante da Lotofácil tem 5 colunas e cabe com dezenas grandes; Mega-Sena e Quina têm 10.
const Volante = ({ marcadas, limite, aoAlternar, cor = 'marca' }: Props) => {
  const modalidade = useModalidade();
  const largo = modalidade.colunasVolante > 5;

  return (
    <div
      className={`mx-auto grid ${largo ? 'max-w-2xl gap-1.5 sm:gap-2' : 'max-w-md gap-2.5 sm:gap-3'}`}
      style={{ gridTemplateColumns: `repeat(${modalidade.colunasVolante}, minmax(0, 1fr))` }}
    >
      {universo(modalidade).map((numero) => {
        const marcada = marcadas.includes(numero);
        const bloqueada = !marcada && marcadas.length >= limite;
        return (
          <button
            key={numero}
            type="button"
            onClick={() => aoAlternar(numero)}
            disabled={bloqueada}
            aria-pressed={marcada}
            className={`aspect-square font-bold tabular-nums transition duration-150 focus:outline-none focus-visible:ring-4 focus-visible:ring-marca-500/30 ${
              largo ? 'rounded-lg text-xs sm:rounded-xl sm:text-sm' : 'rounded-2xl text-lg'
            } ${
              marcada
                ? `scale-[1.03] text-white shadow-elevado ${estilosMarcada[cor]}`
                : `bg-slate-50 text-slate-600 ring-1 ring-inset ring-slate-200 ${bloqueada ? '' : estilosLivre[cor]}`
            } ${bloqueada ? 'cursor-not-allowed opacity-40' : ''}`}
          >
            {pad2(numero)}
          </button>
        );
      })}
    </div>
  );
};

export default Volante;
