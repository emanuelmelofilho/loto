// frontend/src/pages/Login.tsx
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import CampoFormulario from '../components/CampoFormulario';
import TelaAutenticacao from '../components/TelaAutenticacao';
import { Aviso } from '../components/ui';
import { iniciarSessao, mensagemErro } from '../auth';

const Login = () => {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      const { data } = await axios.post('/api/auth/login', { email, senha });
      iniciarSessao(data.token, data.usuario);
      navigate('/', { replace: true });
    } catch (error) {
      setErro(mensagemErro(error, 'Não foi possível entrar. Tente novamente.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <TelaAutenticacao titulo="Bem-vindo de volta" subtitulo="Entre para ver seus jogos e análises.">
      <form onSubmit={handleLogin}>
        <CampoFormulario rotulo="E-mail" tipo="email" valor={email} aoMudar={setEmail} autoComplete="email" />
        <CampoFormulario rotulo="Senha" tipo="password" valor={senha} aoMudar={setSenha} autoComplete="current-password" />
        {erro && <div className="mb-4"><Aviso tipo="erro">{erro}</Aviso></div>}
        <button
          type="submit"
          disabled={enviando}
          className="botao-primario w-full py-3"
        >
          {enviando ? 'Entrando...' : 'Entrar'}
        </button>
        <p className="mt-6 text-sm text-center text-slate-500">
          Não tem conta? <Link to="/cadastro" className="font-semibold text-marca-600 hover:text-marca-700">Cadastre-se</Link>
        </p>
      </form>
    </TelaAutenticacao>
  );
};

export default Login;
