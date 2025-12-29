import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { useLocation } from "react-router-dom";

function Desdobramentos() {
  const [escolhidas, setEscolhidas] = useState([]);
  const [excluidas, setExcluidas] = useState([]);
  const [jogos, setJogos] = useState([]);
  const [ordenarPor, setOrdenarPor] = useState("nenhum");

  const location = useLocation();
  const dezenas = useMemo(() => Array.from({ length: 25 }, (_, i) => i + 1), []);

  const calcularCombinacoes = (n, k) => {
    if (k > n) return 0;
    let res = 1;
    for (let i = 1; i <= k; i++) {
      res *= (n - i + 1) / i;
    }
    return Math.round(res);
  };

  const somaJogo = (jogo) => (Array.isArray(jogo) ? jogo.reduce((acc, n) => acc + n, 0) : 0);

  const ordenarJogos = (lista) => {
    const base = Array.isArray(lista) ? [...lista] : [];

    return base.sort((a, b) => {
      if (ordenarPor === "soma") {
        return somaJogo(a) - somaJogo(b);
      }
      if (ordenarPor === "paresImpares") {
        const paresA = a.filter((n) => n % 2 === 0).length;
        const paresB = b.filter((n) => n % 2 === 0).length;
        return paresB - paresA;
      }
      return 0;
    });
  };

  const toggleNumber = (num, setFunc, list, limit) => {
    if (list.includes(num)) {
      setFunc(list.filter((n) => n !== num));
    } else {
      if (list.length >= limit) return;
      setFunc([...list, num].sort((a, b) => a - b));
    }
  };

  const restantes = useMemo(
    () => escolhidas.filter((n) => !excluidas.includes(n)).sort((a, b) => a - b),
    [escolhidas, excluidas]
  );

  const totalEstimado = useMemo(
    () => calcularCombinacoes(restantes.length, 15),
    [restantes]
  );

  const limparTudo = () => {
    setEscolhidas([]);
    setExcluidas([]);
    setJogos([]);
    setOrdenarPor("nenhum");
  };

  const gerarJogos = async () => {
    if (escolhidas.length < 15 || escolhidas.length > 25) {
      alert("Você precisa escolher entre 15 e 25 números.");
      return;
    }
    if (excluidas.length > 5) {
      alert("Você pode excluir no máximo 5 números.");
      return;
    }

    // Regra 2: se passar de 136 jogos, usar somente os 15 últimos números (os maiores) e gerar 1 jogo
    if (totalEstimado > 136) {
      const ultimos15 = [...restantes].sort((a, b) => a - b).slice(-15);
      setEscolhidas(ultimos15);
      setExcluidas([]);
      setJogos([ultimos15]);
      return;
    }

    try {
      const res = await axios.post("/desdobramentos", { escolhidas, excluidas });
      const lista = Array.isArray(res.data?.jogos) ? res.data.jogos : [];

      // Regra 1: se passar de 16 jogos, trazer os jogos com a soma maior (top 16)
      const ajustada =
        lista.length > 16
          ? [...lista].sort((a, b) => somaJogo(b) - somaJogo(a)).slice(0, 16)
          : lista;

      setJogos(ajustada);
    } catch (error) {
      alert(error?.response?.data?.error || "Erro ao gerar jogos");
    }
  };

  useEffect(() => {
    if (location?.state?.numeros && Array.isArray(location.state.numeros)) {
      const nums = location.state.numeros
        .map((n) => Number(n))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 25);

      setEscolhidas([...new Set(nums)].sort((a, b) => a - b).slice(0, 25));
    }
  }, [location]);

  const jogosOrdenadosParaTela = useMemo(
    () => ordenarJogos(jogos),
    [jogos, ordenarPor]
  );

  const Bolinha = ({ n }) => (
    <div className="w-9 h-9 rounded-full bg-purple-700 text-white flex items-center justify-center text-sm font-bold">
      {String(n).padStart(2, "0")}
    </div>
  );

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Desdobramento</h1>

      <div className="mb-3 text-sm text-gray-700">
        ✅ Selecionados: {escolhidas.length} / 25 &nbsp;&nbsp;
        🚫 Excluídos: {excluidas.length} / 5 &nbsp;&nbsp;
        🧮 Estimativa: <strong>{totalEstimado}</strong>
        {totalEstimado > 136 && (
          <span className="ml-2 text-red-600 font-medium">
            (acima de 136 → será usado apenas os 15 últimos números)
          </span>
        )}
        {totalEstimado > 16 && totalEstimado <= 136 && (
          <span className="ml-2 text-blue-700 font-medium">
            (acima de 16 → mostraremos os 16 jogos com maior soma)
          </span>
        )}
      </div>

      {/* Escolher + Excluir lado a lado */}
      <div className="flex flex-col lg:flex-row gap-8 mb-6">
        <div className="flex-1">
          <h2 className="text-lg font-semibold mb-2">Escolha até 25 números</h2>
          <div className="flex flex-wrap max-w-md">
            {dezenas.map((n) => (
              <button
                key={n}
                onClick={() => toggleNumber(n, setEscolhidas, escolhidas, 25)}
                className={`w-10 h-10 m-1 rounded ${
                  escolhidas.includes(n) ? "bg-green-500 text-white" : "bg-gray-200"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1">
          <h2 className="text-lg font-semibold mb-2">Excluir até 5 números</h2>
          <div className="flex flex-wrap max-w-md">
            {dezenas.map((n) => (
              <button
                key={n}
                onClick={() => toggleNumber(n, setExcluidas, excluidas, 5)}
                className={`w-10 h-10 m-1 rounded ${
                  excluidas.includes(n) ? "bg-red-500 text-white" : "bg-gray-200"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Botões */}
      <div className="flex items-center gap-3">
        <button
          className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-60"
          onClick={gerarJogos}
          disabled={totalEstimado > 1000}
        >
          Gerar Jogos
        </button>

        <button
          className="bg-gray-200 text-gray-800 px-4 py-2 rounded hover:bg-gray-300"
          onClick={limparTudo}
        >
          Limpar
        </button>

        <div className="ml-auto">
          <label className="mr-2 font-medium">Ordenar por:</label>
          <select
            className="border px-2 py-1 rounded"
            value={ordenarPor}
            onChange={(e) => setOrdenarPor(e.target.value)}
          >
            <option value="nenhum">Nenhum</option>
            <option value="soma">Soma total</option>
            <option value="paresImpares">Quantidade de pares</option>
          </select>
        </div>
      </div>

      {/* Lista de jogos em 3 colunas com bolinhas */}
      <h3 className="mt-6 font-semibold">Total de Jogos: {jogos.length}</h3>

      <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {jogosOrdenadosParaTela.map((jogo, idx) => {
          const soma = somaJogo(jogo);
          const pares = jogo.filter((n) => n % 2 === 0).length;
          const impares = 15 - pares;

          return (
            <div key={idx} className="border rounded-lg p-3 bg-white">
              <div className="text-xs text-gray-600 mb-2">
                Jogo #{idx + 1}
              </div>

              <div className="flex flex-wrap gap-2">
                {jogo.map((n) => (
                  <Bolinha key={`${idx}-${n}`} n={n} />
                ))}
              </div>

              <div className="text-sm text-gray-700 mt-3">
                Soma: <strong>{soma}</strong> | Pares: <strong>{pares}</strong> | Ímpares:{" "}
                <strong>{impares}</strong>
              </div>

              <div className="flex h-2 mt-2 w-full bg-gray-200 rounded overflow-hidden">
                <div className="bg-blue-500" style={{ width: `${(pares / 15) * 100}%` }} />
                <div className="bg-red-500" style={{ width: `${(impares / 15) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default Desdobramentos;
