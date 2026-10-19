// frontend/src/components/Layout.tsx
import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Estatisticas from './Estatisticas';
import { FaChartBar, FaBars, FaUserCog, FaMagic, FaHandPointer, FaSignOutAlt, FaQuestionCircle, FaTimes, FaAngleDoubleLeft } from 'react-icons/fa';
import { FaClipboardList, FaFlask, FaShieldAlt } from 'react-icons/fa';
import NotFound from './NotFound';
import { MelhoresCombinacoes } from '../components/MelhoresCombinacoes';
import JogosFeitos from './JogosFeitos';
import JogoManual from './JogoManual';
import MinhaConta from './MinhaConta';
import Backtest from './Backtest';
import Fechamento from './Fechamento';
import axios from 'axios';
import Celebracao, { EVENTO_CELEBRAR } from '../components/Celebracao';
import { EVENTO_USUARIO_ATUALIZADO, encerrarSessao, obterToken, obterUsuario } from '../auth';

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

const itensMenu = [
  { para: '/melhores-resultados', rotulo: 'Análise Geral', icone: FaChartBar },
  { para: '/estatisticas', rotulo: 'Gerador Automático', icone: FaMagic },
  { para: '/jogo-manual', rotulo: 'Jogo Manual', icone: FaHandPointer },
  { para: '/fechamento', rotulo: 'Fechamento', icone: FaShieldAlt },
  { para: '/backtest', rotulo: 'Backtest', icone: FaFlask },
  { para: '/jogos-feitos', rotulo: 'Jogos Feitos', icone: FaClipboardList },
  { para: '/minha-conta', rotulo: 'Meus Dados', icone: FaUserCog },
];

const Marca = ({ compacta = false }) => (
  <Link to="/" className="flex items-center gap-2.5">
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-sm font-extrabold text-white shadow-elevado">
      15
    </span>
    {!compacta && (
      <span className="leading-tight">
        <span className="block text-base font-extrabold tracking-tight text-slate-900">APPYAH</span>
        <span className="block text-[11px] font-medium text-slate-500">Lotofácil inteligente</span>
      </span>
    )}
  </Link>
);

const Layout = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(true);
  const [menuMobile, setMenuMobile] = useState(false);
  const [usuario, setUsuario] = useState(obterUsuario);

  useEffect(() => {
    const atualizar = () => setUsuario(obterUsuario());
    window.addEventListener(EVENTO_USUARIO_ATUALIZADO, atualizar);
    return () => window.removeEventListener(EVENTO_USUARIO_ATUALIZADO, atualizar);
  }, []);

  useEffect(() => setMenuMobile(false), [location.pathname]);

  const [celebracao, setCelebracao] = useState(null);

  // Confere os jogos acompanhados e comemora cada jogo de 15 pontos uma única vez.
  useEffect(() => {
    if (!obterToken()) return;
    axios.get('/api/jogos-acompanhados')
      .then(({ data }) => {
        const celebrados = lerCelebrados();
        const vencedor = (data.jogos || []).find((jogo) => jogo.acertos === 15 && !celebrados.has(jogo.id));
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

  const sair = () => {
    encerrarSessao();
    navigate('/login');
  };

  const menu = (compacto) => (
    <ul className="space-y-1">
      {itensMenu.map(({ para, rotulo, icone: Icone }) => (
        <li key={para}>
          <NavLink
            to={para}
            title={compacto ? rotulo : undefined}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-blue-600 text-white shadow-elevado'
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

  return (
    <div className="min-h-screen bg-slate-50">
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
          <Marca compacta={!open} />
        </div>
        <nav className="flex-1 px-3 py-4">
          {open && <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">Menu</p>}
          {menu(!open)}
        </nav>
        <div className="border-t border-slate-100 p-3">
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
              <Marca />
              <button onClick={() => setMenuMobile(false)} className="botao-fantasma px-2.5" aria-label="Fechar menu">
                <FaTimes />
              </button>
            </div>
            {menu(false)}
          </aside>
        </div>
      )}

      <div className={`flex min-h-screen flex-col transition-all duration-300 ${open ? 'lg:pl-64' : 'lg:pl-[76px]'}`}>
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/70 bg-white/80 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button onClick={() => setMenuMobile(true)} className="botao-fantasma px-2.5 lg:hidden" aria-label="Abrir menu">
              <FaBars />
            </button>
            <div className="lg:hidden"><Marca compacta /></div>
            <p className="hidden text-sm text-slate-500 lg:block">
              {itensMenu.find((item) => location.pathname.startsWith(item.para))?.rotulo || 'Início'}
            </p>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <button className="botao-fantasma px-3" title="Ajuda">
              <FaQuestionCircle />
              <span className="hidden sm:inline">Ajuda</span>
            </button>
            {usuario && (
              <Link
                to="/minha-conta"
                className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-slate-100"
                title={usuario.email}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-sm font-bold text-white">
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

        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6 lg:p-8">
          <Routes>
            <Route path="/" element={<Navigate to="/melhores-resultados" replace />} />
            <Route path="/melhores-resultados" element={<MelhoresCombinacoes />} />
            <Route path="/estatisticas" element={<Estatisticas />} />
            <Route path="/jogo-manual" element={<JogoManual />} />
            <Route path="/fechamento" element={<Fechamento />} />
            <Route path="/backtest" element={<Backtest />} />
            <Route path="/jogos-feitos" element={<JogosFeitos />} />
            <Route path="/minha-conta" element={<MinhaConta />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>

        <footer className="px-6 py-4 text-center text-xs text-slate-400">
          © {new Date().getFullYear()} · Emanuel Melo · APPYAH
        </footer>
      </div>
    </div>
  );
};

export default Layout;
