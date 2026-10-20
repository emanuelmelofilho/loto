// frontend/src/pages/SelecaoProduto.tsx
import React from 'react';
import { Link } from 'react-router-dom';
import { FaArrowRight, FaLock } from 'react-icons/fa';
import PaginaConta from '../components/PaginaConta';
import { Aviso } from '../components/ui';
import { acessoAtivoAte, formatarDataHora, temAcesso, useUsuarioAtualizado } from '../assinatura';
import { IdModalidade, LISTA_MODALIDADES, Modalidade, universo } from '../modalidades';

// Dezenas marcadas no volante em miniatura de cada cartão, só como ilustração.
const marcadasExemplo: Record<IdModalidade, number[]> = {
  lotofacil: [1, 3, 4, 7, 9, 10, 12, 13, 16, 18, 19, 21, 22, 24, 25],
  megasena: [5, 18, 27, 33, 46, 58],
  quina: [9, 24, 41, 57, 72],
};

const VolanteMiniatura = ({ modalidade }: { modalidade: Modalidade }) => {
  const marcadas = new Set(marcadasExemplo[modalidade.id]);
  return (
    <div
      className="grid gap-[3px]"
      style={{ gridTemplateColumns: `repeat(${modalidade.colunasVolante}, minmax(0, 1fr))` }}
      aria-hidden
    >
      {universo(modalidade).map((numero) => (
        <span
          key={numero}
          className={`h-2 w-2 rounded-[3px] sm:h-2.5 sm:w-2.5 ${marcadas.has(numero) ? 'bg-white' : 'bg-white/20'}`}
        />
      ))}
    </div>
  );
};

const SelecaoProduto = () => {
  const usuario = useUsuarioAtualizado();
  const algumBloqueado = LISTA_MODALIDADES.some((modalidade) => !temAcesso(usuario, modalidade.id));

  return (
    <PaginaConta usuario={usuario}>
      <div className="mb-10 animate-surgir">
        <p className="rotulo-secao">{usuario ? `Olá, ${usuario.nome.split(' ')[0]}` : 'Bem-vindo'}</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Qual jogo você quer acompanhar?</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-500">
          Cada produto tem seu próprio histórico de resultados, gerador, fechamento e jogos salvos. Dá para trocar a
          qualquer momento pelo menu.
        </p>
      </div>

      {algumBloqueado && !usuario?.admin && (
        <div className="mb-6 animate-surgir">
          <Aviso tipo="info">
            Os produtos com cadeado ainda não foram liberados. Veja o valor e a chave Pix em{' '}
            <Link to="/assinatura" className="font-semibold underline">Assinatura</Link>; o acesso é liberado assim que o
            pagamento for confirmado.
          </Aviso>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {LISTA_MODALIDADES.map((modalidade, indice) => {
          const liberado = temAcesso(usuario, modalidade.id);
          const ate = acessoAtivoAte(usuario, modalidade.id);
          return (
            <Link
              key={modalidade.id}
              to={liberado ? `/${modalidade.id}` : '/assinatura'}
              data-modalidade={modalidade.id}
              className="group cartao flex flex-col overflow-hidden transition duration-200 animate-surgir hover:-translate-y-1 hover:shadow-elevado focus:outline-none focus-visible:ring-4 focus-visible:ring-marca-500/30"
              style={{ animationDelay: `${indice * 70}ms` }}
            >
              <div className={`relative overflow-hidden bg-gradient-to-br from-marca-500 via-marca-600 to-marca-800 p-6 text-white ${liberado ? '' : 'grayscale-[60%]'}`}>
                <div className="absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
                <div className="relative flex items-start justify-between gap-4">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-xl font-extrabold ring-1 ring-white/25 backdrop-blur">
                    {liberado ? modalidade.dezenasPorJogo : <FaLock className="text-lg" />}
                  </span>
                  <VolanteMiniatura modalidade={modalidade} />
                </div>
                <h2 className="relative mt-6 text-2xl font-bold tracking-tight">{modalidade.nome}</h2>
                <p className="relative text-sm text-white/80">
                  {modalidade.dezenasPorJogo} de {modalidade.totalNumeros} dezenas
                </p>
              </div>
              <div className="flex flex-1 flex-col justify-between gap-5 p-6">
                <div>
                  <p className="text-sm text-slate-500">{modalidade.descricao}</p>
                  <p className="mt-3 text-xs font-medium">
                    {usuario?.admin ? (
                      <span className="text-slate-500">Acesso de administrador</span>
                    ) : ate ? (
                      <span className="text-emerald-600">Acesso ativo até {formatarDataHora(ate)}</span>
                    ) : (
                      <span className="text-amber-600">
                        {usuario?.produtosSolicitados.includes(modalidade.id) ? 'Aguardando pagamento' : 'Não contratado'}
                      </span>
                    )}
                  </p>
                </div>
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-marca-600">
                  {liberado ? `Entrar na ${modalidade.nome}` : 'Liberar acesso'}
                  <FaArrowRight className="transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </PaginaConta>
  );
};

export default SelecaoProduto;
