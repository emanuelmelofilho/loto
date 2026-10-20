// frontend/src/pages/Cadastro.tsx
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { FaEnvelopeOpenText } from 'react-icons/fa';
import CampoFormulario from '../components/CampoFormulario';
import EscolhaProdutos from '../components/EscolhaProdutos';
import TelaAutenticacao from '../components/TelaAutenticacao';
import { Aviso } from '../components/ui';
import { mensagemErro } from '../auth';
import { usePlanos } from '../assinatura';
import { IdModalidade } from '../modalidades';

const pad2 = (n: number) => String(n).padStart(2, '0');

// Depois do cadastro: lembra que o link expira e mostra quanto tempo falta.
const AguardandoConfirmacao = ({ email, expiraEm }: { email: string; expiraEm: number }) => {
  const [restante, setRestante] = useState(() => Math.max(0, expiraEm - Date.now()));
  useEffect(() => {
    const temporizador = window.setInterval(() => setRestante(Math.max(0, expiraEm - Date.now())), 1000);
    return () => window.clearInterval(temporizador);
  }, [expiraEm]);
  const segundos = Math.ceil(restante / 1000);

  return (
    <TelaAutenticacao titulo="Confirme seu e-mail" subtitulo="Falta só um passo para ativar sua conta.">
      <div className="cartao p-6 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-marca-50 text-2xl text-marca-600">
          <FaEnvelopeOpenText />
        </span>
        <p className="mt-4 text-sm text-slate-600">
          Enviamos um link de confirmação para <b className="text-slate-900">{email}</b>.
        </p>
        {segundos > 0 ? (
          <>
            <p className="mt-4 text-4xl font-bold tabular-nums text-slate-900">
              {pad2(Math.floor(segundos / 60))}:{pad2(segundos % 60)}
            </p>
            <p className="mt-1 text-xs text-slate-500">para confirmar. Depois disso o cadastro e seus dados são apagados.</p>
          </>
        ) : (
          <div className="mt-4">
            <Aviso tipo="erro">O prazo acabou e o cadastro foi apagado. Faça o cadastro de novo.</Aviso>
          </div>
        )}
        <p className="mt-5 text-xs text-slate-400">Não chegou? Veja a caixa de spam.</p>
      </div>
      <p className="mt-6 text-center text-sm text-slate-500">
        Já confirmou? <Link to="/login" className="font-semibold text-marca-600 hover:text-marca-700">Entrar</Link>
      </p>
    </TelaAutenticacao>
  );
};

const Cadastro = () => {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [produtos, setProdutos] = useState<IdModalidade[]>([]);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [aguardando, setAguardando] = useState<{ email: string; expiraEm: number } | null>(null);
  const planos = usePlanos();

  const handleCadastro = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    if (senha !== confirmarSenha) {
      setErro('As senhas não conferem.');
      return;
    }
    if (produtos.length === 0) {
      setErro('Escolha pelo menos um produto.');
      return;
    }

    setEnviando(true);
    try {
      const { data } = await axios.post('/api/auth/cadastro', { nome, email, senha, confirmarSenha, produtos });
      // Sem o prazo na resposta, usa o anunciado em /api/planos; nunca deixa a conta virar NaN ("prazo esgotado").
      const minutos = Number(data.minutosParaConfirmar) || planos?.minutosParaConfirmar || 5;
      setAguardando({ email: email.trim().toLowerCase(), expiraEm: Date.now() + minutos * 60 * 1000 });
    } catch (error) {
      setErro(mensagemErro(error, 'Não foi possível concluir o cadastro.'));
    } finally {
      setEnviando(false);
    }
  };

  if (aguardando) return <AguardandoConfirmacao {...aguardando} />;

  return (
    <TelaAutenticacao titulo="Criar conta" subtitulo="Leva menos de um minuto.">
      <form onSubmit={handleCadastro}>
        <CampoFormulario rotulo="Nome" valor={nome} aoMudar={setNome} autoComplete="name" />
        <CampoFormulario rotulo="E-mail" tipo="email" valor={email} aoMudar={setEmail} autoComplete="email" />
        <CampoFormulario rotulo="Senha" tipo="password" valor={senha} aoMudar={setSenha} autoComplete="new-password" />
        <CampoFormulario rotulo="Confirmar senha" tipo="password" valor={confirmarSenha} aoMudar={setConfirmarSenha} autoComplete="new-password" />
        <p className="-mt-2 mb-5 text-xs text-slate-400">Mínimo de 6 caracteres.</p>
        <div className="mb-5">
          <EscolhaProdutos planos={planos} selecionados={produtos} aoMudar={setProdutos} />
          {planos && (
            <p className="mt-2 text-xs text-slate-400">
              Cada pagamento libera {planos.diasDeAcesso} dias de acesso. Você confirma o e-mail em até{' '}
              {planos.minutosParaConfirmar} minutos e depois faz o pagamento via Pix.
            </p>
          )}
        </div>
        {erro && <div className="mb-4"><Aviso tipo="erro">{erro}</Aviso></div>}
        <button
          type="submit"
          disabled={enviando}
          className="botao-primario w-full py-3"
        >
          {enviando ? 'Cadastrando...' : 'Cadastrar'}
        </button>
        <p className="mt-6 text-sm text-center text-slate-500">
          Já tem conta? <Link to="/login" className="font-semibold text-marca-600 hover:text-marca-700">Entrar</Link>
        </p>
      </form>
    </TelaAutenticacao>
  );
};

export default Cadastro;
