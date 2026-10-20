// frontend/src/components/Layout.tsx
import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import Estatisticas from './Estatisticas';
import { FaChartBar, FaBars, FaUserCog, FaMagic, FaHandPointer, FaSignOutAlt, FaQuestionCircle, FaTimes, FaAngleDoubleLeft } from 'react-icons/fa';
import { FaClipboardList, FaExchangeAlt, FaFlask, FaShieldAlt } from 'react-icons/fa';
import NotFound from './NotFound';
import { MelhoresCombinacoes } from '../components/MelhoresCombinacoes';
import JogosFeitos from './JogosFeitos';
import JogoManual from './JogoManual';
import MinhaConta from './MinhaConta';
import Backtest from './Backtest';
import Fechamento from './Fechamento';
import axios from 'axios';
import Celebracao, { EVENTO_CELEBRAR } from '../components/Celebracao';
import { encerrarSessao, obterToken } from '../auth';
import { temAcesso, useUsuarioAtualizado } from '../assinatura';
import { LISTA_MODALIDADES, MODALIDADES, ModalidadeContexto, ehIdModalidade } from '../modalidades';

const CHAVE_CELEBRADOS = 'loto:jogos-celebrados';

const lerCelebrados = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(CHAVE_CELEBRADOS) || '[]'));
  } catch {
    return new Set();
  }
};

const marcarCelebrado = (id) => {
  try {
    localStorage.setItem(CHAVE_CELEBRADOS, JSON.stringify([...lerCelebrados(), id]));
  } catch {
    // sem armazenamento local, a festa pode repetir; não é crítico
  }
};

// Caminhos relativos ao produto: /<modalidade>/<para>.
const itensMenu = [
  { para: 'melhores-resultados', rotulo: 'Análise Geral', icone: FaChartBar },
  { para: 'estatisticas', rotulo: 'Gerador Automático', icone: FaMagic },
  { para: 'jogo-manual', rotulo: 'Jogo Manual', icone: FaHandPointer },
  { para: 'fechamento', rotulo: 'Fechamento', icone: FaShieldAlt },
  { para: 'backtest', rotulo: 'Backtest', icone: FaFlask },
  { para: 'jogos-feitos', rotulo: 'Jogos Feitos', icone: FaClipboardList },
  { para: 'minha-conta', rotulo: 'Meus Dados', icone: FaUserCog },
];

const Marca = ({ modalidade, compacta = false }) => (
  <Link to={`/${modalidade.id}`} className="flex items-center gap-2.5">
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-marca-500 to-marca-700 text-sm font-extrabold text-white shadow-elevado">
      {modalidade.dezenasPorJogo}
    </span>
    {!compacta && (
      <span className="leading-tight">
        <span className="block text-base font-extrabold tracking-tight text-slate-900">SimuLab</span>
        <span className="block text-[11px] font-medium text-slate-500">{modalidade.nome} inteligente</span>
      </span>
    )}
  </Link>
);

// Cada atalho leva para a mesma página no outro produto, já com a cor dele.
const SeletorProduto = ({ atual, subpagina }) => (
  <div className="inline-flex rounded-xl bg-slate-100 p-1">
    {LISTA_MODALIDADES.map((modalidade) => (
      <Link
        key={modalidade.id}
        to={`/${modalidade.id}/${subpagina}`}
        data-modalidade={modalidade.id}
        aria-current={modalidade.id === atual ? 'page' : undefined}
        className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
          modalidade.id === atual ? 'bg-marca-600 text-white shadow-sm' : 'text-slate-500 hover:bg-white hover:text-marca-700'
        }`}
      >
        <span className={`h-2 w-2 rounded-full ${modalidade.id === atual ? 'bg-white' : 'bg-marca-600'}`} />
        {modalidade.nome}
      </Link>
    ))}
  </div>
);

const Layout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { modalidade: idModalidade } = useParams();
  const modalidade = MODALIDADES[idModalidade];
  const [open, setOpen] = useState(true);
  const [menuMobile, setMenuMobile] = useState(false);
  const usuario = useUsuarioAtualizado();

  useEffect(() => setMenuMobile(false), [location.pathname]);

  const [celebracao, setCelebracao] = useState(null);

  // Confere os jogos acompanhados e comemora cada jogo de 15 pontos uma única vez.
  useEffect(() => {
    if (!obterToken()) return;
    axios.get('/api/jogos-acompanhados')
      .then(({ data }) => {
        const celebrados = lerCelebrados();
        const vencedor = (data.jogos || []).find(
          (jogo) => jogo.acertos === modalidade?.dezenasPorJogo && !celebrados.has(jogo.id)
        );
        if (!vencedor) return;
        marcarCelebrado(vencedor.id);
        setCelebracao({ concurso: vencedor.concursoAlvo, combinacao: vencedor.combinacao });
      })
      .catch(() => undefined);
  }, [location.pathname]);

  useEffect(() => {
    const aoCelebrar = (e) => setCelebracao(e.detail || {});
    window.addEventListener(EVENTO_CELEBRAR, aoCelebrar);
    return () => window.removeEventListener(EVENTO_CELEBRAR, aoCelebrar);
  }, []);

  const fecharCelebracao = useCallback(() => setCelebracao(null), []);

  if (!obterToken()) return <Navigate to="/login" replace />;
  if (!ehIdModalidade(idModalidade)) return <Navigate to="/" replace />;
  // `admin` ausente = sessão antiga ainda sem resposta do servidor; nesse caso a API barra se for preciso.
  if (usuario?.admin === false && !temAcesso(usuario, idModalidade)) return <Navigate to="/" replace />;

  const base = `/${modalidade.id}/`;
  const subpagina = location.pathname.slice(base.length);

  const sair = () => {
    encerrarSessao();
    navigate('/login');
  };

  const menu = (compacto) => (
    <ul className="space-y-1">
      {itensMenu.map(({ para, rotulo, icone: Icone }) => (
        <li key={para}>
          <NavLink
            to={base + para}
            title={compacto ? rotulo : undefined}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-marca-600 text-white shadow-elevado'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              } ${compacto ? 'justify-center' : ''}`
            }
          >
            <Icone className="shrink-0 text-[15px]" />
            {!compacto && <span className="truncate">{rotulo}</span>}
          </NavLink>
        </li>
      ))}
    </ul>
  );

  const trocarProduto = (compacto) => (
    <Link
      to="/"
      title={compacto ? 'Trocar produto' : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 ${compacto ? 'justify-center' : ''}`}
    >
      <FaExchangeAlt className="shrink-0 text-[15px]" />
      {!compacto && <span>Trocar produto</span>}
    </Link>
  );

  return (
    <ModalidadeContexto.Provider value={modalidade}>
      <div className="min-h-screen bg-slate-50" data-modalidade={modalidade.id}>
        {celebracao && (
          <Celebracao
            key={JSON.stringify(celebracao)}
            concurso={celebracao.concurso}
            combinacao={celebracao.combinacao}
            aoFechar={fecharCelebracao}
          />
        )}
        {/* Sidebar desktop */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-slate-200/70 bg-white/90 backdrop-blur transition-all duration-300 lg:flex ${
            open ? 'w-64' : 'w-[76px]'
          }`}
        >
          <div className={`flex h-16 items-center px-4 ${open ? 'justify-between' : 'justify-center'}`}>
            <Marca modalidade={modalidade} compacta={!open} />
          </div>
          <nav className="flex-1 px-3 py-4">
            {open && <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Menu</p>}
            {menu(!open)}
          </nav>
          <div className="space-y-1 border-t border-slate-100 p-3">
            {trocarProduto(!open)}
            <button
              onClick={() => setOpen(!open)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-800 ${open ? '' : 'justify-center'}`}
              title={open ? 'Recolher menu' : 'Expandir menu'}
            >
              <FaAngleDoubleLeft className={`transition-transform ${open ? '' : 'rotate-180'}`} />
              {open && <span>Recolher</span>}
            </button>
          </div>
        </aside>

        {/* Gaveta mobile */}
        {menuMobile && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setMenuMobile(false)} />
            <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-white p-4 shadow-2xl animate-surgir">
              <div className="mb-6 flex items-center justify-between">
                <Marca modalidade={modalidade} />
                <button onClick={() => setMenuMobile(false)} className="botao-fantasma px-2.5" aria-label="Fechar menu">
                  <FaTimes />
                </button>
              </div>
              {menu(false)}
              <div className="mt-auto border-t border-slate-100 pt-3">{trocarProduto(false)}</div>
            </aside>
          </div>
        )}

        <div className={`flex min-h-screen flex-col transition-all duration-300 ${open ? 'lg:pl-64' : 'lg:pl-[76px]'}`}>
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/70 bg-white/80 px-4 backdrop-blur sm:px-6">
            <div className="flex items-center gap-3">
              <button onClick={() => setMenuMobile(true)} className="botao-fantasma px-2.5 lg:hidden" aria-label="Abrir menu">
                <FaBars />
              </button>
              <div className="lg:hidden"><Marca modalidade={modalidade} compacta /></div>
              <p className="hidden text-sm text-slate-500 xl:block">
                {itensMenu.find((item) => subpagina.startsWith(item.para))?.rotulo || 'Início'}
              </p>
              <div className="hidden md:block"><SeletorProduto atual={modalidade.id} subpagina={subpagina} /></div>
            </div>
            <div className="flex items-center gap-1 sm:gap-2">
              <button className="botao-fantasma px-3" title="Ajuda">
                <FaQuestionCircle />
                <span className="hidden sm:inline">Ajuda</span>
              </button>
              {usuario && (
                <Link
                  to={`${base}minha-conta`}
                  className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-slate-100"
                  title={usuario.email}
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-marca-500 to-marca-700 text-sm font-bold text-white">
                    {usuario.nome.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="hidden text-sm font-medium text-slate-700 sm:inline">
                    Olá, {usuario.nome.split(' ')[0]}
                  </span>
                </Link>
              )}
              <button onClick={sair} className="botao-fantasma px-3" title="Sair">
                <FaSignOutAlt />
                <span className="hidden sm:inline">Sair</span>
              </button>
            </div>
          </header>

          {/* A chave remonta as páginas ao trocar de produto, para buscarem os dados do novo. */}
          <main key={modalidade.id} className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6 lg:p-8">
            <Routes>
              <Route index element={<Navigate to={`${base}melhores-resultados`} replace />} />
              <Route path="melhores-resultados" element={<MelhoresCombinacoes />} />
              <Route path="estatisticas" element={<Estatisticas />} />
              <Route path="jogo-manual" element={<JogoManual />} />
              <Route path="fechamento" element={<Fechamento />} />
              <Route path="backtest" element={<Backtest />} />
              <Route path="jogos-feitos" element={<JogosFeitos />} />
              <Route path="minha-conta" element={<MinhaConta />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </main>

          <footer className="px-6 py-4 text-center text-xs text-slate-400">
            © {new Date().getFullYear()} · SimuLab
          </footer>
        </div>
      </div>
    </ModalidadeContexto.Provider>
  );
};

export default Layout;
