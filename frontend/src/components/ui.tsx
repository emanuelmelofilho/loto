// frontend/src/components/ui.tsx
import React from 'react';

export const pad2 = (n: number) => String(n).padStart(2, '0');

type CabecalhoProps = {
  rotulo: string;
  titulo: string;
  descricao?: React.ReactNode;
  acoes?: React.ReactNode;
};

export const CabecalhoPagina = ({ rotulo, titulo, descricao, acoes }: CabecalhoProps) => (
  <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between animate-surgir">
    <div>
      <p className="rotulo-secao">{rotulo}</p>
      <h1 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">{titulo}</h1>
      {descricao && <p className="mt-1.5 text-sm text-slate-500 max-w-2xl">{descricao}</p>}
    </div>
    {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
  </header>
);

type BolaProps = {
  numero: number;
  variante?: 'padrao' | 'destaque' | 'acerto' | 'neutra';
  tamanho?: 'sm' | 'md';
  titulo?: string;
};

const estilosBola = {
  padrao: 'bg-gradient-to-br from-marca-500 to-marca-700 text-white shadow-sm shadow-marca-700/30',
  destaque: 'bg-gradient-to-br from-marca-700 to-marca-900 text-white shadow-sm shadow-marca-900/30',
  acerto: 'bg-gradient-to-br from-emerald-400 to-green-600 text-white shadow-sm shadow-green-700/30',
  neutra: 'bg-slate-100 text-slate-500 ring-1 ring-inset ring-slate-200',
};

export const Bola = ({ numero, variante = 'padrao', tamanho = 'md', titulo }: BolaProps) => (
  <span
    title={titulo}
    className={`${tamanho === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm'} inline-flex items-center justify-center rounded-full font-bold tabular-nums ${estilosBola[variante]}`}
  >
    {pad2(numero)}
  </span>
);

type IndicadorProps = {
  titulo: string;
  valor: React.ReactNode;
  detalhe?: React.ReactNode;
  icone?: React.ReactNode;
  tom?: 'azul' | 'ambar' | 'verde' | 'violeta' | 'cinza';
};

const tons = {
  azul: 'bg-marca-50 text-marca-700',
  ambar: 'bg-amber-50 text-amber-600',
  verde: 'bg-emerald-50 text-emerald-600',
  violeta: 'bg-violet-50 text-violet-600',
  cinza: 'bg-slate-100 text-slate-600',
};

export const Indicador = ({ titulo, valor, detalhe, icone, tom = 'azul' }: IndicadorProps) => (
  <div className="cartao p-5 animate-surgir">
    <div className="flex items-start justify-between gap-3">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{titulo}</p>
      {icone && <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tons[tom]}`}>{icone}</span>}
    </div>
    <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">{valor}</p>
    {detalhe && <p className="mt-1 text-xs text-slate-500">{detalhe}</p>}
  </div>
);

export const Aviso = ({ tipo, children }: { tipo: 'sucesso' | 'erro' | 'info'; children: React.ReactNode }) => {
  const estilos = {
    sucesso: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    erro: 'bg-red-50 text-red-700 ring-red-200',
    info: 'bg-marca-50 text-marca-800 ring-marca-200',
  };
  return <div className={`rounded-xl px-4 py-3 text-sm ring-1 ring-inset ${estilos[tipo]}`}>{children}</div>;
};

export const Carregando = ({ texto }: { texto: string }) => (
  <div className="flex items-center gap-3 text-sm text-slate-500">
    <span className="h-4 w-4 animate-spin rounded-full border-2 border-marca-600 border-t-transparent" />
    {texto}
  </div>
);

// Jogos antigos sem origem vieram do gerador; "informada-pelo-usuario" é o legado dos jogos manuais.
export const ehJogoManual = (origem?: string) => origem === 'manual' || origem === 'informada-pelo-usuario';

export const SeloOrigem = ({ origem }: { origem?: string }) => {
  if (ehJogoManual(origem)) return <span className="selo bg-marca-50 text-marca-700 ring-1 ring-inset ring-marca-200">Manual</span>;
  if (origem === 'fechamento') return <span className="selo bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200">Fechamento</span>;
  return <span className="selo bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200">Gerador</span>;
};
