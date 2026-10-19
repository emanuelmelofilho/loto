// frontend/src/pages/MinhaConta.tsx
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import CampoFormulario from '../components/CampoFormulario';
import { mensagemErro, salvarUsuario } from '../auth';
import { Aviso, CabecalhoPagina, Carregando } from '../components/ui';

const MinhaConta = () => {
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarNovaSenha, setConfirmarNovaSenha] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);

  useEffect(() => {
    axios.get('/api/usuarios/me')
      .then(({ data }) => {
        setNome(data.usuario.nome);
        setEmail(data.usuario.email);
      })
      .catch((error) => setMensagem({ tipo: 'erro', texto: mensagemErro(error, 'Não foi possível carregar seus dados.') }))
      .finally(() => setCarregando(false));
  }, []);

  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setMensagem(null);
    if (novaSenha !== confirmarNovaSenha) {
      setMensagem({ tipo: 'erro', texto: 'A nova senha e a confirmação não conferem.' });
      return;
    }

    setEnviando(true);
    try {
      const { data } = await axios.put('/api/usuarios/me', { nome, email, senhaAtual, novaSenha, confirmarNovaSenha });
      salvarUsuario(data.usuario);
      setNome(data.usuario.nome);
      setEmail(data.usuario.email);
      setSenhaAtual('');
      setNovaSenha('');
      setConfirmarNovaSenha('');
      setMensagem({ tipo: 'sucesso', texto: data.message });
    } catch (error) {
      setMensagem({ tipo: 'erro', texto: mensagemErro(error, 'Não foi possível salvar as alterações.') });
    } finally {
      setEnviando(false);
    }
  };

  if (carregando) return <Carregando texto="Carregando seus dados..." />;

  return (
    <div className="max-w-xl mx-auto">
      <CabecalhoPagina rotulo="Conta" titulo="Meus Dados" descricao="Para salvar qualquer alteração, confirme sua senha atual." />

      <form onSubmit={handleSalvar} className="cartao p-6 sm:p-8 animate-surgir">
        <CampoFormulario rotulo="Nome" valor={nome} aoMudar={setNome} autoComplete="name" />
        <CampoFormulario rotulo="E-mail" tipo="email" valor={email} aoMudar={setEmail} autoComplete="email" />

        <fieldset className="border-t border-slate-100 pt-5 mt-2">
          <legend className="text-sm font-semibold text-slate-900 pr-2">Alterar senha (opcional)</legend>
          <CampoFormulario rotulo="Nova senha" tipo="password" valor={novaSenha} aoMudar={setNovaSenha} autoComplete="new-password" obrigatorio={false} />
          <CampoFormulario rotulo="Confirmar nova senha" tipo="password" valor={confirmarNovaSenha} aoMudar={setConfirmarNovaSenha} autoComplete="new-password" obrigatorio={false} />
        </fieldset>

        <div className="border-t border-slate-100 pt-5 mt-2">
          <CampoFormulario rotulo="Senha atual" tipo="password" valor={senhaAtual} aoMudar={setSenhaAtual} autoComplete="current-password" />
        </div>

        {mensagem && <div className="mb-4"><Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso></div>}
        <button
          type="submit"
          disabled={enviando}
          className="botao-primario"
        >
          {enviando ? 'Salvando...' : 'Salvar alterações'}
        </button>
      </form>
    </div>
  );
};

export default MinhaConta;
