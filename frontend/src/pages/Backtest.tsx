// frontend/src/pages/Backtest.tsx
import React, { useState } from 'react';
import axios from 'axios';
import { FaFlask } from 'react-icons/fa';
import { mensagemErro } from '../auth';
import { Aviso, CabecalhoPagina, Carregando, Indicador } from '../components/ui';
import { useModalidade } from '../modalidades';

type Desempenho = {
  distribuicao: Record<number, number>;
  mediaAcertos: number;
  premiados: number;
  melhorAcerto: number;
};

type ResultadoBacktest = {
  concursosAvaliados: number;
  primeiroConcurso: number;
  ultimoConcurso: number;
  jogosPorConcurso: number;
  totalJogos: number;
  gerador: Desempenho;
  aleatorio: Desempenho;
  teorico: { mediaAcertos: number; esperado: Record<number, number> };
  comparacao: { diferencaMedia: number; zScore: number; significativo: boolean; veredito: string };
  porConcurso: { concurso: number; melhorGerador: number; melhorAleatorio: number }[];
};

const Backtest: React.FC = () => {
  const { dezenasPorJogo, faixasPremio } = useModalidade();
  const menorFaixa = faixasPremio[0];
  // Da pontuação máxima até duas abaixo da menor premiada (15 a 9 na Lotofácil).
  const FAIXAS = Array.from(
    { length: dezenasPorJogo - Math.max(0, menorFaixa - 2) + 1 },
    (_, i) => dezenasPorJogo - i
  );
  const [concursos, setConcursos] = useState(200);
  const [jogos, setJogos] = useState(10);
  const [resultado, setResultado] = useState<ResultadoBacktest | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const executar = async () => {
    setCarregando(true);
    setErro(null);
    try {
      const { data } = await axios.get('/api/backtest', { params: { concursos, jogos } });
      setResultado(data);
    } catch (e) {
      setErro(mensagemErro(e, 'Não foi possível rodar o backtest.'));
    } finally {
      setCarregando(false);
    }
  };

  const confronto = resultado?.porConcurso.reduce(
    (total, { melhorGerador, melhorAleatorio }) => ({
      vitorias: total.vitorias + Number(melhorGerador > melhorAleatorio),
      empates: total.empates + Number(melhorGerador === melhorAleatorio),
      derrotas: total.derrotas + Number(melhorGerador < melhorAleatorio),
    }),
    { vitorias: 0, empates: 0, derrotas: 0 }
  );

  return (
    <div>
      <CabecalhoPagina
        rotulo="Teste no histórico"
        titulo="Backtest do gerador"
        descricao="Roda o gerador em concursos passados, usando só os resultados anteriores a cada um, e compara com a mesma quantidade de jogos aleatórios."
        acoes={
          <>
            <select className="campo w-auto" value={concursos} onChange={(e) => setConcursos(Number(e.target.value))}>
              {[50, 100, 200, 500].map((valor) => <option key={valor} value={valor}>Últimos {valor} concursos</option>)}
            </select>
            <select className="campo w-auto" value={jogos} onChange={(e) => setJogos(Number(e.target.value))}>
              {[1, 5, 10, 20].map((valor) => <option key={valor} value={valor}>{valor} jogo(s) por concurso</option>)}
            </select>
            <button className="botao-primario" onClick={executar} disabled={carregando}>
              <FaFlask className={carregando ? 'animate-pulse' : ''} /> {carregando ? 'Rodando...' : 'Rodar backtest'}
            </button>
          </>
        }
      />

      {erro && <div className="mb-5"><Aviso tipo="erro">{erro}</Aviso></div>}
      {carregando && <div className="mb-5"><Carregando texto="Simulando o gerador concurso a concurso (pode levar alguns segundos)..." /></div>}

      {resultado && confronto && (
        <div className="space-y-6 animate-surgir">
          <p className="text-sm text-slate-500">
            Concursos <b className="text-slate-700">{resultado.primeiroConcurso}</b> a{' '}
            <b className="text-slate-700">{resultado.ultimoConcurso}</b> · {resultado.totalJogos.toLocaleString('pt-BR')} jogos de cada lado.
          </p>

          <Aviso tipo={resultado.comparacao.significativo && resultado.comparacao.zScore > 0 ? 'sucesso' : 'info'}>
            <b>{resultado.comparacao.veredito}</b>{' '}
            (diferença média de {resultado.comparacao.diferencaMedia.toFixed(3)} acerto por jogo, z = {resultado.comparacao.zScore}.
            Abaixo de 2 em módulo, a diferença cabe na variação normal do acaso.)
          </Aviso>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Indicador titulo="Média do gerador" valor={resultado.gerador.mediaAcertos.toFixed(3)} detalhe="acertos por jogo" tom="violeta" />
            <Indicador titulo="Média aleatória" valor={resultado.aleatorio.mediaAcertos.toFixed(3)} detalhe={`teórico: ${resultado.teorico.mediaAcertos.toFixed(3)}`} tom="cinza" />
            <Indicador
              titulo="Melhor jogo por concurso"
              valor={`${confronto.vitorias} × ${confronto.derrotas}`}
              detalhe={`gerador × aleatório · ${confronto.empates} empates`}
              tom="azul"
            />
          </div>

          <section className="cartao overflow-x-auto p-5">
            <h2 className="mb-1 font-semibold text-slate-900">Distribuição de acertos</h2>
            <p className="mb-4 text-xs text-slate-500">Quantos jogos fizeram cada pontuação. "Esperado" é a conta exata da probabilidade.</p>
            <table className="w-full min-w-[420px] text-sm tabular-nums">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-2 pr-4">Pontos</th>
                  <th className="py-2 pr-4 text-right">Gerador</th>
                  <th className="py-2 pr-4 text-right">Aleatório</th>
                  <th className="py-2 text-right">Esperado</th>
                </tr>
              </thead>
              <tbody>
                {FAIXAS.map((pontos) => (
                  <tr key={pontos} className={`border-b border-slate-50 ${pontos >= menorFaixa ? 'font-medium text-slate-900' : 'text-slate-500'}`}>
                    <td className="py-2 pr-4">{pontos}</td>
                    <td className="py-2 pr-4 text-right">{resultado.gerador.distribuicao[pontos] ?? 0}</td>
                    <td className="py-2 pr-4 text-right">{resultado.aleatorio.distribuicao[pontos] ?? 0}</td>
                    <td className="py-2 text-right">{(resultado.teorico.esperado[pontos] ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</td>
                  </tr>
                ))}
                <tr className="font-semibold text-slate-900">
                  <td className="pt-3 pr-4">Premiados ({menorFaixa}+)</td>
                  <td className="pt-3 pr-4 text-right">{resultado.gerador.premiados}</td>
                  <td className="pt-3 pr-4 text-right">{resultado.aleatorio.premiados}</td>
                  <td className="pt-3 text-right">
                    {faixasPremio
                      .reduce((total, pontos) => total + (resultado.teorico.esperado[pontos] ?? 0), 0)
                      .toLocaleString('pt-BR', { maximumFractionDigits: 1 })}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>
      )}

      {!resultado && !carregando && (
        <div className="cartao flex flex-col items-center justify-center gap-3 p-12 text-center animate-surgir">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-marca-50 text-2xl text-marca-600">
            <FaFlask />
          </span>
          <h2 className="text-lg font-semibold text-slate-900">Seu gerador funciona melhor que o acaso?</h2>
          <p className="max-w-md text-sm text-slate-500">
            Escolha o período e clique em <b>Rodar backtest</b>. Se a média do gerador não se afastar da aleatória de forma
            consistente, os filtros não estão trazendo vantagem real.
          </p>
        </div>
      )}
    </div>
  );
};

export default Backtest;
