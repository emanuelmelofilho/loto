// frontend/src/pages/Estatisticas.jsx
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";

const Estatisticas = () => {
  const [frequencia, setFrequencia] = useState({});
  const [porPosicao, setPorPosicao] = useState({});
  const [repeticoes, setRepeticoes] = useState([]);
  const [abaAtiva, setAbaAtiva] = useState("simulador");

  // ✅ vem do backend (/simulador)
  const [melhores, setMelhores] = useState([]); // [{ combinacao: number[] }]
  const [loadingMelhores, setLoadingMelhores] = useState(false);
  const [baseConcursos, setBaseConcursos] = useState([]); // concursos usados como base (últimos 15)

  const navigate = useNavigate();

  useEffect(() => {
    axios
      .get("/estatisticas")
      .then((res) => {
        setFrequencia(res.data.frequencia || {});
        setPorPosicao(res.data.porPosicao || {});
        setRepeticoes(res.data.repeticoes || []);
      })
      .catch(() => {});
  }, []);

  const pad2 = (n) => String(n).padStart(2, "0");

  // usa o primeiro jogo gerado pra mandar pro desdobramento
  const apostaInteligente = useMemo(() => {
    const first = melhores?.[0]?.combinacao;
    return Array.isArray(first) ? [...first].sort((a, b) => a - b) : [];
  }, [melhores]);

  // ✅ chama o backend /simulador (10 jogos pela regra)
  const gerarApostaTop15 = async () => {
    try {
      setLoadingMelhores(true);

      const res = await axios.get("/simulador");

      // aceita { melhores } (preferido) ou { jogos } (fallback)
      const listaRaw =
        (Array.isArray(res.data?.melhores) && res.data.melhores) ||
        (Array.isArray(res.data?.jogos) && res.data.jogos.map((combinacao) => ({ combinacao }))) ||
        [];

      const concursos = Array.isArray(res.data?.baseConcursos) ? res.data.baseConcursos : [];

      setMelhores(listaRaw);
      setBaseConcursos(concursos);
    } catch (e) {
      alert(e?.response?.data?.error || "Erro ao gerar jogos no simulador");
      setMelhores([]);
      setBaseConcursos([]);
    } finally {
      setLoadingMelhores(false);
    }
  };

  const usarNoDesdobramento = () => {
    if (!apostaInteligente.length) return;
    navigate("/desdobramentos", { state: { numeros: apostaInteligente } });
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-4">Gerador Automático</h1>

      <div className="flex gap-2 mb-4">
        <button
          className={`px-4 py-2 rounded ${
            abaAtiva === "simulador" ? "bg-blue-600 text-white" : "bg-gray-200"
          }`}
          onClick={() => setAbaAtiva("simulador")}
        >
          Simulador
        </button>
      </div>

      {abaAtiva === "simulador" && (
        <div className="mb-6">
          <h2 className="text-xl font-semibold mb-2">Simulador de Aposta Inteligente</h2>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-60"
              onClick={gerarApostaTop15}
              disabled={loadingMelhores}
            >
              {loadingMelhores ? "Gerando..." : "Gerar jogos (base últimos 15 concursos)"}
            </button>

            {apostaInteligente.length > 0 && (
              <button
                className="bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700"
                onClick={usarNoDesdobramento}
              >
                Usar no Desdobramento (Jogo #1)
              </button>
            )}
          </div>

          {melhores.length > 0 && (
            <div className="mt-5 grid gap-3">
              {melhores.map((item, idx) => {
                const dezenas = Array.isArray(item?.combinacao) ? item.combinacao : [];
                const ordenadas = [...dezenas].sort((a, b) => a - b);

                return (
                  <div key={idx} className="border rounded-lg bg-white p-4">
                    <div className="text-sm text-gray-700 font-medium mb-2">
                      Jogo {String(idx + 1).padStart(2, "0")}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {ordenadas.map((n) => (
                        <span
                          key={`${idx}-${n}`}
                          className="w-10 h-10 rounded-full bg-purple-700 text-white flex items-center justify-center font-bold"
                        >
                          {pad2(n)}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {melhores.length === 0 && !loadingMelhores && (
            <div className="mt-4 text-sm text-gray-600">
              Clique em <b>Gerar 10 jogos</b> para buscar os jogos do backend.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Estatisticas;
