// frontend/src/pages/Laboratorio.tsx
// Laboratório estatístico (motores em Python), só para o administrador.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import axios from 'axios';
import { FaFlask } from 'react-icons/fa';
import PaginaConta from '../components/PaginaConta';
import { Aviso, CabecalhoPagina, Carregando } from '../components/ui';
import { ResultadoBacktest, ResultadoFrequencias, ResultadoMonteCarlo, ResultadoOtimizacao } from '../components/laboratorio/Resultados';
import { reais } from '../components/laboratorio/formatos';
import { AplicarOtimizacao, EstadoProduto, GeradorEmProducao, Parametros } from '../components/laboratorio/ParametrosProducao';
import { mensagemErro } from '../auth';
import { useUsuarioAtualizado } from '../assinatura';
import { IdModalidade, LISTA_MODALIDADES, MODALIDADES } from '../modalidades';

type Tipo = 'frequencias' | 'backtest' | 'otimizacao' | 'montecarlo';
type Tarefa = {
  id: string;
  tipo: Tipo;
  modalidade: IdModalidade;
  parametros: Record<string, unknown>;
  status: 'na-fila' | 'executando' | 'concluida' | 'erro';
  progresso: number;
  mensagem: string;
  criadaEm: number;
  iniciadaEm: number | null;
  concluidaEm: number | null;
  erro: string | null;
  resultado?: any;
};
type InfoModalidade = { precoAposta: number; faixasPremio: number[]; premiosReferencia: Record<string, number>; premiosFixos: number[] };

const ANALISES: { tipo: Tipo; rotulo: string; descricao: string }[] = [
  {
    tipo: 'frequencias',
    rotulo: 'Frequências e Bayes',
    descricao: 'Qui-quadrado de uniformidade (corrigido para sorteio sem reposição), teste binomial por dezena com correção de Holm e BH, repetições entre concursos e posteriori bayesiana da taxa de cada dezena.',
  },
  {
    tipo: 'backtest',
    rotulo: 'Backtest robusto',
    descricao: 'O gerador de produção, portado para Python, em walk-forward com várias sementes. Inclui janelas de tempo, IC por bootstrap, teste de Monte Carlo, correção para múltiplos testes e retorno financeiro.',
  },
  {
    tipo: 'otimizacao',
    rotulo: 'Otimização (Optuna)',
    descricao: 'Busca pesos e janelas no treino, escolhe na validação e avalia uma única vez no teste, que a busca nunca viu. Parte dos pesos em uso no site; se o resultado superar a produção no teste, dá para aplicar no gerador dos usuários.',
  },
  {
    tipo: 'montecarlo',
    rotulo: 'Monte Carlo financeiro',
    descricao: 'Distribuição do resultado de quem joga por um período: custo, prêmios, chance de lucro e de acertar a faixa principal.',
  },
];

const PADROES: Record<Tipo, Record<string, any>> = {
  frequencias: { janela: '', forcaPriori: 100 },
  backtest: { concursosAvaliados: 200, jogosPorConcurso: 10, sementes: 5, configuracaoProducao: false, blocos: 4, simulacoesMonteCarlo: 2000 },
  otimizacao: { concursosAvaliados: 400, tentativas: 30, finalistas: 5, jogosPorConcurso: 5, candidatos: 600, sementesAvaliacao: 3 },
  montecarlo: { concursos: 156, jogosPorConcurso: 1, simulacoes: 10000 },
};

type Campo = { chave: string; rotulo: string; min?: number; max?: number; passo?: number; ajuda?: string; tipo?: 'numero' | 'opcional' | 'caixa' };

const CAMPOS: Record<Tipo, Campo[]> = {
  frequencias: [
    { chave: 'janela', rotulo: 'Últimos N concursos', min: 30, tipo: 'opcional', ajuda: 'Em branco: todo o histórico.' },
    { chave: 'forcaPriori', rotulo: 'Força da priori', min: 1, max: 100000, ajuda: 'Em concursos equivalentes.' },
  ],
  backtest: [
    { chave: 'concursosAvaliados', rotulo: 'Concursos avaliados', min: 20, max: 1000 },
    { chave: 'jogosPorConcurso', rotulo: 'Jogos por concurso', min: 1, max: 20 },
    { chave: 'sementes', rotulo: 'Sementes', min: 1, max: 10 },
    { chave: 'blocos', rotulo: 'Janelas de tempo', min: 1, max: 8 },
    { chave: 'simulacoesMonteCarlo', rotulo: 'Simulações Monte Carlo', min: 200, max: 10000, passo: 100 },
    { chave: 'configuracaoProducao', rotulo: 'Mesma configuração da tela (8.000 candidatos)', tipo: 'caixa', ajuda: 'Desmarcado: 1.500, como o backtest do Node. Cerca de 5x mais lento.' },
  ],
  otimizacao: [
    { chave: 'concursosAvaliados', rotulo: 'Concursos (treino + validação + teste)', min: 150, max: 1500, ajuda: 'Divididos 60% / 20% / 20%.' },
    { chave: 'tentativas', rotulo: 'Tentativas do Optuna', min: 5, max: 100 },
    { chave: 'finalistas', rotulo: 'Finalistas para validação', min: 1, max: 10 },
    { chave: 'jogosPorConcurso', rotulo: 'Jogos por concurso', min: 1, max: 10 },
    { chave: 'candidatos', rotulo: 'Candidatos por geração', min: 100, max: 2000, passo: 100 },
    { chave: 'sementesAvaliacao', rotulo: 'Sementes na validação e no teste', min: 1, max: 5 },
  ],
  montecarlo: [
    { chave: 'concursos', rotulo: 'Concursos jogados', min: 1, max: 3000, ajuda: '156 ≈ 6 meses de Lotofácil.' },
    { chave: 'jogosPorConcurso', rotulo: 'Apostas por concurso', min: 1, max: 100 },
    { chave: 'simulacoes', rotulo: 'Simulações', min: 1000, max: 50000, passo: 1000 },
  ],
};

const STATUS: Record<Tarefa['status'], string> = { 'na-fila': 'na fila', executando: 'executando', concluida: 'concluída', erro: 'erro' };

const duracao = (t: Tarefa) => {
  if (!t.iniciadaEm) return '';
  const segundos = Math.round((t.concluidaEm ?? Date.now() / 1000) - t.iniciadaEm);
  return segundos < 60 ? `${segundos}s` : `${Math.floor(segundos / 60)}min ${segundos % 60}s`;
};

const Laboratorio = () => {
  const eu = useUsuarioAtualizado();
  const [modalidade, setModalidade] = useState<IdModalidade>('lotofacil');
  const [tipo, setTipo] = useState<Tipo>('frequencias');
  const [parametros, setParametros] = useState<Record<Tipo, Record<string, any>>>(PADROES);
  const [premios, setPremios] = useState<Record<IdModalidade, Record<string, number>> | null>(null);
  const [info, setInfo] = useState<Record<IdModalidade, InfoModalidade> | null>(null);
  const [tarefas, setTarefas] = useState<Tarefa[]>([]);
  const [aberta, setAberta] = useState<Tarefa | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const temporizador = useRef<number>();
  const [gerador, setGerador] = useState<{ padrao: Parametros; produtos: Record<IdModalidade, EstadoProduto> } | null>(null);

  const carregarGerador = useCallback(
    () => axios.get('/api/admin/laboratorio/parametros').then(({ data }) => setGerador(data)).catch(() => undefined),
    []
  );

  const carregarLista = useCallback(
    () => axios.get('/api/admin/laboratorio/tarefas').then(({ data }) => setTarefas(data.tarefas || [])).catch(() => undefined),
    []
  );

  useEffect(() => {
    axios
      .get('/api/admin/laboratorio/modalidades')
      .then(({ data }) => {
        setInfo(data);
        setPremios(Object.fromEntries(Object.entries(data).map(([id, m]: any) => [id, { ...m.premiosReferencia }])) as any);
      })
      .catch((e) => setErro(mensagemErro(e, 'O laboratório estatístico não está respondendo.')));
    carregarLista();
    carregarGerador();
  }, [carregarLista, carregarGerador]);

  // Acompanha a tarefa aberta até terminar.
  useEffect(() => {
    window.clearTimeout(temporizador.current);
    if (!aberta || aberta.status === 'concluida' || aberta.status === 'erro') return;
    temporizador.current = window.setTimeout(async () => {
      try {
        const { data } = await axios.get(`/api/admin/laboratorio/tarefas/${aberta.id}`);
        setAberta(data);
        if (data.status === 'concluida' || data.status === 'erro') carregarLista();
      } catch (e) {
        setErro(mensagemErro(e, 'Perdi o contato com a tarefa.'));
      }
    }, 1500);
    return () => window.clearTimeout(temporizador.current);
  }, [aberta, carregarLista]);

  const abrir = async (id: string) => {
    setErro(null);
    try {
      const { data } = await axios.get(`/api/admin/laboratorio/tarefas/${id}`);
      setAberta(data);
      setModalidade(data.modalidade);
      setTipo(data.tipo);
    } catch (e) {
      setErro(mensagemErro(e, 'Não foi possível abrir a tarefa.'));
    }
  };

  const rodar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    setErro(null);
    setEnviando(true);
    const valores = { ...parametros[tipo] };
    if (tipo === 'frequencias' && !valores.janela) delete valores.janela;
    if ((tipo === 'backtest' || tipo === 'montecarlo') && premios) valores.premios = premios[modalidade];
    try {
      const { data } = await axios.post('/api/admin/laboratorio/tarefas', { tipo, modalidade, parametros: valores });
      setAberta(data);
      carregarLista();
    } catch (e) {
      setErro(mensagemErro(e, 'Não foi possível iniciar a análise.'));
    } finally {
      setEnviando(false);
    }
  };

  const mudar = (chave: string, valor: unknown) => setParametros((atual) => ({ ...atual, [tipo]: { ...atual[tipo], [chave]: valor } }));

  if (eu?.admin === false) return <Navigate to="/" replace />;

  const analise = ANALISES.find((a) => a.tipo === tipo)!;
  const mostrarResultado = aberta && aberta.tipo === tipo && aberta.modalidade === modalidade;
  const infoAtual = info?.[modalidade];
  const usaPremios = tipo === 'backtest' || tipo === 'montecarlo';

  return (
    <PaginaConta usuario={eu}>
      <div data-modalidade={modalidade}>
        <CabecalhoPagina
          rotulo="Administração"
          titulo="Laboratório estatístico"
          descricao="Motores em Python para experimentação e validação. O gerador dos usuários roda no Node; aqui ele é testado e otimizado, e os pesos aprovados voltam para ele."
        />

        <div className="mb-4 flex flex-wrap gap-3">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {LISTA_MODALIDADES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setModalidade(m.id)}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${modalidade === m.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
              >
                {m.nome}
              </button>
            ))}
          </div>
          <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
            {ANALISES.map((a) => (
              <button
                key={a.tipo}
                type="button"
                onClick={() => setTipo(a.tipo)}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${tipo === a.tipo ? 'bg-white text-marca-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
              >
                {a.rotulo}
              </button>
            ))}
          </div>
        </div>

        {erro && <div className="mb-4"><Aviso tipo="erro">{erro}</Aviso></div>}

        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <aside className="space-y-4">
            <form onSubmit={rodar} className="cartao p-5">
              <h2 className="text-sm font-semibold text-slate-900">{analise.rotulo} · {MODALIDADES[modalidade].nome}</h2>
              <p className="mb-4 mt-1 text-xs text-slate-500">{analise.descricao}</p>
              {CAMPOS[tipo].map((campo) =>
                campo.tipo === 'caixa' ? (
                  <label key={campo.chave} className="mb-4 flex items-start gap-2 text-sm text-slate-700">
                    <input type="checkbox" className="mt-0.5" checked={Boolean(parametros[tipo][campo.chave])} onChange={(e) => mudar(campo.chave, e.target.checked)} />
                    <span>
                      {campo.rotulo}
                      {campo.ajuda && <span className="block text-xs text-slate-500">{campo.ajuda}</span>}
                    </span>
                  </label>
                ) : (
                  <label key={campo.chave} className="mb-3 block">
                    <span className="mb-1 block text-xs font-medium text-slate-700">{campo.rotulo}</span>
                    <input
                      type="number"
                      className="campo py-2"
                      min={campo.min}
                      max={campo.max}
                      step={campo.passo ?? 1}
                      required={campo.tipo !== 'opcional'}
                      value={parametros[tipo][campo.chave]}
                      onChange={(e) => mudar(campo.chave, e.target.value === '' ? '' : Number(e.target.value))}
                    />
                    {campo.ajuda && <span className="mt-1 block text-[11px] text-slate-500">{campo.ajuda}</span>}
                  </label>
                )
              )}

              {usaPremios && premios && infoAtual && (
                <fieldset className="mb-4 mt-2">
                  <legend className="mb-1 text-xs font-medium text-slate-700">Prêmios por faixa (aposta de {reais(infoAtual.precoAposta)})</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {infoAtual.faixasPremio.map((faixa) => {
                      const fixo = infoAtual.premiosFixos.includes(faixa);
                      return (
                        <label key={faixa} className="block">
                          <span className="text-[11px] text-slate-500">{faixa} acertos {fixo ? '(fixo)' : '(estimativa)'}</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            className="campo py-1.5"
                            value={premios[modalidade][faixa] ?? 0}
                            onChange={(e) => setPremios({ ...premios, [modalidade]: { ...premios[modalidade], [faixa]: Number(e.target.value) } })}
                          />
                        </label>
                      );
                    })}
                  </div>
                  <span className="mt-1 block text-[11px] text-slate-500">Faixas por rateio variam a cada concurso: ajuste para o cenário que quiser testar.</span>
                </fieldset>
              )}

              <button type="submit" className="botao-primario w-full" disabled={enviando || !info}>
                <FaFlask /> {enviando ? 'Enviando...' : 'Rodar análise'}
              </button>
            </form>

            <GeradorEmProducao modalidade={modalidade} estado={gerador?.produtos[modalidade]} padrao={gerador?.padrao} aoMudar={carregarGerador} />

            <section className="cartao p-5">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">Execuções recentes</h2>
              {tarefas.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhuma ainda. O histórico fica na memória do serviço e some quando ele reinicia.</p>
              ) : (
                <ul className="space-y-1">
                  {tarefas.map((t) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => abrir(t.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition hover:bg-slate-50 ${aberta?.id === t.id ? 'bg-slate-50 ring-1 ring-slate-200' : ''}`}
                      >
                        <span>
                          <span className="font-medium text-slate-800">{ANALISES.find((a) => a.tipo === t.tipo)?.rotulo}</span>
                          <span className="block text-slate-500">{MODALIDADES[t.modalidade].nome} · {new Date(t.criadaEm * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                        </span>
                        <span className={`selo ${t.status === 'erro' ? 'bg-red-50 text-red-700' : t.status === 'concluida' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                          {STATUS[t.status]}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>

          <div className="min-w-0">
            {!mostrarResultado ? (
              <div className="cartao flex h-full min-h-[200px] items-center justify-center p-8 text-center text-sm text-slate-500">
                Escolha os parâmetros e rode a análise. O resultado aparece aqui.
              </div>
            ) : aberta.status === 'erro' ? (
              <Aviso tipo="erro">{aberta.erro}</Aviso>
            ) : aberta.status !== 'concluida' ? (
              <div className="cartao p-6">
                <Carregando texto={`${aberta.mensagem}${aberta.status === 'executando' ? ` · ${duracao(aberta)}` : ''}`} />
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={Math.round(aberta.progresso * 100)} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded-full bg-marca-600 transition-all" style={{ width: `${Math.max(3, aberta.progresso * 100)}%` }} />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {Math.round(aberta.progresso * 100)}% · As análises rodam uma por vez, com prioridade baixa, para não pesar no site. Pode sair desta página: o resultado fica em Execuções recentes.
                </p>
              </div>
            ) : tipo === 'frequencias' ? (
              <ResultadoFrequencias r={aberta.resultado} />
            ) : tipo === 'backtest' ? (
              <ResultadoBacktest r={aberta.resultado} />
            ) : tipo === 'otimizacao' ? (
              <div className="space-y-4">
                <AplicarOtimizacao
                  key={aberta.id}
                  tarefaId={aberta.id}
                  modalidade={modalidade}
                  r={aberta.resultado}
                  emUso={gerador?.produtos[modalidade]?.emUso}
                  aoAplicar={carregarGerador}
                />
                <ResultadoOtimizacao r={aberta.resultado} />
              </div>
            ) : (
              <ResultadoMonteCarlo r={aberta.resultado} />
            )}
          </div>
        </div>
      </div>
    </PaginaConta>
  );
};

export default Laboratorio;
