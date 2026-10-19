// frontend/src/pages/NotFound.tsx
import React from 'react';
import { Link } from 'react-router-dom';

const NotFound = () => {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center animate-surgir">
      <p className="bg-gradient-to-br from-blue-500 to-indigo-700 bg-clip-text text-8xl font-extrabold tracking-tight text-transparent">404</p>
      <p className="mt-4 text-xl font-semibold text-slate-900">Página não encontrada</p>
      <p className="mt-1 mb-8 text-sm text-slate-500">O endereço que você tentou acessar não existe.</p>
      <Link to="/" className="botao-primario">
        Voltar para o início
      </Link>
    </div>
  );
};

export default NotFound;
