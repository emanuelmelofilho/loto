// frontend/src/components/TelaAutenticacao.tsx
import React from 'react';

const bolasDecorativas = [3, 5, 8, 11, 13, 14, 17, 20, 22, 25];

type Props = { titulo: string; subtitulo: string; children: React.ReactNode };

const TelaAutenticacao = ({ titulo, subtitulo, children }: Props) => (
  <div className="grid min-h-screen bg-slate-50 lg:grid-cols-2">
    <aside className="relative hidden overflow-hidden bg-gradient-to-br from-marca-600 via-marca-700 to-marca-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
      <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-marca-300/20 blur-3xl" />
      <div className="relative flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-lg font-extrabold ring-1 ring-white/25 backdrop-blur">15</span>
        <span className="text-xl font-extrabold tracking-tight">SimuLab</span>
      </div>
      <div className="relative">
        <h2 className="max-w-md text-4xl font-bold leading-tight tracking-tight">
          Análise, geração e acompanhamento dos seus jogos da Lotofácil, Mega-Sena e Quina.
        </h2>
        <p className="mt-4 max-w-md text-marca-100">
          Monte jogos manualmente ou use o gerador. Os resultados são conferidos assim que o concurso sai.
        </p>
        <div className="mt-10 flex max-w-md flex-wrap gap-3">
          {bolasDecorativas.map((n, i) => (
            <span
              key={n}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 font-bold ring-1 ring-white/25 backdrop-blur animate-surgir"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              {String(n).padStart(2, '0')}
            </span>
          ))}
        </div>
      </div>
      <p className="relative text-sm text-marca-200">© {new Date().getFullYear()} · SimuLab</p>
    </aside>

    <main className="flex items-center justify-center p-6">
      <div className="w-full max-w-sm animate-surgir">
        <div className="mb-8 flex items-center gap-2.5 lg:hidden">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-marca-500 to-marca-700 font-extrabold text-white shadow-elevado">15</span>
          <span className="text-lg font-extrabold tracking-tight text-slate-900">SimuLab</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{titulo}</h1>
        <p className="mb-8 mt-1 text-sm text-slate-500">{subtitulo}</p>
        {children}
      </div>
    </main>
  </div>
);

export default TelaAutenticacao;
