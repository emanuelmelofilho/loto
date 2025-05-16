// frontend/src/pages/Desdobramentos.jsx
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useLocation } from 'react-router-dom';

function Desdobramentos() {
  const [escolhidas, setEscolhidas] = useState([]);
  const [excluidas, setExcluidas] = useState([]);
  const [jogos, setJogos] = useState([]);
  const [ordenarPor, setOrdenarPor] = useState('nenhum');

  const isPrimo = (num) => {
    if (num < 2) return false;
    for (let i = 2; i <= Math.sqrt(num); i++) {
      if (num % i === 0) return false;
    }
    return true;
  };

  const ordenarJogos = (lista) => {
    return [...lista].sort((a, b) => {
      if (ordenarPor === 'soma') {
        const somaA = a.reduce((acc, n) => acc + n, 0);
        const somaB = b.reduce((acc, n) => acc + n, 0);
        return somaA - somaB;
      }
      if (ordenarPor === 'pares') {
        const paresA = a.filter(n => n % 2 === 0).length;
        const paresB = b.filter(n => n % 2 === 0).length;
        return paresB - paresA;
      }
      if (ordenarPor === 'primos') {
        const primosA = a.filter(n => isPrimo(n)).length;
        const primosB = b.filter(n => isPrimo(n)).length;
        return primosB - primosA;
      }
      return 0;
    });
  };

  const toggleNumber = (num, setFunc, list, limit) => {
    if (list.includes(num)) {
      setFunc(list.filter(n => n !== num));
    } else {
      if (list.length >= limit) return;
      setFunc([...list, num]);
    }
  };

  const gerarJogos = async () => {
    if (escolhidas.length !== 20) {
      alert("Você precisa selecionar exatamente 20 números.");
      return;
    }
    if (excluidas.length !== 5) {
      alert("Você precisa excluir exatamente 5 números.");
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
        ✅ Selecionados: {escolhidas.length} / 20 &nbsp;&nbsp; 🚫 Excluídos: {excluidas.length} / 5
      </div>

      <h2 className="text-lg font-semibold mb-2">Escolha até 20 números</h2>
      <div className="flex flex-wrap max-w-md mb-6">
        {[...Array(25)].map((_, i) => (
          <button
            key={i + 1}
            onClick={() => toggleNumber(i + 1, setEscolhidas, escolhidas, 20)}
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
          <option value="pares">Quantidade de pares</option>
          <option value="primos">Quantidade de primos</option>
        </select>
      </div>

      <h3 className="mt-4 font-semibold">Total de Jogos: {jogos.length}</h3>
      <ul className="list-disc ml-6">
        {ordenarJogos(jogos).slice(0, 10).map((jogo, idx) => {
          const soma = jogo.reduce((acc, n) => acc + n, 0);
          const pares = jogo.filter(n => n % 2 === 0).length;
          const primos = jogo.filter(n => isPrimo(n)).length;
          return (
            <li key={idx} className="mb-1">
              {jogo.join(', ')}
              <div className="text-sm text-gray-600 ml-4">
                Soma: {soma} | Pares: {pares} | Primos: {primos}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default Desdobramentos;
