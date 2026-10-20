// frontend/src/pages/ConfirmarEmail.tsx
import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import TelaAutenticacao from '../components/TelaAutenticacao';
import { Aviso, Carregando } from '../components/ui';
import { iniciarSessao, mensagemErro } from '../auth';

const ConfirmarEmail = () => {
  const [parametros] = useSearchParams();
  const navigate = useNavigate();
  const [erro, setErro] = useState('');
  // O StrictMode roda o efeito duas vezes em dev; o token só pode ser usado uma vez.
  const enviado = useRef(false);

  useEffect(() => {
    if (enviado.current) return;
    enviado.current = true;
    const token = parametros.get('token');
    if (!token) {
      setErro('Link de confirmação incompleto.');
      return;
    }
    axios.post('/api/auth/confirmar', { token })
      .then(({ data }) => {
        iniciarSessao(data.token, data.usuario);
        navigate('/', { replace: true });
      })
      .catch((error) => setErro(mensagemErro(error, 'Não foi possível confirmar o e-mail.')));
  }, [parametros, navigate]);

  return (
    <TelaAutenticacao titulo="Confirmação de e-mail" subtitulo="Ativando sua conta.">
      {erro ? (
        <>
          <Aviso tipo="erro">{erro}</Aviso>
          <Link to="/cadastro" className="botao-primario mt-6 w-full py-3">Fazer cadastro</Link>
        </>
      ) : (
        <Carregando texto="Confirmando seu e-mail..." />
      )}
    </TelaAutenticacao>
  );
};

export default ConfirmarEmail;
