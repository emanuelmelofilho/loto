// frontend/src/pages/Cadastro.tsx
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { FaEnvelopeOpenText, FaExclamationTriangle, FaFlask, FaHandHoldingUsd, FaInfoCircle, FaUserCheck } from 'react-icons/fa';
import CampoFormulario from '../components/CampoFormulario';
import EscolhaProdutos from '../components/EscolhaProdutos';
import TelaAutenticacao from '../components/TelaAutenticacao';
import { Aviso } from '../components/ui';
import { mensagemErro } from '../auth';
import { Planos, usePlanos } from '../assinatura';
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

type TermoProps = {
  termo: Planos['termoCiencia'];
  enviando: boolean;
  aoConfirmar: () => void;
  aoCancelar: () => void;
};

// Um ícone por parágrafo do termo (simulador, jogo consciente, maioridade), na ordem do backend.
const iconesTermo = [FaFlask, FaHandHoldingUsd, FaUserCheck];

// Aparece ao clicar em Cadastrar: o cadastro só é enviado depois do aceite.
// No celular é uma folha que sobe do rodapé; a partir de sm, um diálogo centralizado.
// Vai para o body porque a animação da tela de cadastro (transform) prenderia o fixed à coluna do formulário.
const TermoCiencia = ({ termo, enviando, aoConfirmar, aoCancelar }: TermoProps) => {
  const [ciente, setCiente] = useState(false);
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => e.key === 'Escape' && !enviando && aoCancelar();
    window.addEventListener('keydown', aoTeclar);
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', aoTeclar);
      document.body.style.overflow = overflowAnterior;
    };
  }, [aoCancelar, enviando]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="titulo-termo">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => !enviando && aoCancelar()} />
      <div className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white px-5 pb-6 pt-3 shadow-2xl animate-surgir sm:max-w-md sm:rounded-3xl sm:p-7">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-lg text-amber-600">
            <FaExclamationTriangle />
          </span>
          <div>
            <h2 id="titulo-termo" className="text-lg font-bold leading-tight text-slate-900">Antes de continuar</h2>
            <p className="text-sm text-slate-500">Leia com atenção.</p>
          </div>
        </div>

        <ul className="mt-5 space-y-3">
          {termo.texto.map((paragrafo, i) => {
            const Icone = iconesTermo[i] ?? FaInfoCircle;
            return (
              <li key={paragrafo} className="flex gap-3 text-sm leading-relaxed text-slate-600">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-marca-50 text-[13px] text-marca-600">
                  <Icone />
                </span>
                <span>{paragrafo}</span>
              </li>
            );
          })}
        </ul>

        <label
          className={`mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border-2 p-4 text-sm font-medium transition ${
            ciente ? 'border-marca-500 bg-marca-50 text-slate-900' : 'border-slate-200 text-slate-700 hover:border-slate-300'
          }`}
        >
          <input
            type="checkbox"
            checked={ciente}
            onChange={(e) => setCiente(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-marca-600"
          />
          <span>{termo.declaracao}</span>
        </label>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse sm:gap-3">
          <button type="button" onClick={aoConfirmar} disabled={!ciente || enviando} className="botao-primario w-full py-3 sm:flex-1">
            {enviando ? 'Cadastrando...' : 'Aceitar e cadastrar'}
          </button>
          <button type="button" onClick={aoCancelar} disabled={enviando} className="botao-fantasma w-full py-3 sm:w-auto sm:px-6">
            Voltar
          </button>
        </div>
        {!ciente && <p className="mt-3 text-center text-xs text-slate-400">Marque a caixa acima para continuar.</p>}
      </div>
    </div>,
    document.body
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
  const [mostrarTermo, setMostrarTermo] = useState(false);
  const planos = usePlanos();

  // O formulário só valida e abre o termo; o envio acontece no aceite.
  const handleCadastro = (e: React.FormEvent) => {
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
    if (!planos) {
      setErro('Não foi possível carregar o termo de ciência. Recarregue a página.');
      return;
    }
    setMostrarTermo(true);
  };

  const enviarCadastro = async () => {
    if (!planos) return;
    setEnviando(true);
    try {
      const { data } = await axios.post('/api/auth/cadastro', {
        nome, email, senha, confirmarSenha, produtos, aceiteTermo: planos.termoCiencia.versao,
      });
      // Sem o prazo na resposta, usa o anunciado em /api/planos; nunca deixa a conta virar NaN ("prazo esgotado").
      const minutos = Number(data.minutosParaConfirmar) || planos?.minutosParaConfirmar || 5;
      setAguardando({ email: email.trim().toLowerCase(), expiraEm: Date.now() + minutos * 60 * 1000 });
    } catch (error) {
      setMostrarTermo(false);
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
          Cadastrar
        </button>
        <p className="mt-6 text-sm text-center text-slate-500">
          Já tem conta? <Link to="/login" className="font-semibold text-marca-600 hover:text-marca-700">Entrar</Link>
        </p>
      </form>
      {mostrarTermo && planos && (
        <TermoCiencia
          termo={planos.termoCiencia}
          enviando={enviando}
          aoConfirmar={enviarCadastro}
          aoCancelar={() => setMostrarTermo(false)}
        />
      )}
    </TelaAutenticacao>
  );
};

export default Cadastro;
