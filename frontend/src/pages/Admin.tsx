// frontend/src/pages/Admin.tsx
import React, { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import axios from 'axios';
import { FaCheckCircle, FaClock, FaKey, FaMoneyBillWave, FaTrashAlt, FaUsers } from 'react-icons/fa';
import CampoFormulario from '../components/CampoFormulario';
import PaginaConta from '../components/PaginaConta';
import { Aviso, CabecalhoPagina, Carregando, Indicador } from '../components/ui';
import { Usuario, mensagemErro } from '../auth';
import { formatarDataHora, formatarReais, useUsuarioAtualizado } from '../assinatura';
import { IdModalidade, MODALIDADES } from '../modalidades';

type Pagamento = { id: string; produtos: IdModalidade[]; valor: number; registradoEm: string };
type UsuarioAdmin = Usuario & {
  criadoEm: string;
  emailConfirmado: boolean;
  valorMensal: number;
  emDia: boolean;
  pagamentos: Pagamento[];
};
type Filtro = 'todos' | 'pendentes' | 'emDia';

const filtros: { valor: Filtro; rotulo: string }[] = [
  { valor: 'todos', rotulo: 'Todos' },
  { valor: 'pendentes', rotulo: 'Pagamento pendente' },
  { valor: 'emDia', rotulo: 'Em dia' },
];

const Admin = () => {
  const eu = useUsuarioAtualizado();
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [processando, setProcessando] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);
  const [alterandoSenha, setAlterandoSenha] = useState<UsuarioAdmin | null>(null);

  const carregar = () =>
    axios.get('/api/admin/usuarios')
      .then(({ data }) => setUsuarios(data.usuarios || []))
      .catch((erro) => setMensagem({ tipo: 'erro', texto: mensagemErro(erro, 'Não foi possível carregar os usuários.') }))
      .finally(() => setCarregando(false));

  useEffect(() => {
    carregar();
  }, []);

  // Contas de administrador e cadastros ainda não confirmados não entram na cobrança.
  const clientes = usuarios.filter((u) => !u.admin && u.emailConfirmado);
  const inicioDoMes = useMemo(() => {
    const agora = new Date();
    return new Date(agora.getFullYear(), agora.getMonth(), 1);
  }, []);
  const recebidoNoMes = clientes
    .flatMap((u) => u.pagamentos)
    .filter((p) => new Date(p.registradoEm) >= inicioDoMes)
    .reduce((total, p) => total + p.valor, 0);

  const visiveis = usuarios.filter((u) =>
    filtro === 'todos' ? true : filtro === 'emDia' ? u.emDia : !u.admin && u.emailConfirmado && !u.emDia
  );

  const registrarPagamento = async (usuario: UsuarioAdmin) => {
    const nomes = usuario.produtosSolicitados.map((p) => MODALIDADES[p].nome).join(', ');
    if (!window.confirm(`Registrar pagamento de ${formatarReais(usuario.valorMensal)} de ${usuario.nome} (${nomes})?`)) return;
    setProcessando(usuario.id);
    setMensagem(null);
    try {
      await axios.post(`/api/admin/usuarios/${usuario.id}/pagamentos`, {});
      await carregar();
      setMensagem({ tipo: 'sucesso', texto: `Pagamento de ${usuario.nome} registrado e acesso liberado.` });
    } catch (erro) {
      setMensagem({ tipo: 'erro', texto: mensagemErro(erro, 'Não foi possível registrar o pagamento.') });
    } finally {
      setProcessando(null);
    }
  };

  const revogar = async (usuario: UsuarioAdmin) => {
    if (!window.confirm(`Revogar todo o acesso de ${usuario.nome}?`)) return;
    setProcessando(usuario.id);
    try {
      await axios.delete(`/api/admin/usuarios/${usuario.id}/acesso`);
      await carregar();
      setMensagem({ tipo: 'sucesso', texto: `Acesso de ${usuario.nome} revogado.` });
    } catch (erro) {
      setMensagem({ tipo: 'erro', texto: mensagemErro(erro, 'Não foi possível revogar o acesso.') });
    } finally {
      setProcessando(null);
    }
  };

  const excluir = async (usuario: UsuarioAdmin) => {
    const confirmacao =
      `Excluir a conta de ${usuario.nome} (${usuario.email})?\n\n` +
      'A conta, o histórico de pagamentos e os jogos acompanhados serão apagados. Não é possível desfazer.';
    if (!window.confirm(confirmacao)) return;
    setProcessando(usuario.id);
    setMensagem(null);
    try {
      await axios.delete(`/api/admin/usuarios/${usuario.id}`);
      await carregar();
      setMensagem({ tipo: 'sucesso', texto: `Conta de ${usuario.nome} excluída.` });
    } catch (erro) {
      setMensagem({ tipo: 'erro', texto: mensagemErro(erro, 'Não foi possível excluir o usuário.') });
    } finally {
      setProcessando(null);
    }
  };

  const senhaAlterada = (usuario: UsuarioAdmin) => {
    setAlterandoSenha(null);
    setMensagem({ tipo: 'sucesso', texto: `Senha de ${usuario.nome} alterada. Informe a nova senha a ela.` });
  };

  // `admin` só fica false depois que o servidor responde; antes disso pode estar ausente.
  if (eu?.admin === false) return <Navigate to="/" replace />;

  return (
    <PaginaConta usuario={eu}>
      <CabecalhoPagina
        rotulo="Administração"
        titulo="Usuários e pagamentos"
        descricao="Confira os Pix recebidos (o cliente coloca o e-mail na mensagem) e registre o pagamento para liberar o acesso."
      />

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Indicador titulo="Clientes" valor={clientes.length} detalhe="com e-mail confirmado" icone={<FaUsers />} tom="azul" />
        <Indicador titulo="Em dia" valor={clientes.filter((u) => u.emDia).length} detalhe="todos os produtos ativos" icone={<FaCheckCircle />} tom="verde" />
        <Indicador titulo="Pendentes" valor={clientes.filter((u) => !u.emDia).length} detalhe="sem pagamento ou vencidos" icone={<FaClock />} tom="ambar" />
        <Indicador titulo="Recebido no mês" valor={formatarReais(recebidoNoMes)} detalhe="pagamentos registrados" icone={<FaMoneyBillWave />} tom="violeta" />
      </section>

      {mensagem && <div className="mb-5 animate-surgir"><Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso></div>}

      <div className="mb-4 inline-flex rounded-xl bg-slate-100 p-1">
        {filtros.map((opcao) => (
          <button
            key={opcao.valor}
            type="button"
            onClick={() => setFiltro(opcao.valor)}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${filtro === opcao.valor ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
          >
            {opcao.rotulo}
          </button>
        ))}
      </div>

      {carregando ? (
        <Carregando texto="Carregando usuários..." />
      ) : (
        <div className="cartao overflow-x-auto">
          <table className="w-full min-w-[940px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Usuário</th>
                <th className="px-4 py-3">Acesso por produto</th>
                <th className="px-4 py-3 text-right">Mensal</th>
                <th className="px-4 py-3">Último pagamento</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.map((u) => (
                <tr key={u.id} className="border-b border-slate-50 align-top">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{u.nome}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                    <p className="mt-1 text-[11px] text-slate-400">desde {formatarDataHora(u.criadoEm)}</p>
                    {!u.emailConfirmado && <span className="selo mt-1 bg-amber-50 text-amber-700">aguardando confirmação</span>}
                    {u.admin && <span className="selo mt-1 bg-slate-100 text-slate-600">administrador</span>}
                  </td>
                  <td className="px-4 py-3">
                    {u.admin ? (
                      <span className="text-xs text-slate-400">acesso total</span>
                    ) : u.produtosSolicitados.length === 0 ? (
                      <span className="text-xs text-slate-400">nenhum produto escolhido</span>
                    ) : (
                      <ul className="space-y-1">
                        {u.produtosSolicitados.map((p) => {
                          const ate = u.acessoAte[p];
                          const ativo = ate && new Date(ate) > new Date();
                          return (
                            <li key={p} data-modalidade={p} className="flex items-center gap-2 text-xs">
                              <span className="h-2 w-2 rounded-full bg-marca-600" />
                              <span className="w-20 font-medium text-slate-700">{MODALIDADES[p].nome}</span>
                              <span className={ativo ? 'text-emerald-600' : 'text-amber-600'}>
                                {ativo ? `até ${formatarDataHora(ate)}` : ate ? `venceu em ${formatarDataHora(ate)}` : 'não pago'}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                    {u.admin ? '–' : formatarReais(u.valorMensal)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {u.pagamentos[0] ? (
                      <>
                        {formatarDataHora(u.pagamentos[0].registradoEm)} · {formatarReais(u.pagamentos[0].valor)}
                        <span className="block text-slate-400">{u.pagamentos.length} pagamento(s) no total</span>
                      </>
                    ) : 'nenhum'}
                  </td>
                  <td className="px-4 py-3">
                    {!u.admin && (
                      <div className="flex justify-end gap-2">
                        {u.emailConfirmado && (
                          <>
                            <button
                              type="button"
                              onClick={() => registrarPagamento(u)}
                              disabled={processando === u.id || u.produtosSolicitados.length === 0}
                              className="botao-primario px-3 py-1.5 text-xs"
                            >
                              Registrar pagamento
                            </button>
                            <button
                              type="button"
                              onClick={() => revogar(u)}
                              disabled={processando === u.id || Object.keys(u.acessoAte).length === 0}
                              className="botao-secundario px-3 py-1.5 text-xs"
                            >
                              Revogar
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMensagem(null);
                                setAlterandoSenha(u);
                              }}
                              disabled={processando === u.id}
                              title="Alterar senha"
                              aria-label={`Alterar a senha de ${u.nome}`}
                              className="botao-secundario px-2.5 py-1.5 text-xs"
                            >
                              <FaKey />
                              Senha
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => excluir(u)}
                          disabled={processando === u.id}
                          title="Excluir usuário"
                          aria-label={`Excluir ${u.nome}`}
                          className="botao px-2.5 py-1.5 text-xs text-red-600 border border-red-200 bg-white hover:bg-red-50 hover:border-red-300"
                        >
                          <FaTrashAlt />
                          Excluir
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {visiveis.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">Nenhum usuário neste filtro.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {alterandoSenha && (
        <DialogoSenha usuario={alterandoSenha} aoFechar={() => setAlterandoSenha(null)} aoConcluir={senhaAlterada} />
      )}
    </PaginaConta>
  );
};

type DialogoSenhaProps = {
  usuario: UsuarioAdmin;
  aoFechar: () => void;
  aoConcluir: (usuario: UsuarioAdmin) => void;
};

const DialogoSenha = ({ usuario, aoFechar, aoConcluir }: DialogoSenhaProps) => {
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarNovaSenha, setConfirmarNovaSenha] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => e.key === 'Escape' && !salvando && aoFechar();
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [salvando, aoFechar]);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      await axios.put(`/api/admin/usuarios/${usuario.id}/senha`, { novaSenha, confirmarNovaSenha });
      aoConcluir(usuario);
    } catch (falha) {
      setErro(mensagemErro(falha, 'Não foi possível alterar a senha.'));
      setSalvando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onClick={() => !salvando && aoFechar()}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-dialogo-senha"
        onSubmit={salvar}
        onClick={(e) => e.stopPropagation()}
        className="cartao w-full max-w-sm p-5 animate-surgir"
      >
        <h2 id="titulo-dialogo-senha" className="text-base font-semibold text-slate-900">Alterar senha</h2>
        <p className="mb-4 mt-1 text-sm text-slate-500">
          Nova senha de {usuario.nome} ({usuario.email}). A senha atual deixa de valer.
        </p>
        <CampoFormulario rotulo="Nova senha" tipo="password" valor={novaSenha} aoMudar={setNovaSenha} autoComplete="new-password" />
        <CampoFormulario
          rotulo="Confirmar nova senha"
          tipo="password"
          valor={confirmarNovaSenha}
          aoMudar={setConfirmarNovaSenha}
          autoComplete="new-password"
        />
        {erro && <div className="mb-4"><Aviso tipo="erro">{erro}</Aviso></div>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={aoFechar} disabled={salvando} className="botao-secundario px-3 py-1.5 text-sm">
            Cancelar
          </button>
          <button type="submit" disabled={salvando} className="botao-primario px-3 py-1.5 text-sm">
            {salvando ? 'Salvando...' : 'Salvar senha'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default Admin;
