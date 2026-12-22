// frontend/src/components/laboratorio/Graficos.tsx
// Gráficos do laboratório em SVG puro: uma série cada, na cor do produto (--marca-*), com tooltip.
import React, { useState } from 'react';

const COR = 'rgb(var(--marca-600))';
const COR_SUAVE = 'rgb(var(--marca-200))';
const TINTA = '#64748b'; // slate-500, texto de eixo
const GRADE = '#e2e8f0'; // slate-200

type Dica = { x: number; y: number; texto: React.ReactNode } | null;

const Tooltip = ({ dica }: { dica: Dica }) =>
  dica ? (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lg"
      style={{ left: dica.x, top: dica.y - 8 }}
    >
      {dica.texto}
    </div>
  ) : null;

const posicao = (evento: React.MouseEvent, alvo: HTMLDivElement | null) => {
  const caixa = alvo?.getBoundingClientRect();
  return caixa ? { x: evento.clientX - caixa.left, y: evento.clientY - caixa.top } : { x: 0, y: 0 };
};

const escala = (dominio: [number, number], faixa: [number, number]) => (valor: number) => {
  const [d0, d1] = dominio;
  const [f0, f1] = faixa;
  return d1 === d0 ? (f0 + f1) / 2 : f0 + ((valor - d0) / (d1 - d0)) * (f1 - f0);
};

// --------------------------------------------------------------------------- histograma

type Barra = { inicio: number; fim: number; quantidade: number };
type Marca = { valor: number; rotulo: string };

export const Histograma = ({
  barras,
  marcador,
  referencia,
  formatar,
  rotuloEixo,
}: {
  barras: Barra[];
  marcador?: Marca;
  referencia?: Marca;
  formatar: (valor: number) => string;
  rotuloEixo: string;
}) => {
  const [dica, setDica] = useState<Dica>(null);
  const caixa = React.useRef<HTMLDivElement>(null);
  const L = 640, A = 220, m = { e: 12, d: 12, t: 28, b: 36 };
  const minimo = Math.min(barras[0].inicio, marcador?.valor ?? Infinity, referencia?.valor ?? Infinity);
  const maximo = Math.max(barras[barras.length - 1].fim, marcador?.valor ?? -Infinity, referencia?.valor ?? -Infinity);
  const x = escala([minimo, maximo], [m.e, L - m.d]);
  const maior = Math.max(...barras.map((b) => b.quantidade), 1);
  const y = escala([0, maior], [A - m.b, m.t]);
  const total = barras.reduce((soma, b) => soma + b.quantidade, 0);

  // Rótulos das linhas: quando as duas ficam perto, cada um vai para o seu lado; nas bordas, para dentro.
  const ancora = (marca: Marca, outra?: Marca): { x: number; anchor: 'start' | 'middle' | 'end' } => {
    const px = x(marca.valor);
    if (outra && Math.abs(px - x(outra.valor)) < 110) {
      return marca.valor >= outra.valor ? { x: px + 5, anchor: 'start' } : { x: px - 5, anchor: 'end' };
    }
    if (px > L - m.d - 60) return { x: px - 5, anchor: 'end' };
    if (px < m.e + 60) return { x: px + 5, anchor: 'start' };
    return { x: px, anchor: 'middle' };
  };
  const linha = (marca: Marca, tracejada: boolean, outra?: Marca) => {
    const rotulo = ancora(marca, outra);
    return (
      <g>
        <line x1={x(marca.valor)} x2={x(marca.valor)} y1={m.t - 8} y2={A - m.b} stroke={tracejada ? TINTA : '#0f172a'} strokeWidth={2} strokeDasharray={tracejada ? '4 4' : undefined} />
        <text x={rotulo.x} y={m.t - 12} textAnchor={rotulo.anchor} fontSize={11} fill={tracejada ? TINTA : '#0f172a'} fontWeight={600}>
          {marca.rotulo}
        </text>
      </g>
    );
  };

  return (
    <div ref={caixa} className="relative">
      <svg viewBox={`0 0 ${L} ${A}`} className="w-full" role="img" aria-label={`Histograma: ${rotuloEixo}`}>
        <line x1={m.e} x2={L - m.d} y1={A - m.b} y2={A - m.b} stroke={GRADE} />
        {barras.map((b, i) => {
          const x0 = x(b.inicio) + 1, x1 = x(b.fim) - 1;
          return (
            <g key={i}>
              <rect x={x0} width={Math.max(1, x1 - x0)} y={y(b.quantidade)} height={A - m.b - y(b.quantidade)} rx={3} fill={COR} opacity={0.85} />
              {/* Alvo do hover maior que a barra: a coluna inteira. */}
              <rect
                x={x0} width={Math.max(1, x1 - x0)} y={m.t} height={A - m.b - m.t} fill="transparent"
                onMouseMove={(e) => setDica({ ...posicao(e, caixa.current), texto: <>{formatar(b.inicio)} a {formatar(b.fim)}: <b>{(b.quantidade / total * 100).toFixed(1)}%</b> das simulações</> })}
                onMouseLeave={() => setDica(null)}
              />
            </g>
          );
        })}
        {referencia && linha(referencia, true, marcador)}
        {marcador && linha(marcador, false, referencia)}
        <text x={m.e} y={A - 12} fontSize={11} fill={TINTA}>{formatar(minimo)}</text>
        <text x={L - m.d} y={A - 12} fontSize={11} fill={TINTA} textAnchor="end">{formatar(maximo)}</text>
        <text x={L / 2} y={A - 12} fontSize={11} fill={TINTA} textAnchor="middle">{rotuloEixo}</text>
      </svg>
      <Tooltip dica={dica} />
    </div>
  );
};

// --------------------------------------------------------------------------- intervalos

type ItemIntervalo = { rotulo: string; centro: number; baixo: number; alto: number; destaque: boolean; detalhe: React.ReactNode };

export const Intervalos = ({ itens, referencia, formatar }: { itens: ItemIntervalo[]; referencia: Marca; formatar: (v: number) => string }) => {
  const [dica, setDica] = useState<Dica>(null);
  const caixa = React.useRef<HTMLDivElement>(null);
  const L = Math.max(640, itens.length * 14), A = 240, m = { e: 44, d: 8, t: 16, b: 28 };
  const minimo = Math.min(referencia.valor, ...itens.map((i) => i.baixo));
  const maximo = Math.max(referencia.valor, ...itens.map((i) => i.alto));
  const folga = (maximo - minimo) * 0.08;
  const y = escala([minimo - folga, maximo + folga], [A - m.b, m.t]);
  const passo = (L - m.e - m.d) / itens.length;
  const rotular = itens.length <= 30 ? 1 : 5;

  return (
    <div ref={caixa} className="relative overflow-x-auto">
      <svg viewBox={`0 0 ${L} ${A}`} className="w-full min-w-[640px]" role="img" aria-label="Intervalos de credibilidade de 95% por dezena">
        {[minimo, referencia.valor, maximo].map((v, i) => (
          <text key={i} x={m.e - 6} y={y(v) + 4} fontSize={10} fill={TINTA} textAnchor="end">{formatar(v)}</text>
        ))}
        <line x1={m.e} x2={L - m.d} y1={y(referencia.valor)} y2={y(referencia.valor)} stroke={TINTA} strokeDasharray="4 4" />
        {itens.map((item, i) => {
          const cx = m.e + passo * (i + 0.5);
          return (
            <g key={item.rotulo}>
              <line x1={cx} x2={cx} y1={y(item.baixo)} y2={y(item.alto)} stroke={item.destaque ? COR : COR_SUAVE} strokeWidth={item.destaque ? 3 : 2} strokeLinecap="round" />
              <circle cx={cx} cy={y(item.centro)} r={4} fill={item.destaque ? COR : '#fff'} stroke={COR} strokeWidth={2} />
              {i % rotular === 0 && <text x={cx} y={A - 10} fontSize={10} fill={TINTA} textAnchor="middle">{item.rotulo}</text>}
              <rect
                x={cx - passo / 2} width={passo} y={m.t} height={A - m.b - m.t} fill="transparent"
                onMouseMove={(e) => setDica({ ...posicao(e, caixa.current), texto: item.detalhe })}
                onMouseLeave={() => setDica(null)}
              />
            </g>
          );
        })}
      </svg>
      <Tooltip dica={dica} />
    </div>
  );
};

// --------------------------------------------------------------------------- histórico do Optuna

type PontoHistorico = { tentativa: number; valor: number; melhor: number };

export const HistoricoOtimizacao = ({ pontos, referencia }: { pontos: PontoHistorico[]; referencia: number }) => {
  const [dica, setDica] = useState<Dica>(null);
  const caixa = React.useRef<HTMLDivElement>(null);
  const L = 640, A = 220, m = { e: 52, d: 12, t: 14, b: 28 };
  const valores = pontos.flatMap((p) => [p.valor, p.melhor]).concat(referencia);
  const minimo = Math.min(...valores), maximo = Math.max(...valores);
  const folga = (maximo - minimo) * 0.1 || 0.01;
  const x = escala([0, Math.max(1, pontos.length - 1)], [m.e, L - m.d]);
  const y = escala([minimo - folga, maximo + folga], [A - m.b, m.t]);
  const caminho = pontos.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.melhor)}`).join(' ');
  const fmt = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(3)}`;

  return (
    <div ref={caixa} className="relative">
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: COR }} /> Cada tentativa (treino)</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-4" style={{ background: COR }} /> Melhor até ali</span>
        <span className="flex items-center gap-1.5"><span className="h-0 w-4 border-t-2 border-dashed border-slate-500" /> Esperado (sem vantagem)</span>
      </div>
      <svg viewBox={`0 0 ${L} ${A}`} className="w-full" role="img" aria-label="Excesso de acertos por tentativa do Optuna">
        {[minimo, maximo].map((v, i) => (
          <text key={i} x={m.e - 6} y={y(v) + 4} fontSize={10} fill={TINTA} textAnchor="end">{fmt(v)}</text>
        ))}
        <line x1={m.e} x2={L - m.d} y1={y(referencia)} y2={y(referencia)} stroke={TINTA} strokeDasharray="4 4" />
        <path d={caminho} fill="none" stroke={COR} strokeWidth={2} />
        {pontos.map((p, i) => (
          <g key={p.tentativa}>
            <circle cx={x(i)} cy={y(p.valor)} r={4} fill="#fff" stroke={COR} strokeWidth={2} />
            <circle
              cx={x(i)} cy={y(p.valor)} r={10} fill="transparent"
              onMouseMove={(e) => setDica({ ...posicao(e, caixa.current), texto: <>Tentativa {p.tentativa + 1}{p.tentativa === 0 ? ' (produção)' : ''}: <b>{fmt(p.valor)}</b> acerto/jogo</> })}
              onMouseLeave={() => setDica(null)}
            />
          </g>
        ))}
        <text x={m.e} y={A - 8} fontSize={10} fill={TINTA}>1ª tentativa</text>
        <text x={L - m.d} y={A - 8} fontSize={10} fill={TINTA} textAnchor="end">{pontos.length}ª</text>
      </svg>
      <Tooltip dica={dica} />
    </div>
  );
};
