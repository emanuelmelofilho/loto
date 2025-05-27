// frontend/src/components/Layout.tsx
import React, { useState } from 'react';
import { Link, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import Desdobramentos from './Desdobramentos';
import Estatisticas from './Estatisticas';
import UploadResultados from './UploadResultados';
import { FaChartBar, FaUpload, FaThList, FaBars } from 'react-icons/fa';
import NotFound from './NotFound';
import { MelhoresCombinacoes } from '../components/MelhoresCombinacoes';


const Layout = () => {
  const navigate = useNavigate();
  const token = localStorage.getItem('token');
  if (!token) return <Navigate to="/login" replace />;

  const [open, setOpen] = useState(true);

  return (
    <div className="flex flex-col h-screen">
      <header className="fixed top-0 left-0 right-0 bg-blue-700 text-white px-6 py-4 z-50 shadow flex items-center justify-between">
        <h1 className="text-xl font-semibold">Sistema Lotofácil</h1>
        <div className="flex items-center gap-3">
          <button className="hover:bg-blue-600 px-3 py-1 rounded">Ajuda</button>
          <button onClick={() => {
            localStorage.removeItem('token');
            navigate('/login');
          }} className="hover:bg-blue-600 px-3 py-1 rounded">Sair</button>
        </div>
      </header>

      <div className="flex flex-1 pt-20 pb-12">
      <nav className={`bg-gray-100 border-r p-4 transition-all duration-300 ${open ? 'w-64' : 'w-16'} overflow-hidden`}>
        <div className="flex items-center justify-between mb-6">
          <h3 className={`text-xl font-bold transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`}>Lotofácil</h3>
          <button onClick={() => setOpen(!open)} className="text-gray-600">
            <FaBars />
          </button>
        </div>
        <ul className="space-y-4">
          <li>
            <Link to="/desdobramentos" className="flex items-center space-x-2 text-blue-700 hover:underline">
              <FaThList />
              {open && <span>Desdobramentos</span>}
            </Link>
          </li>
          <li>
            <Link to="/estatisticas" className="flex items-center space-x-2 text-blue-700 hover:underline">
              <FaChartBar />
              {open && <span>Estatísticas</span>}
            </Link>
          </li>
          <li>
            <Link to="/upload-resultados" className="flex items-center space-x-2 text-blue-700 hover:underline">
              <FaUpload />
              {open && <span>Upload de Resultados</span>}
            </Link>
          </li>
          <li>
            <Link to="/melhores-resultados" className="flex items-center space-x-2 text-blue-700 hover:underline">
              <FaChartBar />
              {open && <span>Melhores Combinações</span>}
            </Link>
          </li>
        </ul>
      </nav>
      <main className="flex-1 p-6 overflow-auto">
        <Routes>
          <Route path="/" element={<Navigate to="/desdobramentos" replace />} />
          <Route path="/desdobramentos" element={<Desdobramentos />} />
          <Route path="/estatisticas" element={<Estatisticas />} />
          <Route path="/upload-resultados" element={<UploadResultados />} />
          <Route path="/melhores-resultados" element={<MelhoresCombinacoes />} />
          
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      </div>

      <footer className="fixed bottom-0 left-0 right-0 bg-gray-800 text-white text-center p-2 text-sm z-50">
        © 2025 - Emanuel Melo
      </footer>
      </div>
  );
};

export default Layout;
