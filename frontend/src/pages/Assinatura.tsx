// frontend/src/pages/Assinatura.tsx
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { FaCopy, FaSave } from 'react-icons/fa';
import EscolhaProdutos from '../components/EscolhaProdutos';
import PaginaConta from '../components/PaginaConta';
import { Aviso, CabecalhoPagina } from '../components/ui';
import { mensagemErro, salvarUsuario } from '../auth';
import { acessoAtivoAte, formatarDataHora, formatarReais, usePlanos, useUsuarioAtualizado, valorMensal } from '../assinatura';
import { IdModalidade, LISTA_MODALIDADES } from '../modalidades';

const Assinatura = () => {
  const usuario = useUsuarioAtualizado();
  const planos = usePlanos();
  const [produtos, setProdutos] = useState<IdModalidade[]>(usuario?.produtosSolicitados ?? []);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: 'sucesso' | 'erro' | 'info'; texto: string } | null>(null);

  // Quando a versão do servidor chega, ela passa a ser a escolha inicial.
  const solicitadosServidor = (usuario?.produtosSolicitados ?? []).join(',');
  useEffect(() => {
    setProdutos(usuario?.produtosSolicitados ?? []);
  }, [solicitadosServidor]);

  const alterado = [...produtos].sort().join(',') !== [...(usuario?.produtosSolicitados ?? [])].sort().join(',');

  const salvar = async () => {
    setSalvando(true);
    setMensagem(null);
    try {
      const { data } = await axios.put('/api/assinatura', { produtos });
      salvarUsuario(data.usuario);
      setMensagem({ tipo: 'sucesso', texto: 'Escolha salva. Faça o Pix com o novo valor para liberar.' });
    } catch (erro) {
      setMensagem({ tipo: 'erro', texto: mensagemErro(erro, 'Não foi possível salvar a escolha.') });
    } finally {
      setSalvando(false);
    }
  };

  const copiarChave = async () => {
    if (!planos?.chavePix) return;
    try {
      await navigator.clipboard.writeText(planos.chavePix);
      setMensagem({ tipo: 'info', texto: 'Chave Pix copiada.' });
    } catch {
      setMensagem({ tipo: 'erro', texto: 'Não foi possível copiar; selecione a chave manualmente.' });
    }
  };

  const valor = planos ? valorMensal(planos, usuario?.produtosSolicitados ?? []) : 0;

  return (
    <PaginaConta usuario={usuario}>
      <div className="mx-auto max-w-3xl">
        <CabecalhoPagina
          rotulo="Assinatura"
          titulo="Seu acesso"
          descricao={planos ? `Cada pagamento libera ${planos.diasDeAcesso} dias de acesso aos produtos escolhidos.` : undefined}
        />

        {mensagem && <div className="mb-5 animate-surgir"><Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso></div>}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <section className="cartao p-5 animate-surgir">
            <h2 className="mb-4 font-semibold text-slate-900">Situação</h2>
            <ul className="divide-y divide-slate-100">
              {LISTA_MODALIDADES.map((modalidade) => {
                const ate = acessoAtivoAte(usuario, modalidade.id);
                return (
                  <li key={modalidade.id} data-modalidade={modalidade.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      <span className="h-2.5 w-2.5 rounded-full bg-marca-600" />
                      {modalidade.nome}
                    </span>
                    {usuario?.admin ? (
                      <span className="selo bg-slate-100 text-slate-600">Administrador</span>
                    ) : ate ? (
                      <span className="selo bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200">até {formatarDataHora(ate)}</span>
                    ) : (
                      <span className="selo bg-slate-100 text-slate-500">Inativo</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="cartao p-5 animate-surgir">
            <EscolhaProdutos planos={planos} selecionados={produtos} aoMudar={setProdutos} />
            <button type="button" onClick={salvar} disabled={!alterado || produtos.length === 0 || salvando} className="botao-primario mt-4 w-full">
              <FaSave /> {salvando ? 'Salvando...' : 'Salvar escolha'}
            </button>
          </section>
        </div>

        {!usuario?.admin && (usuario?.produtosSolicitados.length ?? 0) > 0 && planos && (
          <section className="cartao mt-6 p-5 animate-surgir">
            <h2 className="font-semibold text-slate-900">Como pagar</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-600">
              <li>
                Faça um Pix de <b className="text-slate-900">{formatarReais(valor)}</b> para a chave abaixo.
              </li>
              <li>
                Na mensagem do Pix, escreva o seu e-mail de cadastro (<b className="text-slate-900">{usuario?.email}</b>).
              </li>
              <li>Quando o pagamento for confirmado, o acesso é liberado por {planos.diasDeAcesso} dias.</li>
            </ol>
            {planos.chavePix ? (
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3">
                <code className="flex-1 break-all text-sm font-semibold text-slate-900">{planos.chavePix}</code>
                <button type="button" onClick={copiarChave} className="botao-secundario px-3 py-1.5 text-xs">
                  <FaCopy /> Copiar
                </button>
              </div>
            ) : (
              <div className="mt-4">
                <Aviso tipo="info">A chave Pix ainda não foi configurada. Fale com o administrador para pagar.</Aviso>
              </div>
            )}
          </section>
        )}
      </div>
    </PaginaConta>
  );
};

export default Assinatura;
