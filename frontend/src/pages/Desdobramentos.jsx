import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useLocation } from 'react-router-dom';

function Desdobramentos() {
  const [escolhidas, setEscolhidas] = useState([]);
  const [excluidas, setExcluidas] = useState([]);
  const [jogos, setJogos] = useState([]);
  const [ordenarPor, setOrdenarPor] = useState('nenhum');

  const calcularCombinacoes = (n, k) => {
    if (k > n) return 0;
    let res = 1;
    for (let i = 1; i <= k; i++) {
      res *= (n - i + 1) / i;
    }
    return Math.round(res);
  };

  const ordenarJogos = (lista) => {
    return [...lista].sort((a, b) => {
      if (ordenarPor === 'soma') {
        const somaA = a.reduce((acc, n) => acc + n, 0);
        const somaB = b.reduce((acc, n) => acc + n, 0);
        return somaA - somaB;
      }
      if (ordenarPor === 'paresImpares') {
        const paresA = a.filter(n => n % 2 === 0).length;
        const paresB = b.filter(n => n % 2 === 0).length;
        return paresB - paresA;
      }
      return 0;
    });
  };

  const restantes = escolhidas.filter(n => !excluidas.includes(n));
  const totalEstimado = calcularCombinacoes(restantes.length, 15);

  const toggleNumber = (num, setFunc, list, limit) => {
    if (list.includes(num)) {
      setFunc(list.filter(n => n !== num));
    } else {
      if (list.length >= limit) return;
      setFunc([...list, num]);
    }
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

    try {
      const res = await axios.post('/desdobramentos', { escolhidas, excluidas });
      setJogos(res.data.jogos);
    } catch (error) {
      alert(error.response?.data?.error || 'Erro ao gerar jogos');
    }
  };

  const location = useLocation();
  useEffect(() => {
    if (location.state?.numeros) {
      setEscolhidas(location.state.numeros);
    }
  }, [location.state]);

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Desdobramento</h1>

      <div className="mb-2 text-sm text-gray-700">
        ✅ Selecionados: {escolhidas.length} / 25 &nbsp;&nbsp;
        🚫 Excluídos: {excluidas.length} / 5 &nbsp;&nbsp;
        🧮 Estimativa: <strong>{totalEstimado}</strong>
      </div>

      <h2 className="text-lg font-semibold mb-2">Escolha até 25 números</h2>
      <div className="flex flex-wrap max-w-md mb-6">
        {[...Array(25)].map((_, i) => (
          <button
            key={i + 1}
            onClick={() => toggleNumber(i + 1, setEscolhidas, escolhidas, 25)}
            className={`w-10 h-10 m-1 rounded ${escolhidas.includes(i + 1) ? 'bg-green-500 text-white' : 'bg-gray-200'}`}
          >
            {i + 1}
          </button>
        ))}
      </div>

      <h2 className="text-lg font-semibold mb-2">Excluir até 5 números</h2>
      <div className="flex flex-wrap max-w-md mb-6">
        {[...Array(25)].map((_, i) => (
          <button
            key={i + 1}
            onClick={() => toggleNumber(i + 1, setExcluidas, excluidas, 5)}
            className={`w-10 h-10 m-1 rounded ${excluidas.includes(i + 1) ? 'bg-red-500 text-white' : 'bg-gray-200'}`}
          >
            {i + 1}
          </button>
        ))}
      </div>

      <button
        className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
        onClick={gerarJogos}
        disabled={totalEstimado > 1000}
      >
        Gerar Jogos
      </button>

      <div className="mt-4">
        <label className="mr-2 font-medium">Ordenar por:</label>
        <select
          className="border px-2 py-1 rounded"
          value={ordenarPor}
          onChange={(e) => setOrdenarPor(e.target.value)}
        >
          <option value="nenhum">Nenhum</option>
          <option value="soma">Soma total</option>
          <option value="paresImpares">Quantidade de pares e ímpares</option>
        </select>
      </div>

      <h3 className="mt-4 font-semibold">Total de Jogos: {jogos.length}</h3>
      <ul className="list-disc ml-6">
        {ordenarJogos(jogos).slice(0, 10).map((jogo, idx) => {
          const soma = jogo.reduce((acc, n) => acc + n, 0);
          const pares = jogo.filter(n => n % 2 === 0).length;
          const impares = 15 - pares;
          return (
            <li key={idx} className="mb-1">
              {jogo.join(', ')}
              <div className="text-sm text-gray-600 ml-4 mb-1">
                Soma: {soma} | Pares: {pares} | Ímpares: {impares}
                <div className="flex h-2 mt-1 w-40 bg-gray-200 rounded overflow-hidden">
                  <div className="bg-blue-500" style={{ width: `${(pares / 15) * 100}%` }}></div>
                  <div className="bg-red-500" style={{ width: `${(impares / 15) * 100}%` }}></div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default Desdobramentos;
