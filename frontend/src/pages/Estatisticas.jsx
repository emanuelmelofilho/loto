// frontend/src/pages/Estatisticas.jsx
import React, { useState } from "react";
import axios from "axios";
import { FaBolt, FaCheck, FaPlus } from "react-icons/fa";
import { Aviso, Bola, CabecalhoPagina, pad2 } from "../components/ui";
import { useModalidade } from "../modalidades";

const Estatisticas = () => {
  const modalidade = useModalidade();
  // ✅ vem do backend (/simulador)
  const [melhores, setMelhores] = useState([]); // [{ combinacao: number[] }]
  const [loadingMelhores, setLoadingMelhores] = useState(false);
  const [baseConcursos, setBaseConcursos] = useState([]); // concursos usados como base (últimos 15)
  // chave do jogo -> id do jogo acompanhado no backend
  const [jogosSelecionados, setJogosSelecionados] = useState({});
  const [salvandoJogo, setSalvandoJogo] = useState(null);
  const [mensagemAcompanhamento, setMensagemAcompanhamento] = useState(null);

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
      setJogosSelecionados({});
      setMensagemAcompanhamento(null);
    } catch (e) {
      setMensagemAcompanhamento({ tipo: "erro", texto: e?.response?.data?.error || "Erro ao gerar jogos no simulador" });
      setMelhores([]);
      setBaseConcursos([]);
    } finally {
      setLoadingMelhores(false);
    }
  };

  const chaveJogo = (combinacao) => [...combinacao].sort((a, b) => a - b).join(",");

  const alternarAcompanhamento = async (combinacao, indice, selecionado) => {
    const chave = chaveJogo(combinacao);
    if (!selecionado) {
      try {
        await axios.delete(`/api/jogos-acompanhados/${encodeURIComponent(jogosSelecionados[chave])}`);
        setJogosSelecionados((atuais) => ({ ...atuais, [chave]: undefined }));
        setMensagemAcompanhamento({ tipo: "info", texto: `Jogo ${indice + 1} removido do acompanhamento.` });
      } catch (error) {
        setMensagemAcompanhamento({ tipo: "erro", texto: "Não foi possível remover o jogo do acompanhamento." });
      }
      return;
    }

    const concursoBase = Number(baseConcursos[0]);
    if (!concursoBase) return;

    setSalvandoJogo(indice);
    setMensagemAcompanhamento(null);
    try {
      const { data } = await axios.post("/api/jogos-acompanhados", {
        combinacoes: [combinacao],
        concursoBase,
        origem: "gerador",
      });
      const salvo = (data.jogos || []).find(
        (jogo) => jogo.concursoBase === concursoBase && chaveJogo(jogo.combinacao) === chave
      );
      setJogosSelecionados((atuais) => ({ ...atuais, [chave]: salvo?.id }));
      setMensagemAcompanhamento({ tipo: "sucesso", texto: `Jogo ${indice + 1} salvo para o concurso ${concursoBase + 1}.` });
    } catch (error) {
      setMensagemAcompanhamento({ tipo: "erro", texto: error?.response?.data?.error || "Não foi possível salvar o jogo." });
    } finally {
      setSalvandoJogo(null);
    }
  };

  const proximoConcurso = baseConcursos[0] ? Number(baseConcursos[0]) + 1 : null;

  return (
    <div>
      <CabecalhoPagina
        rotulo="Simulador de aposta inteligente"
        titulo="Gerador Automático"
        descricao={`Gera jogos da ${modalidade.nome} a partir do comportamento dos últimos 10 concursos. Marque os que quiser acompanhar no próximo sorteio.`}
        acoes={
          <button className="botao-primario" onClick={gerarApostaTop15} disabled={loadingMelhores}>
            <FaBolt className={loadingMelhores ? "animate-pulse" : ""} />
            {loadingMelhores ? "Gerando..." : melhores.length ? "Gerar novamente" : "Gerar jogos"}
          </button>
        }
      />

      {mensagemAcompanhamento && (
        <div className="mb-5 animate-surgir">
          <Aviso tipo={mensagemAcompanhamento.tipo}>{mensagemAcompanhamento.texto}</Aviso>
        </div>
      )}

      {melhores.length > 0 && (
        <>
          {proximoConcurso && (
            <p className="mb-4 text-sm text-slate-500">
              Base: concurso <b className="text-slate-700">{baseConcursos[0]}</b> · os jogos marcados serão conferidos no concurso{" "}
              <b className="text-slate-700">{proximoConcurso}</b>.
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {melhores.map((item, idx) => {
              const dezenas = Array.isArray(item?.combinacao) ? item.combinacao : [];
              const ordenadas = [...dezenas].sort((a, b) => a - b);
              const selecionado = Boolean(jogosSelecionados[chaveJogo(ordenadas)]);

              return (
                <article
                  key={idx}
                  className={`cartao p-5 transition animate-surgir ${selecionado ? "ring-2 ring-marca-500/60" : ""}`}
                  style={{ animationDelay: `${idx * 40}ms` }}
                >
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">Jogo {pad2(idx + 1)}</span>
                      {Number.isFinite(item?.score) && (
                        <span className="selo bg-slate-100 text-slate-600">score {Number(item.score).toFixed(2)}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={salvandoJogo === idx}
                      onClick={() => alternarAcompanhamento(ordenadas, idx, !selecionado)}
                      className={selecionado ? "botao bg-marca-50 text-marca-700 ring-1 ring-inset ring-marca-200 px-3 py-1.5 text-xs" : "botao-secundario px-3 py-1.5 text-xs"}
                    >
                      {selecionado ? <FaCheck /> : <FaPlus />}
                      {salvandoJogo === idx ? "Salvando..." : selecionado ? "Acompanhando" : "Acompanhar próximo concurso"}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {ordenadas.map((n) => (
                      <Bola key={`${idx}-${n}`} numero={n} variante="destaque" />
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {melhores.length === 0 && !loadingMelhores && (
        <div className="cartao flex flex-col items-center justify-center gap-3 p-12 text-center animate-surgir">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-marca-50 text-2xl text-marca-600">
            <FaBolt />
          </span>
          <h2 className="text-lg font-semibold text-slate-900">Nenhum jogo gerado ainda</h2>
          <p className="max-w-sm text-sm text-slate-500">
            Clique em <b>Gerar jogos</b> para receber as sugestões do simulador.
          </p>
        </div>
      )}
    </div>
  );
};

export default Estatisticas;
