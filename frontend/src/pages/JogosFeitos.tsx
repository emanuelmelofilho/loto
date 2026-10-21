import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { FaChevronDown, FaClipboardList, FaTrophy } from "react-icons/fa";
import { EVENTO_CELEBRAR } from "../components/Celebracao";
import { obterUsuario } from "../auth";
import { Aviso, Bola, CabecalhoPagina, Carregando, SeloOrigem, ehJogoManual, pad2 } from "../components/ui";
import { universo, useModalidade } from "../modalidades";

type JogoFeito = { id: string; combinacao: number[]; concursoAlvo: number; criadoEm: string; dataAposta?: string; origem?: string; status: "aguardando" | "avaliado"; acertos: number | null; dezenasAcertadas?: number[] };
type GrupoConcurso = { concurso: number; jogos: JogoFeito[] };
type Filtro = "todos" | "manual" | "gerador";

const formatarData = (jogo: JogoFeito) => {
  const data = jogo.dataAposta || jogo.criadoEm?.slice(0, 10);
  if (!data) return "Data não informada";
  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano}`;
};

const filtros: { valor: Filtro; rotulo: string }[] = [
  { valor: "todos", rotulo: "Todos" },
  { valor: "manual", rotulo: "Manuais" },
  { valor: "gerador", rotulo: "Gerador" },
];

const JogosFeitos: React.FC = () => {
  const modalidade = useModalidade();
  const menorFaixa = modalidade.faixasPremio[0];
  const [jogos, setJogos] = useState<JogoFeito[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [abertos, setAbertos] = useState<Set<number>>(new Set());
  const [porPagina, setPorPagina] = useState(5);
  const [pagina, setPagina] = useState(1);
  const [filtro, setFiltro] = useState<Filtro>("todos");
  // A prévia da comemoração é só para o administrador conferir a animação.
  const ehAdmin = Boolean(obterUsuario()?.admin);

  useEffect(() => {
    axios.get("/api/jogos-acompanhados")
      .then((resposta) => setJogos(Array.isArray(resposta.data?.jogos) ? resposta.data.jogos : []))
      .catch(() => setErro("Não foi possível carregar os jogos feitos."))
      .finally(() => setCarregando(false));
  }, []);

  const grupos = useMemo<GrupoConcurso[]>(() => {
    const mapa = new Map<number, JogoFeito[]>();
    jogos
      .filter((jogo) => filtro === "todos" || (filtro === "manual") === ehJogoManual(jogo.origem))
      .forEach((jogo) => mapa.set(jogo.concursoAlvo, [...(mapa.get(jogo.concursoAlvo) || []), jogo]));
    return [...mapa.entries()].map(([concurso, lista]) => ({ concurso, jogos: lista })).sort((a, b) => b.concurso - a.concurso);
  }, [jogos, filtro]);

  const totalPaginas = Math.max(1, Math.ceil(grupos.length / porPagina));
  const gruposVisiveis = grupos.slice((pagina - 1) * porPagina, pagina * porPagina);
  const alternar = (concurso: number) => setAbertos((atuais) => {
    const proximos = new Set(atuais);
    proximos.has(concurso) ? proximos.delete(concurso) : proximos.add(concurso);
    return proximos;
  });

  const verAnimacao = () => {
    const exemplo = jogos.find((jogo) => jogo.acertos === modalidade.dezenasPorJogo) || jogos[0];
    window.dispatchEvent(new CustomEvent(EVENTO_CELEBRAR, {
      detail: exemplo
        ? { concurso: exemplo.concursoAlvo, combinacao: exemplo.combinacao }
        : { combinacao: universo(modalidade).filter((n) => n % 2 === 1).slice(0, modalidade.dezenasPorJogo) },
    }));
  };

  if (carregando) return <Carregando texto="Carregando jogos feitos..." />;

  return (
    <div className="mx-auto max-w-6xl">
      <CabecalhoPagina
        rotulo="Histórico de apostas"
        titulo="Jogos Feitos"
        descricao="Abra um concurso para ver os jogos. As dezenas em verde foram sorteadas."
        acoes={ehAdmin && (
          <button type="button" onClick={verAnimacao} className="botao-secundario" title={`Prévia da comemoração: ${modalidade.premioMaximo}`}>
            <FaTrophy className="text-amber-500" /> Ver animação de vitória
          </button>
        )}
      />
      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      {!erro && jogos.length > 0 && <>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {filtros.map((opcao) => (
              <button
                key={opcao.valor}
                type="button"
                onClick={() => { setFiltro(opcao.valor); setPagina(1); }}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${filtro === opcao.valor ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
              >
                {opcao.rotulo}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-4">
            <p className="text-sm text-slate-500">{grupos.length} concurso(s)</p>
            <label className="flex items-center gap-2 text-sm text-slate-600">Por página
              <select value={porPagina} onChange={(e) => { setPorPagina(Number(e.target.value)); setPagina(1); }} className="campo w-auto py-1.5">
                {[5, 10, 20].map((q) => <option key={q} value={q}>{q}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div className="space-y-3">
          {gruposVisiveis.map((grupo) => {
            const aberto = abertos.has(grupo.concurso);
            const avaliados = grupo.jogos.filter((jogo) => jogo.status === "avaliado");
            const premiados = avaliados.filter((jogo) => (jogo.acertos || 0) >= menorFaixa).length;
            const melhor = avaliados.reduce((maior, jogo) => Math.max(maior, jogo.acertos || 0), 0);
            return <section key={grupo.concurso} className="cartao overflow-hidden animate-surgir">
              <button type="button" onClick={() => alternar(grupo.concurso)} aria-expanded={aberto} className="flex w-full items-center justify-between gap-4 p-4 text-left transition hover:bg-slate-50 sm:p-5">
                <div className="flex items-center gap-4">
                  <span className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl text-white ${avaliados.length ? "bg-gradient-to-br from-marca-500 to-marca-700" : "bg-gradient-to-br from-amber-400 to-amber-500"}`}>
                    <span className="text-[9px] font-semibold uppercase leading-none opacity-80">conc.</span>
                    <span className="text-sm font-bold leading-tight tabular-nums">{grupo.concurso}</span>
                  </span>
                  <div>
                    <h2 className="font-semibold text-slate-900">Concurso {grupo.concurso}</h2>
                    <p className="text-sm text-slate-500">
                      {grupo.jogos.length} jogo(s) · {avaliados.length === 0
                        ? <span className="text-amber-600">aguardando resultado</span>
                        : <>melhor {melhor} pts · <span className={premiados ? "font-semibold text-emerald-600" : ""}>{premiados} premiado(s)</span></>}
                    </p>
                  </div>
                </div>
                <FaChevronDown className={`shrink-0 text-slate-400 transition-transform ${aberto ? "rotate-180" : ""}`} />
              </button>

              {aberto && <div className="grid grid-cols-1 gap-4 border-t border-slate-100 bg-slate-50/60 p-4 sm:p-5 xl:grid-cols-2">
                {grupo.jogos.map((jogo, indice) => {
                  const acertadas = new Set(jogo.dezenasAcertadas || []);
                  const premiado = (jogo.acertos || 0) >= menorFaixa;
                  return <article key={jogo.id} className="cartao p-4">
                    <div className="mb-4 flex items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-slate-900">Jogo {pad2(indice + 1)}</p>
                          <SeloOrigem origem={jogo.origem} />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">Feito em {formatarData(jogo)}</p>
                      </div>
                      <div className={`rounded-xl px-4 py-2 text-center ${jogo.status !== "avaliado" ? "bg-amber-50 text-amber-700" : premiado ? "bg-emerald-50 text-emerald-700" : "bg-marca-50 text-marca-800"}`}>
                        <p className="text-2xl font-bold leading-none tabular-nums">{jogo.acertos ?? "–"}</p>
                        <p className="mt-1 text-[11px] font-medium">{jogo.status === "avaliado" ? "pontos" : "aguardando"}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">{[...jogo.combinacao].sort((a, b) => a - b).map((numero) => {
                      const acertou = acertadas.has(numero);
                      return <Bola key={numero} numero={numero} variante={acertou ? "acerto" : "neutra"} titulo={acertou ? "Número acertado" : "Número não sorteado"} />;
                    })}</div>
                  </article>;
                })}
              </div>}
            </section>;
          })}
        </div>

        {totalPaginas > 1 && <nav className="mt-6 flex flex-wrap items-center justify-center gap-1.5" aria-label="Paginação dos concursos">
          <button type="button" disabled={pagina === 1} onClick={() => setPagina((p) => p - 1)} className="botao-secundario px-3 py-2">Anterior</button>
          {Array.from({ length: totalPaginas }, (_, i) => i + 1).map((numero) => <button key={numero} type="button" onClick={() => setPagina(numero)} aria-current={pagina === numero ? "page" : undefined} className={`botao min-w-10 px-3 py-2 ${pagina === numero ? "bg-marca-600 text-white shadow-elevado" : "text-slate-600 hover:bg-slate-100"}`}>{numero}</button>)}
          <button type="button" disabled={pagina === totalPaginas} onClick={() => setPagina((p) => p + 1)} className="botao-secundario px-3 py-2">Próxima</button>
        </nav>}
      </>}

      {!erro && grupos.length === 0 && (
        <div className="cartao flex flex-col items-center gap-3 p-12 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-marca-50 text-2xl text-marca-600"><FaClipboardList /></span>
          <p className="text-slate-500">{jogos.length ? "Nenhum jogo com esse filtro." : "Nenhum jogo salvo até o momento."}</p>
        </div>
      )}
    </div>
  );
};

export default JogosFeitos;
