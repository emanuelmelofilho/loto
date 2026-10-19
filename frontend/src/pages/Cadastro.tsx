// frontend/src/pages/Cadastro.tsx
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import CampoFormulario from '../components/CampoFormulario';
import TelaAutenticacao from '../components/TelaAutenticacao';
import { Aviso } from '../components/ui';
import { iniciarSessao, mensagemErro } from '../auth';

const Cadastro = () => {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const navigate = useNavigate();

  const handleCadastro = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    if (senha !== confirmarSenha) {
      setErro('As senhas não conferem.');
      return;
    }

    setEnviando(true);
    try {
      const { data } = await axios.post('/api/auth/cadastro', { nome, email, senha, confirmarSenha });
      iniciarSessao(data.token, data.usuario);
      navigate('/', { replace: true });
    } catch (error) {
      setErro(mensagemErro(error, 'Não foi possível concluir o cadastro.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <TelaAutenticacao titulo="Criar conta" subtitulo="Leva menos de um minuto.">
      <form onSubmit={handleCadastro}>
        <CampoFormulario rotulo="Nome" valor={nome} aoMudar={setNome} autoComplete="name" />
        <CampoFormulario rotulo="E-mail" tipo="email" valor={email} aoMudar={setEmail} autoComplete="email" />
        <CampoFormulario rotulo="Senha" tipo="password" valor={senha} aoMudar={setSenha} autoComplete="new-password" />
        <CampoFormulario rotulo="Confirmar senha" tipo="password" valor={confirmarSenha} aoMudar={setConfirmarSenha} autoComplete="new-password" />
        <p className="-mt-2 mb-4 text-xs text-slate-400">Mínimo de 6 caracteres.</p>
        {erro && <div className="mb-4"><Aviso tipo="erro">{erro}</Aviso></div>}
        <button
          type="submit"
          disabled={enviando}
          className="botao-primario w-full py-3"
        >
          {enviando ? 'Cadastrando...' : 'Cadastrar'}
        </button>
        <p className="mt-6 text-sm text-center text-slate-500">
          Já tem conta? <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700">Entrar</Link>
        </p>
      </form>
    </TelaAutenticacao>
  );
};

export default Cadastro;
