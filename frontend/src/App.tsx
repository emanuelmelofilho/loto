// frontend/src/App.tsx
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './pages/Layout';
import Login from './pages/Login';
import Cadastro from './pages/Cadastro';
import { obterToken } from './auth';

const SomenteVisitante = ({ children }: { children: React.ReactElement }) =>
  obterToken() ? <Navigate to="/" replace /> : children;

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<SomenteVisitante><Login /></SomenteVisitante>} />
        <Route path="/cadastro" element={<SomenteVisitante><Cadastro /></SomenteVisitante>} />
        <Route path="/*" element={<Layout />} />
      </Routes>
    </Router>
  );
}

export default App;
