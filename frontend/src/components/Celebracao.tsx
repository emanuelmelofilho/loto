// frontend/src/components/Celebracao.tsx
import React, { useEffect, useMemo } from 'react';
import { Bola } from './ui';
import { useModalidade } from '../modalidades';

export const DURACAO_CELEBRACAO = 6000;
export const EVENTO_CELEBRAR = 'celebrar-vitoria';

const cores = ['#2563eb', '#60a5fa', '#facc15', '#f59e0b', '#22c55e', '#a855f7', '#ef4444', '#ffffff'];

type Props = {
  concurso?: number;
  combinacao?: number[];
  aoFechar: () => void;
};

const Celebracao = ({ concurso, combinacao = [], aoFechar }: Props) => {
  const modalidade = useModalidade();
  useEffect(() => {
    const temporizador = window.setTimeout(aoFechar, DURACAO_CELEBRACAO);
    const aoTeclar = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    window.addEventListener('keydown', aoTeclar);
    return () => {
      window.clearTimeout(temporizador);
      window.removeEventListener('keydown', aoTeclar);
    };
  }, [aoFechar]);

  // Confetes e fogos com posições aleatórias, gerados uma vez por exibição.
  const confetes = useMemo(
    () =>
      Array.from({ length: 140 }, (_, i) => ({
        id: i,
        esquerda: Math.random() * 100,
        atraso: Math.random() * 2.5,
        duracao: 2.8 + Math.random() * 2.4,
        tamanho: 6 + Math.random() * 8,
        cor: cores[i % cores.length],
        redondo: Math.random() > 0.6,
        deriva: (Math.random() - 0.5) * 160,
      })),
    []
  );
  const fogos = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => ({
        id: i,
        esquerda: 10 + Math.random() * 80,
        topo: 10 + Math.random() * 40,
        atraso: i * 0.7,
        cor: cores[(i * 3) % cores.length],
      })),
    []
  );

  return (
    <div
      className="celebracao fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-slate-950/75 backdrop-blur-sm"
      onClick={aoFechar}
      role="dialog"
      aria-live="assertive"
      aria-label="Você ganhou"
    >
      {fogos.map((fogo) => (
        <span
          key={fogo.id}
          className="celebracao-fogo"
          style={{ left: `${fogo.esquerda}%`, top: `${fogo.topo}%`, animationDelay: `${fogo.atraso}s`, color: fogo.cor } as React.CSSProperties}
        >
          {Array.from({ length: 12 }, (_, raio) => (
            <i key={raio} style={{ '--angulo': `${raio * 30}deg` } as React.CSSProperties} />
          ))}
        </span>
      ))}

      {confetes.map((c) => (
        <span
          key={c.id}
          className="celebracao-confete"
          style={{
            left: `${c.esquerda}%`,
            width: c.tamanho,
            height: c.redondo ? c.tamanho : c.tamanho * 0.45,
            background: c.cor,
            borderRadius: c.redondo ? '9999px' : '2px',
            animationDelay: `${c.atraso}s`,
            animationDuration: `${c.duracao}s`,
            '--deriva': `${c.deriva}px`,
          } as React.CSSProperties}
        />
      ))}

      <div className="celebracao-cartao relative mx-4 max-w-lg rounded-3xl bg-gradient-to-br from-marca-600 via-marca-700 to-marca-900 p-8 text-center text-white shadow-2xl ring-1 ring-white/20 sm:p-10">
        <div className="celebracao-trofeu mx-auto mb-4 text-7xl">🏆</div>
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-yellow-300">{modalidade.premioMaximo}</p>
        <h2 className="celebracao-titulo mt-2 text-5xl font-extrabold tracking-tight sm:text-6xl">VOCÊ GANHOU!</h2>
        <p className="mt-3 text-marca-100">
          {concurso ? <>Seu jogo acertou todas as dezenas do concurso <b className="text-white">{concurso}</b> da {modalidade.nome}.</> : 'Seu jogo acertou todas as dezenas!'}
        </p>
        {combinacao.length > 0 && (
          <div className="mt-6 flex flex-wrap justify-center gap-1.5">
            {[...combinacao].sort((a, b) => a - b).map((n, i) => (
              <span key={n} className="celebracao-bola" style={{ animationDelay: `${0.4 + i * 0.06}s` }}>
                <Bola numero={n} variante="acerto" tamanho="sm" />
              </span>
            ))}
          </div>
        )}
        <p className="mt-6 text-xs text-marca-200/80">Toque em qualquer lugar para fechar</p>
        <div className="celebracao-progresso absolute inset-x-8 bottom-3 h-1 origin-left rounded-full bg-yellow-300/80" />
      </div>
    </div>
  );
};

export default Celebracao;
