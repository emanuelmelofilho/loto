// src/components/MelhoresCombinacoes.tsx
import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";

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

export const MelhoresCombinacoes: React.FC = () => {
  const [melhores, setMelhores] = useState<Analise[]>([]);
  const [loading, setLoading] = useState(true);

  const dezenas = useMemo(() => Array.from({ length: 25 }, (_, i) => i + 1), []);
  const fibSet = useMemo(() => new Set([1, 2, 3, 5, 8, 13, 21]), []);
  const magicSet = useMemo(() => new Set([5, 6, 7, 12, 13, 14, 19, 20, 21]), []);

  useEffect(() => {
    axios
      .get("/melhores-combinacoes")
      .then((res) => {
        const all: Analise[] = res.data.melhores || [];

        // ✅ últimos 15 concursos em ordem desc
        const top15 = [...all]
          .filter((x) => x && Array.isArray(x.combinacao))
          .sort((a, b) => (Number(b.concurso) || 0) - (Number(a.concurso) || 0))
          .slice(0, 15);

        setMelhores(top15);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const countMatches = (nums: number[], set: Set<number>) => {
    let c = 0;
    for (const n of nums) if (set.has(n)) c++;
    return c;
  };

  if (loading) return <p className="text-sm">Carregando combinações...</p>;

  return (
    <div className="w-full">
      <div className="flex items-end justify-between gap-4 mb-4">
        <div>
          <h2 className="text-xl font-semibold">Matriz de Analise dos últimos 15 jogos</h2>
        </div>
      </div>

      <div className="border rounded-lg overflow-hidden bg-white">
        <div className="w-full overflow-auto">
          <table className="min-w-[1600px] w-full border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-gray-100">
              {/* ✅ LINHA 1 (agrupadores) */}
              <tr>
                <th
                  rowSpan={2}
                  className="sticky left-0 z-30 bg-gray-100 border px-2 py-2 text-center w-[90px]"
                >
                  CONCURSO
                </th>

                <th colSpan={5} className="border px-2 py-2 text-center font-bold bg-gray-200">
                  LINHA 1
                </th>
                <th colSpan={5} className="border px-2 py-2 text-center font-bold bg-gray-200">
                  LINHA 2
                </th>
                <th colSpan={5} className="border px-2 py-2 text-center font-bold bg-gray-200">
                  LINHA 3
                </th>
                <th colSpan={5} className="border px-2 py-2 text-center font-bold bg-gray-200">
                  LINHA 4
                </th>
                <th colSpan={5} className="border px-2 py-2 text-center font-bold bg-gray-200">
                  LINHA 5
                </th>

                <th
                  colSpan={8}
                  className="border px-2 py-2 text-center font-bold bg-gray-200"
                >
                  ANÁLISES GERAIS
                </th>
              </tr>

              {/* ✅ LINHA 2 (títulos reais) */}
              <tr>
                {dezenas.map((d) => (
                  <th key={d} className="border px-2 py-2 text-center w-[36px]">
                    {d}
                  </th>
                ))}

                <th className="border px-2 py-2 text-center w-[60px]">∑</th>
                <th className="border px-2 py-2 text-center w-[60px]">PAR</th>
                <th className="border px-2 py-2 text-center w-[60px]">IMP</th>
                <th className="border px-2 py-2 text-center w-[70px]">PRIMOS</th>
                <th className="border px-2 py-2 text-center w-[70px]">FIBON</th>
                <th className="border px-2 py-2 text-center w-[70px]">MAGIC</th>
                <th className="border px-2 py-2 text-center w-[80px]">REPET</th>
              </tr>
            </thead>

            <tbody>
              {melhores.map((item, idx) => {
                const set = new Set(item.combinacao);
                const fibon = countMatches(item.combinacao, fibSet);
                const magic = countMatches(item.combinacao, magicSet);

                return (
                  <tr key={item.concurso ?? idx} className={idx % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                    <td className="sticky left-0 z-20 bg-inherit border px-2 py-2 text-center font-medium">
                      {item.concurso ?? "-"}
                    </td>

                    {dezenas.map((d) => {
                      const hit = set.has(d);
                      return (
                        <td
                          key={d}
                          className={[
                            "border px-2 py-2 text-center",
                            hit ? "font-bold bg-yellow-200 text-gray-900" : "text-gray-300",
                          ].join(" ")}
                        >
                          {hit ? d : ""}
                        </td>
                      );
                    })}

                    <td className="border px-2 py-2 text-center">{item.soma}</td>
                    <td className="border px-2 py-2 text-center">{item.pares}</td>
                    <td className="border px-2 py-2 text-center">{item.impares}</td>
                    <td className="border px-2 py-2 text-center">{item.primos}</td>
                    <td className="border px-2 py-2 text-center">{fibon}</td>
                    <td className="border px-2 py-2 text-center">{magic}</td>
                    <td className="border px-2 py-2 text-center">{item.repetidosComUltimoConcurso}</td>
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
