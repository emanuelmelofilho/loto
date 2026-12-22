// frontend/src/components/PaginaConta.tsx
import React from 'react';
import { Link, NavLink, Navigate, useNavigate } from 'react-router-dom';
import { FaSignOutAlt } from 'react-icons/fa';
import { Usuario, encerrarSessao, obterToken } from '../auth';

type Props = { usuario: Usuario | null; children: React.ReactNode };

// Moldura das páginas que não pertencem a um produto: escolha de produto, assinatura e administração.
const PaginaConta = ({ usuario, children }: Props) => {
  const navigate = useNavigate();
  if (!obterToken()) return <Navigate to="/login" replace />;

  const sair = () => {
    encerrarSessao();
    navigate('/login');
  };

  const links = [
    { para: '/', rotulo: 'Produtos' },
    { para: '/assinatura', rotulo: 'Assinatura' },
    ...(usuario?.admin
      ? [
          { para: '/admin', rotulo: 'Administração' },
          { para: '/admin/laboratorio', rotulo: 'Laboratório' },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex h-16 items-center justify-between gap-3 border-b border-slate-200/70 bg-white/80 px-4 backdrop-blur sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-marca-500 to-marca-700 text-sm font-extrabold text-white shadow-elevado">
              S
            </span>
            <span className="hidden text-base font-extrabold tracking-tight text-slate-900 sm:inline">SimuLab</span>
          </Link>
          <nav className="flex gap-1 overflow-x-auto">
            {links.map(({ para, rotulo }) => (
              <NavLink
                key={para}
                to={para}
                end
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    isActive ? 'bg-marca-50 text-marca-700' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                  }`
                }
              >
                {rotulo}
              </NavLink>
            ))}
          </nav>
        </div>
        <button onClick={sair} className="botao-fantasma shrink-0 px-3" title="Sair">
          <FaSignOutAlt />
          <span className="hidden sm:inline">Sair</span>
        </button>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">{children}</main>
    </div>
  );
};

export default PaginaConta;
