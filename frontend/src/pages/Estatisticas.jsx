// frontend/src/pages/Estatisticas.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Graficos from '../components/Graficos';

const Estatisticas = () => {
  const [frequencia, setFrequencia] = useState({});
  const [porPosicao, setPorPosicao] = useState({});
  const [repeticoes, setRepeticoes] = useState([]);
  const [filtro, setFiltro] = useState('todos');
  const [apostaInteligente, setApostaInteligente] = useState([]);
  const [abaAtiva, setAbaAtiva] = useState('frequencia');
  const [paginaAtual, setPaginaAtual] = useState(1);
  const itensPorPagina = 20;

  const navigate = useNavigate();

  useEffect(() => {
    axios.get('/estatisticas').then(res => {
      setFrequencia(res.data.frequencia);
      setPorPosicao(res.data.porPosicao);
      setRepeticoes(res.data.repeticoes);
    });
  }, []);

  const getFiltrado = () => {
    const freqArray = Object.entries(frequencia).map(([num, freq]) => ({ numero: num, frequencia: freq }));
    if (filtro === 'top5') {
      return [...freqArray].sort((a, b) => b.frequencia - a.frequencia).slice(0, 5);
    } else if (filtro === 'menos5') {
      return [...freqArray].sort((a, b) => a.frequencia - b.frequencia).slice(0, 5);
    }
    return freqArray;
  };

  const gerarApostaTop15 = () => {
    const top15 = [...Object.entries(frequencia)]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([num]) => Number(num))
      .sort((a, b) => a - b);

    setApostaInteligente(top15);
  };

  const usarNoDesdobramento = () => {
    navigate('/desdobramentos', { state: { numeros: apostaInteligente } });
  };

  const totalPaginas = Math.ceil(repeticoes.length / itensPorPagina);
  const repeticoesPaginadas = repeticoes.slice((paginaAtual - 1) * itensPorPagina, paginaAtual * itensPorPagina);

  const numeros = Array.from({ length: 25 }, (_, i) => i + 1);
  const posicoes = Array.from({ length: 15 }, (_, i) => i + 1);

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Estatísticas</h1>

      <div className="flex gap-2 mb-4">
        <button className={`px-4 py-2 rounded ${abaAtiva === 'frequencia' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`} onClick={() => setAbaAtiva('frequencia')}>Frequência</button>
        <button className={`px-4 py-2 rounded ${abaAtiva === 'grafico' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`} onClick={() => setAbaAtiva('grafico')}>Gráfico</button>
        <button className={`px-4 py-2 rounded ${abaAtiva === 'simulador' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`} onClick={() => setAbaAtiva('simulador')}>Simulador</button>
        <button className={`px-4 py-2 rounded ${abaAtiva === 'posicao' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`} onClick={() => setAbaAtiva('posicao')}>Por Posição</button>
        <button className={`px-4 py-2 rounded ${abaAtiva === 'repeticoes' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`} onClick={() => setAbaAtiva('repeticoes')}>Repetições</button>
      </div>

      {abaAtiva === 'frequencia' && (
        <div className="mb-6">
          <h2 className="text-xl font-semibold mb-2">Frequência dos Números</h2>
          <div className="mb-4">
            <label className="mr-2 font-medium">Filtro:</label>
            <select
              className="border px-3 py-1 rounded"
              value={filtro}
              onChange={e => setFiltro(e.target.value)}
            >
              <option value="todos">Todos</option>
              <option value="top5">Top 5 mais frequentes</option>
              <option value="menos5">Top 5 menos frequentes</option>
            </select>
          </div>

          <table className="table-auto border-collapse w-full border border-gray-300 mb-6">
            <thead>
              <tr className="bg-gray-100">
                <th className="border px-4 py-2">Número</th>
                <th className="border px-4 py-2">Frequência</th>
              </tr>
            </thead>
            <tbody>
              {getFiltrado().map(({ numero, frequencia }) => (
                <tr key={numero}>
                  <td className="border px-4 py-1 text-center">{numero}</td>
                  <td className="border px-4 py-1 text-center">{frequencia}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {abaAtiva === 'grafico' && (
        <div className="mb-6">
          <h2 className="text-xl font-semibold mb-2">Visualização em Gráfico</h2>
          <Graficos data={getFiltrado()} />
        </div>
      )}

      {abaAtiva === 'simulador' && (
        <div className="mb-6">
          <h2 className="text-xl font-semibold mb-2">Simulador de Aposta Inteligente</h2>
          <button
            className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
            onClick={gerarApostaTop15}
          >
            Gerar Aposta com Top 15 Números
          </button>
          {apostaInteligente.length > 0 && (
            <div className="mt-4">
              <p className="text-gray-800">
                <strong>Aposta sugerida:</strong> {apostaInteligente.join(', ')}
              </p>
              <button
                className="mt-2 bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700"
                onClick={usarNoDesdobramento}
              >
                Usar no Desdobramento
              </button>
            </div>
          )}
        </div>
      )}

      {abaAtiva === 'posicao' && (
        <div className="mb-6 overflow-auto">
          <h2 className="text-xl font-semibold mb-2">Frequência por Posição (Tabela)</h2>
          <table className="table-auto border-collapse border border-gray-300">
            <thead>
              <tr className="bg-gray-100">
                <th className="border px-2 py-1">Número ↓</th>
                {posicoes.map(pos => (
                  <th key={pos} className="border px-2 py-1">{pos}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {numeros.map(num => (
                <tr key={num}>
                  <td className="border px-2 py-1 text-center font-bold">{num}</td>
                  {posicoes.map(pos => (
                    <td key={pos} className="border px-2 py-1 text-center">
                      {porPosicao[pos]?.[num] || 0}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {abaAtiva === 'repeticoes' && (
        <div>
          <h2 className="text-xl font-semibold mb-2">Repetições entre concursos consecutivos</h2>
          <ul className="list-disc ml-6 mb-4">
            {repeticoesPaginadas.map((rep, idx) => (
              <li key={idx + (paginaAtual - 1) * itensPorPagina}>
                Concurso {idx + 1 + (paginaAtual - 1) * itensPorPagina} → {idx + 2 + (paginaAtual - 1) * itensPorPagina}: {rep} números repetidos
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPaginaAtual(p => Math.max(p - 1, 1))}
              disabled={paginaAtual === 1}
              className="px-3 py-1 bg-gray-200 rounded disabled:opacity-50"
            >
              Anterior
            </button>
            <span>Página {paginaAtual} de {totalPaginas}</span>
            <button
              onClick={() => setPaginaAtual(p => Math.min(p + 1, totalPaginas))}
              disabled={paginaAtual === totalPaginas}
              className="px-3 py-1 bg-gray-200 rounded disabled:opacity-50"
            >
              Próxima
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Estatisticas;
