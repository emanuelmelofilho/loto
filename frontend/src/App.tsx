// frontend/src/App.tsx
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './pages/Layout';
import Login from './pages/Login';
import Cadastro from './pages/Cadastro';
import SelecaoProduto from './pages/SelecaoProduto';
import ConfirmarEmail from './pages/ConfirmarEmail';
import Assinatura from './pages/Assinatura';
import Admin from './pages/Admin';
import Laboratorio from './pages/Laboratorio';
import { obterToken } from './auth';

const SomenteVisitante = ({ children }: { children: React.ReactElement }) =>
  obterToken() ? <Navigate to="/" replace /> : children;

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<SomenteVisitante><Login /></SomenteVisitante>} />
        <Route path="/cadastro" element={<SomenteVisitante><Cadastro /></SomenteVisitante>} />
        <Route path="/confirmar-email" element={<ConfirmarEmail />} />
        <Route path="/" element={<SelecaoProduto />} />
        <Route path="/assinatura" element={<Assinatura />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/admin/laboratorio" element={<Laboratorio />} />
        <Route path="/:modalidade/*" element={<Layout />} />
      </Routes>
    </Router>
  );
}

export default App;
