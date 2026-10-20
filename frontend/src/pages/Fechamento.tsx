// frontend/src/pages/Fechamento.tsx
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { FaEraser, FaSave, FaShieldAlt } from 'react-icons/fa';
import { mensagemErro } from '../auth';
import { Aviso, Bola, CabecalhoPagina, Carregando, Indicador, pad2 } from '../components/ui';
import Volante from '../components/Volante';
import { useModalidade } from '../modalidades';

type ResultadoFechamento = {
  dezenas: number[];
  condicao: number;
  garantia: number;
  totalJogos: number;
  desdobramentoCompleto: number;
  probabilidadeCondicao: number;
  jogos: number[][];
};

const formatarChance = (p: number) => `1 em ${Math.round(1 / p).toLocaleString('pt-BR')}`;

const Fechamento: React.FC = () => {
  const modalidade = useModalidade();
  const { dezenasPorJogo, faixasPremio } = modalidade;
  const { minDezenas: MIN_DEZENAS, maxDezenas: MAX_DEZENAS } = modalidade.fechamento;
  const [selecionadas, setSelecionadas] = useState<number[]>([]);
  // Padrão: garantir a segunda maior faixa (14 na Lotofácil) se todas as sorteadas estiverem nas dezenas.
  const [garantia, setGarantia] = useState(faixasPremio[faixasPremio.length - 2]);
  const [condicao, setCondicao] = useState(dezenasPorJogo);
  const [resultado, setResultado] = useState<ResultadoFechamento | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [concursoBase, setConcursoBase] = useState<number | null>(null);
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro' | 'info'; texto: string } | null>(null);

  useEffect(() => {
    axios.get('/api/concursos/ultimo')
      .then(({ data }) => setConcursoBase(data.ultimo.concurso))
      .catch(() => undefined);
  }, []);

  const quantidadeValida = selecionadas.length >= MIN_DEZENAS && selecionadas.length <= MAX_DEZENAS;

  const alternar = (numero: number) => {
    setMensagem(null);
    setResultado(null);
    setSelecionadas((atuais) => {
      if (atuais.includes(numero)) return atuais.filter((n) => n !== numero);
      if (atuais.length >= MAX_DEZENAS) return atuais;
      return [...atuais, numero].sort((a, b) => a - b);
    });
  };

  const alterarGarantia = (valor: number) => {
    setGarantia(valor);
    setCondicao((atual) => Math.max(atual, valor));
    setResultado(null);
  };

  const calcular = async () => {
    setCalculando(true);
    setMensagem(null);
    try {
      const { data } = await axios.post('/api/fechamento', { dezenas: selecionadas, condicao, garantia });
      setResultado(data);
    } catch (erro) {
      setResultado(null);
      setMensagem({ tipo: 'erro', texto: mensagemErro(erro, 'Não foi possível calcular o fechamento.') });
    } finally {
      setCalculando(false);
    }
  };

  const salvar = async () => {
    if (!resultado || !concursoBase) return;
    setSalvando(true);
    setMensagem(null);
    try {
      const { data } = await axios.post('/api/jogos-acompanhados', {
        combinacoes: resultado.jogos,
        concursoBase,
        origem: 'fechamento',
      });
      setMensagem({
        tipo: 'sucesso',
        texto: `${data.novos?.length ?? resultado.jogos.length} jogo(s) salvo(s) para acompanhar o concurso ${concursoBase + 1}.`,
      });
    } catch (erro) {
      setMensagem({ tipo: 'erro', texto: mensagemErro(erro, 'Não foi possível salvar os jogos.') });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div>
      <CabecalhoPagina
        rotulo="Desdobramento com garantia"
        titulo="Fechamento"
        descricao={`Escolha de ${MIN_DEZENAS} a ${MAX_DEZENAS} dezenas e uma garantia. O sistema monta o menor conjunto de jogos que encontrar que assegura a pontuação, se a condição for atendida.`}
      />

      {mensagem && <div className="mb-5 animate-surgir"><Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso></div>}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="cartao p-5 sm:p-6 animate-surgir">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900">Suas dezenas</h2>
              <p className="text-xs text-slate-500">Marque de {MIN_DEZENAS} a {MAX_DEZENAS} dezenas.</p>
            </div>
            <button
              type="button"
              onClick={() => { setSelecionadas([]); setResultado(null); }}
              disabled={!selecionadas.length}
              className="botao-fantasma"
            >
              <FaEraser /> Limpar
            </button>
          </div>

          <Volante marcadas={selecionadas} limite={MAX_DEZENAS} aoAlternar={alternar} cor="ambar" />
          <p className="mx-auto mt-4 max-w-md text-sm text-slate-600">
            <b>{selecionadas.length}</b> dezenas marcadas
            {!quantidadeValida && selecionadas.length > 0 && (
              <span className="text-slate-400"> · precisa de {MIN_DEZENAS} a {MAX_DEZENAS}</span>
            )}
          </p>
        </section>

        <aside className="space-y-6">
          <section className="cartao p-5 animate-surgir">
            <h2 className="font-semibold text-slate-900">Garantia</h2>
            <p className="mb-4 text-xs text-slate-500">O que você quer garantir e em qual situação.</p>
            <label className="mb-1 block text-sm font-medium text-slate-700">Garantir pelo menos</label>
            <select className="campo mb-4" value={garantia} onChange={(e) => alterarGarantia(Number(e.target.value))}>
              {faixasPremio.map((valor) => <option key={valor} value={valor}>{valor} pontos</option>)}
            </select>
            <label className="mb-1 block text-sm font-medium text-slate-700">Se acertar dentro das minhas dezenas</label>
            <select className="campo" value={condicao} onChange={(e) => { setCondicao(Number(e.target.value)); setResultado(null); }}>
              {Array.from({ length: dezenasPorJogo + 1 - garantia }, (_, i) => garantia + i).map((valor) => (
                <option key={valor} value={valor}>{valor} das {dezenasPorJogo} sorteadas</option>
              ))}
            </select>
            <button type="button" onClick={calcular} disabled={!quantidadeValida || calculando} className="botao-primario mt-5 w-full py-3">
              <FaShieldAlt /> {calculando ? 'Calculando...' : 'Montar fechamento'}
            </button>
            {calculando && <div className="mt-3"><Carregando texto="Procurando o menor conjunto de jogos..." /></div>}
          </section>

          <Aviso tipo="info">
            O fechamento não aumenta a chance de as suas dezenas saírem. Ele garante que, <b>se</b> saírem, a pontuação
            não se perde na forma como os jogos foram distribuídos.
          </Aviso>
        </aside>
      </div>

      {resultado && (
        <section className="mt-8 animate-surgir">
          <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Indicador titulo="Jogos no fechamento" valor={resultado.totalJogos} detalhe={`O desdobramento completo teria ${resultado.desdobramentoCompleto.toLocaleString('pt-BR')}`} tom="ambar" />
            <Indicador
              titulo="Chance da condição"
              valor={formatarChance(resultado.probabilidadeCondicao)}
              detalhe={`de pelo menos ${resultado.condicao} das sorteadas estarem nas suas ${resultado.dezenas.length}`}
              tom="azul"
            />
            <Indicador titulo="Garantia" valor={`${resultado.garantia} pts`} detalhe="em pelo menos um jogo, se a condição ocorrer" tom="verde" />
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold text-slate-900">Jogos</h2>
            <button type="button" onClick={salvar} disabled={salvando || !concursoBase} className="botao-primario">
              <FaSave /> {salvando ? 'Salvando...' : `Acompanhar todos no concurso ${concursoBase ? concursoBase + 1 : ''}`}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {resultado.jogos.map((jogo, idx) => (
              <article key={jogo.join('-')} className="cartao p-5">
                <p className="mb-3 text-sm font-semibold text-slate-900">Jogo {pad2(idx + 1)}</p>
                <div className="flex flex-wrap gap-2">
                  {jogo.map((n) => <Bola key={n} numero={n} tamanho="sm" variante="destaque" />)}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default Fechamento;
