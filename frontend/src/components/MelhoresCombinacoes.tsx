// src/components/MelhoresCombinacoes.tsx
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { FaBullseye, FaChartLine, FaClipboardCheck, FaSyncAlt, FaTrophy, FaFlagCheckered } from "react-icons/fa";
import { CabecalhoPagina, Carregando, Indicador } from "./ui";

type Analise = {
  concurso: number;
  combinacao: number[];
  soma: number;
  pares: number;
  impares: number;
  primos: number;
  repetidosComUltimoConcurso: number;
  scoreHeuristico: number;
};

type JogoGerado = {
  combinacao: number[];
  score?: number;
  acertos?: number;
};

type JogoAcompanhado = {
  id: string;
  combinacao: number[];
  concursoBase: number;
  concursoAlvo: number;
  status: "aguardando" | "avaliado";
  acertos: number | null;
  dataAposta?: string;
};

const CartaoGrafico = ({ titulo, descricao, children, className = "" }: { titulo: string; descricao: string; children: React.ReactNode; className?: string }) => (
  <div className={`cartao p-5 animate-surgir ${className}`}>
    <h3 className="font-semibold text-slate-900">{titulo}</h3>
    <p className="mb-4 text-xs text-slate-500">{descricao}</p>
    {children}
  </div>
);

export const MelhoresCombinacoes: React.FC = () => {
  const chaveBloqueioLeitura = "loto:analise-geral:bloqueado-ate";
  const duracaoBloqueio = 5 * 60 * 1000;
  const [melhores, setMelhores] = useState<Analise[]>([]);
  const [loading, setLoading] = useState(true);
  const [jogosGerados, setJogosGerados] = useState<JogoGerado[]>([]);
  const [ultimoConcurso, setUltimoConcurso] = useState<Analise | null>(null);
  const [atualizandoDashboard, setAtualizandoDashboard] = useState(false);
  const [bloqueadoAte, setBloqueadoAte] = useState(() =>
    Number(localStorage.getItem(chaveBloqueioLeitura)) || 0
  );
  const [segundosRestantes, setSegundosRestantes] = useState(() =>
    Math.max(0, Math.ceil((Number(localStorage.getItem(chaveBloqueioLeitura)) - Date.now()) / 1000))
  );
  const [jogosAcompanhados, setJogosAcompanhados] = useState<JogoAcompanhado[]>([]);

  const dezenas = useMemo(() => Array.from({ length: 25 }, (_, i) => i + 1), []);
  const fibSet = useMemo(() => new Set([1, 2, 3, 5, 8, 13, 21]), []);
  const magicSet = useMemo(() => new Set([5, 6, 7, 12, 13, 14, 19, 20, 21]), []);

  useEffect(() => {
    Promise.all([
      axios.get("/melhores-combinacoes"),
      axios.get("/simulador"),
      axios.get("/debug"),
      axios.get("/api/jogos-acompanhados"),
    ])
      .then(([historico, simulador, debug, acompanhados]) => {
        const all: Analise[] = historico.data.melhores || [];

        // ✅ últimos 15 concursos em ordem desc
        const top15 = [...all]
          .filter((x) => x && Array.isArray(x.combinacao))
          .sort((a, b) => (Number(b.concurso) || 0) - (Number(a.concurso) || 0))
          .slice(0, 15);

        setMelhores(top15);
        const resultado = debug.data.ultimoConcurso;
        const dezenasResultado = new Set<number>(resultado?.dezenas || []);
        const jogos = (simulador.data.melhores || []).map((jogo: JogoGerado) => ({
          ...jogo,
          acertos: (jogo.combinacao || []).filter((numero) => dezenasResultado.has(numero)).length,
        }));
        setJogosGerados(jogos);
        setJogosAcompanhados(acompanhados.data.jogos || []);
        setUltimoConcurso(resultado ? { ...resultado, concurso: resultado.concurso } : null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    const atualizarContagem = () => {
      const restantes = Math.max(0, Math.ceil((bloqueadoAte - Date.now()) / 1000));
      setSegundosRestantes(restantes);
      if (restantes === 0 && bloqueadoAte > 0) {
        localStorage.removeItem(chaveBloqueioLeitura);
        setBloqueadoAte(0);
      }
    };
    atualizarContagem();
    const temporizador = window.setInterval(atualizarContagem, 1000);
    return () => window.clearInterval(temporizador);
  }, [bloqueadoAte]);

  const atualizarDashboard = async () => {
    if (atualizandoDashboard || segundosRestantes > 0) return;
    const proximaLiberacao = Date.now() + duracaoBloqueio;
    localStorage.setItem(chaveBloqueioLeitura, String(proximaLiberacao));
    setBloqueadoAte(proximaLiberacao);
    setSegundosRestantes(Math.ceil(duracaoBloqueio / 1000));
    setAtualizandoDashboard(true);
    try {
      await axios.post("/sincronizar-resultados").catch(() => undefined);
      const [historico, simulador, debug, acompanhados] = await Promise.all([
        axios.get("/melhores-combinacoes"),
        axios.get("/simulador"),
        axios.get("/debug"),
        axios.get("/api/jogos-acompanhados"),
      ]);
      const todos: Analise[] = historico.data.melhores || [];
      const top15 = [...todos]
        .filter((item) => item && Array.isArray(item.combinacao))
        .sort((a, b) => (Number(b.concurso) || 0) - (Number(a.concurso) || 0))
        .slice(0, 15);
      setMelhores(top15);
      const dezenasResultado = new Set<number>(debug.data.ultimoConcurso?.dezenas || []);
      setUltimoConcurso(debug.data.ultimoConcurso || null);
      setJogosGerados(
        (simulador.data.melhores || []).map((jogo: JogoGerado) => ({
          ...jogo,
          acertos: (jogo.combinacao || []).filter((numero) => dezenasResultado.has(numero)).length,
        }))
      );
      setJogosAcompanhados(acompanhados.data.jogos || []);
    } finally {
      setAtualizandoDashboard(false);
    }
  };

  const resumoDashboard = useMemo(() => {
    const melhor = jogosGerados.reduce((maior, jogo) => Math.max(maior, jogo.acertos || 0), 0);
    const media = jogosGerados.length
      ? jogosGerados.reduce((total, jogo) => total + (jogo.acertos || 0), 0) / jogosGerados.length
      : 0;
    return {
      melhor,
      media,
      distanciaPremio: Math.max(0, 11 - melhor),
      premiacao: melhor >= 11,
    };
  }, [jogosGerados]);

  const distribuicaoAcertos = useMemo(
    () =>
      Array.from({ length: 6 }, (_, indice) => {
        const acertos = indice + 10;
        return {
          faixa: `${acertos} acertos`,
          jogos: jogosGerados.filter((jogo) => jogo.acertos === acertos).length,
        };
      }),
    [jogosGerados]
  );

  const comparativoJogos = useMemo(
    () =>
      jogosGerados.map((jogo, indice) => ({
        jogo: `Jogo ${indice + 1}`,
        acertos: jogo.acertos || 0,
        score: Number((jogo.score || 0).toFixed(0)),
      })),
    [jogosGerados]
  );

  const desempenhoAcompanhado = useMemo(
    () =>
      Array.from({ length: 11 }, (_, indice) => {
        const acertos = indice + 5;
        return {
          faixa: `${acertos} acertos`,
          jogos: jogosAcompanhados.filter((jogo) => jogo.acertos === acertos).length,
        };
      }),
    [jogosAcompanhados]
  );

  const comparativoAcompanhados = useMemo(
    () =>
      jogosAcompanhados
        .filter((jogo) => jogo.status === "avaliado" && jogo.acertos !== null)
        .map((jogo, indice) => ({
          aposta: `Aposta ${indice + 1}`,
          acertos: jogo.acertos,
          concurso: jogo.concursoAlvo,
          data: jogo.dataAposta || "-",
        })),
    [jogosAcompanhados]
  );

  const jogosAvaliados = jogosAcompanhados.filter((jogo) => jogo.status === "avaliado");
  const melhorAcompanhado = jogosAvaliados.reduce(
    (maior, jogo) => Math.max(maior, jogo.acertos || 0),
    0
  );

  const countMatches = (nums: number[], set: Set<number>) => {
    let c = 0;
    for (const n of nums) if (set.has(n)) c++;
    return c;
  };

  if (loading) return <Carregando texto="Carregando combinações..." />;

  const eixo = { fontSize: 11, fill: "#64748b" };
  const grade = <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />;
  const dica = {
    contentStyle: { borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 8px 24px -8px rgba(15,23,42,.15)", fontSize: 12 },
    cursor: { fill: "rgba(37, 99, 235, 0.06)" },
  };

  return (
    <div className="w-full">
      <CabecalhoPagina
        rotulo="Painel de desempenho"
        titulo="Análise Geral"
        descricao={<>Jogos gerados comparados com o concurso <b className="text-slate-700">{ultimoConcurso?.concurso || "mais recente"}</b>.</>}
        acoes={
          <button
            type="button"
            onClick={atualizarDashboard}
            disabled={atualizandoDashboard || segundosRestantes > 0}
            className="botao-primario"
          >
            <FaSyncAlt className={atualizandoDashboard ? "animate-spin" : ""} />
            {atualizandoDashboard
              ? "Verificando Caixa..."
              : segundosRestantes > 0
                ? `Disponível em ${String(Math.floor(segundosRestantes / 60)).padStart(2, "0")}:${String(segundosRestantes % 60).padStart(2, "0")}`
                : "Gerar nova leitura"}
          </button>
        }
      />

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Indicador titulo="Melhor aproximação" valor={`${resumoDashboard.melhor}/15`} detalhe="melhor jogo gerado" icone={<FaTrophy />} tom="azul" />
        <Indicador titulo="Média dos jogos" valor={resumoDashboard.media.toFixed(1)} detalhe="acertos por jogo" icone={<FaChartLine />} tom="cinza" />
        <Indicador titulo="Distância da premiação" valor={resumoDashboard.distanciaPremio} detalhe="acertos até a faixa de 11" icone={<FaBullseye />} tom="ambar" />
        <Indicador
          titulo="Resultado do painel"
          valor={<span className={`text-2xl ${resumoDashboard.premiacao ? "text-emerald-600" : ""}`}>{resumoDashboard.premiacao ? "Faixa alcançada" : "Abaixo da faixa"}</span>}
          detalhe="referência: 11 acertos"
          icone={<FaFlagCheckered />}
          tom={resumoDashboard.premiacao ? "verde" : "cinza"}
        />
        <Indicador
          titulo="Jogos acompanhados"
          valor={jogosAcompanhados.length}
          detalhe={jogosAvaliados.length ? `melhor: ${melhorAcompanhado}/15` : "aguardando próximo concurso"}
          icone={<FaClipboardCheck />}
          tom="violeta"
        />
      </section>

      <section className="mb-8 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <CartaoGrafico titulo="Distribuição de acertos" descricao="Quantos dos jogos chegaram a cada faixa no último concurso.">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={distribuicaoAcertos}>
              {grade}
              <XAxis dataKey="faixa" tick={eixo} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={eixo} axisLine={false} tickLine={false} width={32} />
              <Tooltip {...dica} />
              <Bar dataKey="jogos" name="Jogos" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </CartaoGrafico>
        <CartaoGrafico titulo="Score x acertos" descricao="O score orienta a seleção; os acertos mostram o resultado observado.">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={comparativoJogos}>
              {grade}
              <XAxis dataKey="jogo" tick={eixo} axisLine={false} tickLine={false} />
              <YAxis yAxisId="acertos" allowDecimals={false} domain={[0, 15]} tick={eixo} axisLine={false} tickLine={false} width={32} />
              <YAxis yAxisId="score" orientation="right" tick={eixo} axisLine={false} tickLine={false} width={40} />
              <Tooltip {...dica} cursor={{ stroke: "#cbd5e1" }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
              <Line yAxisId="acertos" type="monotone" dataKey="acertos" stroke="#16a34a" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 5 }} />
              <Line yAxisId="score" type="monotone" dataKey="score" stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </CartaoGrafico>
        <CartaoGrafico titulo="Desempenho dos jogos acompanhados" descricao="Atualizado quando o concurso-alvo fica disponível na base oficial.">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={desempenhoAcompanhado}>
              {grade}
              <XAxis dataKey="faixa" tick={eixo} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={eixo} axisLine={false} tickLine={false} width={32} />
              <Tooltip {...dica} />
              <Bar dataKey="jogos" name="Jogos acompanhados" fill="#4f46e5" radius={[6, 6, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Acertos por aposta acompanhada"
          descricao="Cada coluna representa uma aposta salva e avaliada no respectivo concurso-alvo."
          className="xl:col-span-2"
        >
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={comparativoAcompanhados}>
              {grade}
              <XAxis dataKey="aposta" tick={eixo} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} domain={[0, 15]} tick={eixo} axisLine={false} tickLine={false} width={32} />
              <Tooltip {...dica} />
              <Bar dataKey="acertos" name="Acertos" fill="#7c3aed" radius={[6, 6, 0, 0]} maxBarSize={40} />
            </BarChart>
          </ResponsiveContainer>
        </CartaoGrafico>
      </section>

      <div className="mb-3 flex items-end justify-between">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">Histórico dos últimos 15 concursos</h3>
          <p className="text-xs text-slate-500">Dezenas sorteadas destacadas por linha do volante.</p>
        </div>
        <span className="selo bg-slate-100 text-slate-600">Matriz analítica</span>
      </div>

      <div className="cartao overflow-hidden">
        <div className="w-full overflow-auto">
          <table className="min-w-[1600px] w-full border-separate border-spacing-0 text-xs">
            <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500">
              {/* ✅ LINHA 1 (agrupadores) */}
              <tr>
                <th
                  rowSpan={2}
                  className="sticky left-0 z-30 w-[90px] border-b border-r border-slate-200 bg-slate-50 px-2 py-3 text-center font-semibold uppercase tracking-wide"
                >
                  Concurso
                </th>

                {[1, 2, 3, 4, 5].map((linha) => (
                  <th key={linha} colSpan={5} className="border-b border-r border-slate-200 px-2 py-2 text-center font-semibold uppercase tracking-wide text-slate-600">
                    Linha {linha}
                  </th>
                ))}

                <th
                  colSpan={7}
                  className="border-b border-slate-200 bg-blue-50/60 px-2 py-2 text-center font-semibold uppercase tracking-wide text-blue-700"
                >
                  Análises gerais
                </th>
              </tr>

              {/* ✅ LINHA 2 (títulos reais) */}
              <tr>
                {dezenas.map((d) => (
                  <th key={d} className={`w-[36px] border-b border-slate-200 px-2 py-2 text-center font-medium tabular-nums ${d % 5 === 0 ? "border-r" : ""}`}>
                    {String(d).padStart(2, "0")}
                  </th>
                ))}

                {["∑", "PAR", "IMP", "PRIMOS", "FIBON", "MAGIC", "REPET"].map((titulo) => (
                  <th key={titulo} className="w-[64px] border-b border-slate-200 bg-blue-50/60 px-2 py-2 text-center font-semibold text-blue-700">
                    {titulo}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {melhores.map((item, idx) => {
                const set = new Set(item.combinacao);
                const fibon = countMatches(item.combinacao, fibSet);
                const magic = countMatches(item.combinacao, magicSet);
                const zebra = idx % 2 === 0 ? "bg-white" : "bg-slate-50/70";

                return (
                  <tr key={item.concurso ?? idx} className={`${zebra} hover:bg-blue-50/40`}>
                    <td className={`sticky left-0 z-20 border-b border-r border-slate-100 px-2 py-2 text-center font-semibold text-slate-800 tabular-nums ${zebra}`}>
                      {item.concurso ?? "-"}
                    </td>

                    {dezenas.map((d) => {
                      const hit = set.has(d);
                      return (
                        <td key={d} className={`border-b border-slate-100 px-1 py-1.5 text-center ${d % 5 === 0 ? "border-r" : ""}`}>
                          {hit && (
                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-yellow-400 text-[11px] font-bold text-slate-900 tabular-nums">
                              {String(d).padStart(2, "0")}
                            </span>
                          )}
                        </td>
                      );
                    })}

                    {[item.soma, item.pares, item.impares, item.primos, fibon, magic, item.repetidosComUltimoConcurso].map((valor, i) => (
                      <td key={i} className="border-b border-slate-100 px-2 py-2 text-center font-medium text-slate-700 tabular-nums">
                        {valor}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
