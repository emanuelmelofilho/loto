// src/components/MelhoresCombinacoes.tsx
import React, { useEffect, useState } from 'react';
import axios from 'axios';

type Analise = {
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

  useEffect(() => {
    axios.get('http://localhost:5000/melhores-combinacoes')
      .then(res => {
        setMelhores(res.data.melhores);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  if (loading) return <p>Carregando combinações...</p>;

  return (
    <div>
      <h2>Top 15 Combinações Inteligentes</h2>
      <table className="w-full border-collapse border text-sm">
        <thead>
            <tr className="bg-gray-100 border">
            <th className="border px-2 py-1">#</th>
            <th className="border px-2 py-1">Combinação</th>
            <th className="border px-2 py-1">Soma</th>
            <th className="border px-2 py-1">Pares</th>
            <th className="border px-2 py-1">Primos</th>
            <th className="border px-2 py-1">Repetidos</th>
            <th className="border px-2 py-1">Score</th>
            </tr>
        </thead>
        <tbody>
            {melhores.map((item, idx) => (
            <tr key={idx} className="text-center border">
                <td className="border px-2 py-1">{idx + 1}</td>
                <td className="border px-2 py-1">{item.combinacao.join(', ')}</td>
                <td className="border px-2 py-1">{item.soma}</td>
                <td className="border px-2 py-1">{item.pares}</td>
                <td className="border px-2 py-1">{item.primos}</td>
                <td className="border px-2 py-1">{item.repetidosComUltimoConcurso}</td>
                <td className="border px-2 py-1 font-bold">{item.scoreIdeal}</td>
            </tr>
            ))}
        </tbody>
        </table>
    </div>
  );
};