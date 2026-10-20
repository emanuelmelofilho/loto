// frontend/src/pages/JogoManual.tsx
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { FaDice, FaEraser, FaPlus, FaRandom, FaSave, FaTrashAlt } from 'react-icons/fa';
import { mensagemErro } from '../auth';
import { Aviso, Bola, CabecalhoPagina, Carregando, SeloOrigem, ehJogoManual, pad2 } from '../components/ui';
import Volante from '../components/Volante';
import { ehPrimo, moldura, universo, useModalidade } from '../modalidades';

type JogoAcompanhado = {
  id: string;
  combinacao: number[];
  concursoAlvo: number;
  origem?: string;
};

const chaveJogo = (combinacao: number[]) => [...combinacao].sort((a, b) => a - b).join(',');

const sortear = (quantidade: number, disponiveis: number[]) => {
  const pool = [...disponiveis];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, quantidade);
};

const formatarFaixa = ([minimo, maximo]: [number, number]) => (minimo === maximo ? `${minimo}` : `${minimo} a ${maximo}`);

const JogoManual: React.FC = () => {
  const modalidade = useModalidade();
  const TOTAL_DEZENAS = modalidade.dezenasPorJogo;
  const dezenas = useMemo(() => universo(modalidade), [modalidade]);
  const dezenasMoldura = useMemo(() => new Set(moldura(modalidade)), [modalidade]);
  const [carregando, setCarregando] = useState(true);
  const [concursoBase, setConcursoBase] = useState<number | null>(null);
  const [ultimasDezenas, setUltimasDezenas] = useState<number[]>([]);
  const [selecionadas, setSelecionadas] = useState<number[]>([]);
  const [rascunhos, setRascunhos] = useState<number[][]>([]);
  const [salvos, setSalvos] = useState<JogoAcompanhado[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro' | 'info'; texto: string } | null>(null);

  useEffect(() => {
    Promise.all([axios.get('/api/concursos/ultimo'), axios.get('/api/jogos-acompanhados')])
      .then(([ultimo, acompanhados]) => {
        setConcursoBase(ultimo.data.ultimo.concurso);
        setUltimasDezenas(ultimo.data.ultimo.dezenas || []);
        setSalvos(acompanhados.data.jogos || []);
      })
      .catch((erro) => setMensagem({ tipo: 'erro', texto: mensagemErro(erro, 'Não foi possível carregar o último concurso.') }))
      .finally(() => setCarregando(false));
  }, []);

  const proximoConcurso = concursoBase ? concursoBase + 1 : null;
  const completo = selecionadas.length === TOTAL_DEZENAS;
  const salvosDoProximo = salvos.filter((jogo) => jogo.concursoAlvo === proximoConcurso);
  const chavesExistentes = useMemo(
    () => new Set([...rascunhos.map(chaveJogo), ...salvosDoProximo.map((jogo) => chaveJogo(jogo.combinacao))]),
    [rascunhos, salvosDoProximo]
  );

  const analise = useMemo(() => {
    const ultimas = new Set(ultimasDezenas);
    const pares = selecionadas.filter((n) => n % 2 === 0).length;
    return {
      pares,
      impares: selecionadas.length - pares,
      soma: selecionadas.reduce((total, n) => total + n, 0),
      primos: selecionadas.filter(ehPrimo).length,
      moldura: selecionadas.filter((n) => dezenasMoldura.has(n)).length,
      repetidas: selecionadas.filter((n) => ultimas.has(n)).length,
    };
  }, [selecionadas, ultimasDezenas, dezenasMoldura]);

  const alternar = (numero: number) => {
    setMensagem(null);
    setSelecionadas((atuais) => {
      if (atuais.includes(numero)) return atuais.filter((n) => n !== numero);
      if (atuais.length >= TOTAL_DEZENAS) return atuais;
      return [...atuais, numero];
    });
  };

  const completarAleatorio = () => {
    const faltam = TOTAL_DEZENAS - selecionadas.length;
    setSelecionadas([...selecionadas, ...sortear(faltam, dezenas.filter((n) => !selecionadas.includes(n)))]);
  };

  const adicionarJogo = () => {
    if (!completo) return;
    if (chavesExistentes.has(chaveJogo(selecionadas))) {
      setMensagem({ tipo: 'info', texto: 'Esse jogo já está na lista ou já foi salvo para o próximo concurso.' });
      return;
    }
    setRascunhos((atuais) => [...atuais, [...selecionadas].sort((a, b) => a - b)]);
    setSelecionadas([]);
    setMensagem(null);
  };

  const salvar = async () => {
    if (!rascunhos.length || !concursoBase) return;
    setSalvando(true);
    setMensagem(null);
    try {
      const { data } = await axios.post('/api/jogos-acompanhados', {
        combinacoes: rascunhos,
        concursoBase,
        origem: 'manual',
      });
      setSalvos(data.jogos || []);
      setRascunhos([]);
      setMensagem({
        tipo: 'sucesso',
        texto: `${data.novos?.length ?? rascunhos.length} jogo(s) salvo(s) para acompanhar o concurso ${proximoConcurso}.`,
      });
    } catch (erro) {
      setMensagem({ tipo: 'erro', texto: mensagemErro(erro, 'Não foi possível salvar os jogos.') });
    } finally {
      setSalvando(false);
    }
  };

  const removerSalvo = async (jogo: JogoAcompanhado) => {
    try {
      await axios.delete(`/api/jogos-acompanhados/${encodeURIComponent(jogo.id)}`);
      setSalvos((atuais) => atuais.filter((item) => item.id !== jogo.id));
    } catch (erro) {
      setMensagem({ tipo: 'erro', texto: mensagemErro(erro, 'Não foi possível remover o jogo.') });
    }
  };

  if (carregando) return <Carregando texto="Carregando volante..." />;

  const { referencias } = modalidade;
  const metricas = [
    { rotulo: 'Pares / Ímpares', valor: `${analise.pares} / ${analise.impares}`, ideal: `${formatarFaixa(referencias.pares)} pares` },
    { rotulo: 'Soma', valor: analise.soma, ideal: formatarFaixa(referencias.soma) },
    { rotulo: 'Primos', valor: analise.primos, ideal: formatarFaixa(referencias.primos) },
    { rotulo: 'Moldura', valor: analise.moldura, ideal: formatarFaixa(referencias.moldura) },
    { rotulo: `Repetidas do ${concursoBase ?? 'último'}`, valor: analise.repetidas, ideal: formatarFaixa(referencias.repetidos) },
  ];

  return (
    <div>
      <CabecalhoPagina
        rotulo="Monte do seu jeito"
        titulo="Jogo Manual"
        descricao={
          proximoConcurso
            ? <>Escolha {TOTAL_DEZENAS} dezenas no volante. Os jogos salvos serão conferidos automaticamente no concurso <b className="text-slate-700">{proximoConcurso}</b>.</>
            : `Escolha ${TOTAL_DEZENAS} dezenas no volante.`
        }
        acoes={proximoConcurso && (
          <span className="selo bg-marca-50 text-marca-700 ring-1 ring-inset ring-marca-200 py-1.5 px-3">
            <span className="h-2 w-2 rounded-full bg-marca-600 animate-pulse" /> Próximo concurso: {proximoConcurso}
          </span>
        )}
      />

      {mensagem && <div className="mb-5 animate-surgir"><Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso></div>}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="cartao p-5 sm:p-6 animate-surgir">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Volante</h2>
              <p className="text-xs text-slate-500">Toque nas dezenas para marcar ou desmarcar.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setSelecionadas(sortear(TOTAL_DEZENAS, dezenas))} className="botao-secundario">
                <FaDice /> Surpresinha
              </button>
              <button type="button" onClick={completarAleatorio} disabled={completo} className="botao-secundario">
                <FaRandom /> Completar
              </button>
              <button type="button" onClick={() => setSelecionadas([])} disabled={!selecionadas.length} className="botao-fantasma">
                <FaEraser /> Limpar
              </button>
            </div>
          </div>

          <Volante marcadas={selecionadas} limite={TOTAL_DEZENAS} aoAlternar={alternar} />

          <div className="mx-auto mt-6 max-w-md">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="font-medium text-slate-700">{selecionadas.length} de {TOTAL_DEZENAS} dezenas</span>
              <span className="text-slate-400">{completo ? 'Jogo completo!' : `faltam ${TOTAL_DEZENAS - selecionadas.length}`}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all duration-300 ${completo ? 'bg-emerald-500' : 'bg-marca-600'}`}
                style={{ width: `${(selecionadas.length / TOTAL_DEZENAS) * 100}%` }}
              />
            </div>
            <button type="button" onClick={adicionarJogo} disabled={!completo} className="botao-primario mt-5 w-full py-3">
              <FaPlus /> Adicionar jogo à lista
            </button>
          </div>
        </section>

        <aside className="space-y-6">
          <section className="cartao p-5 animate-surgir">
            <h2 className="font-semibold text-slate-900">Raio-X do jogo</h2>
            <p className="mb-4 text-xs text-slate-500">Referências comuns nos resultados da {modalidade.nome}.</p>
            <dl className="divide-y divide-slate-100">
              {metricas.map((metrica) => (
                <div key={metrica.rotulo} className="flex items-center justify-between py-2.5">
                  <dt className="text-sm text-slate-600">
                    {metrica.rotulo}
                    <span className="block text-[11px] text-slate-400">comum: {metrica.ideal}</span>
                  </dt>
                  <dd className="text-lg font-bold tabular-nums text-slate-900">{selecionadas.length ? metrica.valor : '–'}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="cartao p-5 animate-surgir">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-semibold text-slate-900">Jogos montados</h2>
              <span className="selo bg-slate-100 text-slate-600">{rascunhos.length}</span>
            </div>
            {rascunhos.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-400">
                Complete {TOTAL_DEZENAS} dezenas e adicione o jogo aqui.
              </p>
            ) : (
              <ul className="space-y-3">
                {rascunhos.map((jogo, indice) => (
                  <li key={chaveJogo(jogo)} className="rounded-xl bg-slate-50 p-3 ring-1 ring-inset ring-slate-100">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500">Jogo {pad2(indice + 1)}</span>
                      <button
                        type="button"
                        onClick={() => setRascunhos((atuais) => atuais.filter((_, i) => i !== indice))}
                        className="text-slate-400 hover:text-red-600"
                        title="Remover da lista"
                      >
                        <FaTrashAlt />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {jogo.map((n) => <Bola key={n} numero={n} tamanho="sm" />)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={salvar}
              disabled={!rascunhos.length || salvando || !concursoBase}
              className="botao-primario mt-4 w-full"
            >
              <FaSave /> {salvando ? 'Salvando...' : `Salvar e acompanhar ${proximoConcurso ? `o ${proximoConcurso}` : ''}`}
            </button>
          </section>
        </aside>
      </div>

      <section className="mt-8 animate-surgir">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Acompanhando no concurso {proximoConcurso}</h2>
            <p className="text-xs text-slate-500">Todos os jogos salvos para o próximo sorteio, manuais e gerados.</p>
          </div>
          <Link to={`/${modalidade.id}/jogos-feitos`} className="text-sm font-medium text-marca-600 hover:text-marca-700">Ver histórico completo →</Link>
        </div>
        {salvosDoProximo.length === 0 ? (
          <div className="cartao p-6 text-center text-sm text-slate-500">Nenhum jogo salvo para o próximo concurso ainda.</div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {salvosDoProximo.map((jogo) => (
              <article key={jogo.id} className="cartao p-4">
                <div className="mb-3 flex items-center justify-between">
                  <SeloOrigem origem={jogo.origem} />
                  <button type="button" onClick={() => removerSalvo(jogo)} className="text-slate-400 hover:text-red-600" title="Parar de acompanhar">
                    <FaTrashAlt />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[...jogo.combinacao].sort((a, b) => a - b).map((n) => (
                    <Bola key={n} numero={n} tamanho="sm" variante={ehJogoManual(jogo.origem) ? 'padrao' : 'destaque'} />
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default JogoManual;
