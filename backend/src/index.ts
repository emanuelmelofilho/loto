import express, { Response } from "express";
import bodyParser from "body-parser";
import multer from "multer";
import cors from "cors";
import crypto from "crypto";
import {
  MINUTOS_PARA_CONFIRMAR,
  TERMO_CIENCIA,
  ehAdmin,
  emailConfirmado,
  estenderAcesso,
  planos,
  produtosValidos,
  temAcesso,
  valorMensal,
} from "./acesso";
import { IdModalidade, MODALIDADES, MODALIDADE_PADRAO, Modalidade, ehIdModalidade, validarCombinacao } from "./modalidades";
import { ResultadosRepository } from "./repositories/ResultadosRepository";
import { ParametrosGeradorRepository } from "./repositories/ParametrosGeradorRepository";
import { PARAMETROS_PADRAO, ParametrosGerador, validarParametros } from "./parametrosGerador";
import { JogosAcompanhadosRepository } from "./repositories/JogosAcompanhadosRepository";
import { UsuariosRepository } from "./repositories/UsuariosRepository";
import { criarMiddlewareAutenticacao, somenteAdmin } from "./middlewares/autenticar";
import { limitarTentativas } from "./middlewares/limitarTentativas";
import { AuthService } from "./services/AuthService";
import { AnaliseCombinacaoService } from "./services/AnaliseCombinacaoService";
import { BacktestService } from "./services/BacktestService";
import { DesdobramentoService } from "./services/DesdobramentoService";
import { EmailService } from "./services/EmailService";
import { EstatisticasService } from "./services/EstatisticasService";
import { FechamentoService } from "./services/FechamentoService";
import { ErroLaboratorio, LaboratorioService, TIPOS_TAREFA, TipoTarefa } from "./services/LaboratorioService";
import { PlanilhaResultadosService } from "./services/PlanilhaResultadosService";
import { ResultadosApiService } from "./services/ResultadosApiService";
import { SimuladorService } from "./services/SimuladorService";
import { ResultadoConcurso } from "./types/ResultadoConcurso";
import { Usuario } from "./types/Usuario";

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const upload = multer({ dest: "uploads/" });

const jogosAcompanhadosRepository = new JogosAcompanhadosRepository("./jogos-acompanhados.json");
const usuariosRepository = new UsuariosRepository("./usuarios.json");
// Pesos e janelas do gerador por produto, trocados pelo laboratório. Sem o arquivo, vale o padrão.
const parametrosGeradorRepository = new ParametrosGeradorRepository("./parametros-gerador.json");
const authService = new AuthService("./.auth-secret");
const autenticar = criarMiddlewareAutenticacao(authService, usuariosRepository);
const emailService = new EmailService();
const urlAplicacao = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const minuto = 60 * 1000;
const estatisticasService = new EstatisticasService();
const laboratorioService = new LaboratorioService();
const intervaloSincronizacao = 60 * 60 * 1000;
const emailDonoJogosLegados = (process.env.EMAIL_DONO_JOGOS_LEGADOS || "emanuelmelofilho@gmail.com").toLowerCase();
const regexEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const tamanhoMinimoSenha = 6;
const origensValidas = ["manual", "gerador", "fechamento"];

// Cada modalidade tem sua base de resultados, sua sincronização e seus serviços.
type ContextoModalidade = {
  modalidade: Modalidade;
  repositorio: ResultadosRepository;
  resultados: ResultadoConcurso[];
  sincronizacaoEmAndamento: boolean;
  analise: AnaliseCombinacaoService;
  backtest: BacktestService;
  desdobramento: DesdobramentoService;
  fechamento: FechamentoService;
  planilha: PlanilhaResultadosService;
  resultadosApi: ResultadosApiService;
  simulador: SimuladorService;
};

function criarContexto(modalidade: Modalidade): ContextoModalidade {
  const repositorio = new ResultadosRepository(modalidade.arquivoResultados, modalidade.dezenasPorJogo);
  const parametros = () => parametrosGeradorRepository.obter(modalidade.id);
  return {
    modalidade,
    repositorio,
    resultados: repositorio.listar(),
    sincronizacaoEmAndamento: false,
    analise: new AnaliseCombinacaoService(modalidade),
    backtest: new BacktestService(modalidade, parametros),
    desdobramento: new DesdobramentoService(modalidade),
    fechamento: new FechamentoService(modalidade),
    planilha: new PlanilhaResultadosService(modalidade.dezenasPorJogo),
    resultadosApi: new ResultadosApiService(modalidade),
    simulador: new SimuladorService(modalidade, 8000, parametros),
  };
}

const contextos = Object.fromEntries(
  Object.values(MODALIDADES).map((modalidade) => [modalidade.id, criarContexto(modalidade)])
) as Record<IdModalidade, ContextoModalidade>;

// Preenchido pelo middleware de modalidade a partir do cabeçalho X-Modalidade.
const contexto = (res: Response): ContextoModalidade => res.locals.contexto;

async function sincronizarResultados(ctx: ContextoModalidade) {
  if (ctx.sincronizacaoEmAndamento) return ctx.resultados;

  ctx.sincronizacaoEmAndamento = true;
  try {
    const atualizar = (resultados: ResultadoConcurso[]) => {
      ctx.resultados = resultados;
      ctx.repositorio.substituir(resultados);
    };
    const resultadosSincronizados = await ctx.resultadosApi.sincronizar(ctx.resultados, (parciais) => {
      atualizar(parciais);
      console.log(`${ctx.modalidade.nome}: ${parciais.length} concursos baixados até agora.`);
    });
    if (resultadosSincronizados.length !== ctx.resultados.length) {
      atualizar(resultadosSincronizados);
      console.log(`${ctx.modalidade.nome}: ${ctx.resultados.length} concursos disponíveis.`);
    }
    return ctx.resultados;
  } finally {
    ctx.sincronizacaoEmAndamento = false;
  }
}

// Em sequência, para não disparar as três modalidades contra a API da Caixa ao mesmo tempo.
async function sincronizarTodas(origem: string) {
  for (const ctx of Object.values(contextos)) {
    await sincronizarResultados(ctx).catch((error) =>
      console.error(`Sincronização ${origem} da ${ctx.modalidade.nome} indisponível:`, error)
    );
  }
}

function ultimoResultado(resultados: ResultadoConcurso[]) {
  return resultados.reduce<ResultadoConcurso | undefined>(
    (maior, resultado) => (!maior || resultado.concurso > maior.concurso ? resultado : maior),
    undefined
  );
}

function atribuirJogosLegados() {
  const dono = usuariosRepository.buscarPorEmail(emailDonoJogosLegados);
  if (!dono) return;

  const atribuidos = jogosAcompanhadosRepository.atribuirSemDono(dono.id);
  if (atribuidos > 0) console.log(`${atribuidos} jogo(s) sem dono atribuído(s) a ${dono.email}.`);
}

function validarSenha(senha: unknown, confirmacao: unknown): string | null {
  if (typeof senha !== "string" || senha.length < tamanhoMinimoSenha) {
    return `A senha deve ter pelo menos ${tamanhoMinimoSenha} caracteres.`;
  }
  if (senha !== confirmacao) return "As senhas não conferem.";
  return null;
}

function respostaSessao(usuario: Usuario) {
  return { token: authService.gerarToken(usuario.id), usuario: UsuariosRepository.publico(usuario) };
}

const hashConfirmacao = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

function registrarAceiteTermo(email: string) {
  const aceitoEm = new Date().toISOString();
  const conteudo = JSON.stringify({ ...TERMO_CIENCIA, email: email.trim().toLowerCase(), aceitoEm });
  return { versao: TERMO_CIENCIA.versao, aceitoEm, hash: crypto.createHash("sha256").update(conteudo).digest("hex") };
}

// Apaga as contas que não confirmaram o e-mail no prazo, junto com qualquer dado delas.
function removerCadastrosExpirados() {
  usuariosRepository.removerNaoConfirmadosExpirados().forEach((usuario) => {
    jogosAcompanhadosRepository.removerDoUsuario(usuario.id);
    console.log(`Cadastro não confirmado removido: ${usuario.email}.`);
  });
}

// Os proxies (Vite, Docker, Nginx) ficam em rede privada; o IP do cliente vem no X-Forwarded-For.
app.set("trust proxy", ["loopback", "linklocal", "uniquelocal"]);
app.use(cors());
app.use(bodyParser.json({ limit: "100kb" }));

app.get("/api/planos", (_req, res) => res.json(planos()));

app.post("/api/auth/cadastro", limitarTentativas(5, 60 * minuto), async (req, res) => {
  const { nome, email, senha, confirmarSenha, produtos, aceiteTermo } = req.body || {};
  if (typeof nome !== "string" || nome.trim().length < 2) {
    return res.status(400).json({ error: "Informe seu nome." });
  }
  if (typeof email !== "string" || !regexEmail.test(email.trim())) {
    return res.status(400).json({ error: "Informe um e-mail válido." });
  }
  const erroSenha = validarSenha(senha, confirmarSenha);
  if (erroSenha) return res.status(400).json({ error: erroSenha });
  if (!produtosValidos(produtos)) {
    return res.status(400).json({ error: "Escolha pelo menos um produto." });
  }
  if (aceiteTermo !== TERMO_CIENCIA.versao) {
    return res.status(400).json({ error: "É preciso aceitar o termo de ciência para se cadastrar." });
  }
  removerCadastrosExpirados();
  const existente = usuariosRepository.buscarPorEmail(email);
  if (existente) {
    return res.status(409).json({
      error: emailConfirmado(existente)
        ? "Já existe uma conta com este e-mail."
        : `Este e-mail já tem um cadastro aguardando confirmação. Veja sua caixa de entrada ou tente de novo em até ${MINUTOS_PARA_CONFIRMAR} minutos.`,
    });
  }

  const token = crypto.randomBytes(32).toString("base64url");
  const usuario = usuariosRepository.criar(nome, email, authService.gerarHashSenha(senha), {
    emailConfirmado: false,
    confirmacaoHash: hashConfirmacao(token),
    confirmacaoExpiraEm: new Date(Date.now() + MINUTOS_PARA_CONFIRMAR * minuto).toISOString(),
    produtosSolicitados: produtos,
    aceiteTermo: registrarAceiteTermo(email),
  });

  try {
    const link = `${urlAplicacao}/confirmar-email?token=${token}`;
    await emailService.enviarConfirmacao(usuario.email, usuario.nome, link, MINUTOS_PARA_CONFIRMAR);
  } catch (error) {
    // Sem o e-mail não há como confirmar: desfaz o cadastro para a pessoa poder tentar de novo.
    console.error("Erro ao enviar e-mail de confirmação:", error);
    usuariosRepository.remover(usuario.id);
    return res.status(502).json({ error: "Não foi possível enviar o e-mail de confirmação. Tente novamente." });
  }

  return res.status(201).json({
    message: `Enviamos um link de confirmação para ${usuario.email}. Ele vale por ${MINUTOS_PARA_CONFIRMAR} minutos.`,
    minutosParaConfirmar: MINUTOS_PARA_CONFIRMAR,
  });
});

app.post("/api/auth/confirmar", limitarTentativas(20, 15 * minuto), (req, res) => {
  const { token } = req.body || {};
  removerCadastrosExpirados();
  const usuario = typeof token === "string" && token ? usuariosRepository.buscarPorConfirmacao(hashConfirmacao(token)) : undefined;
  if (!usuario) {
    return res.status(410).json({
      error: `Link inválido ou expirado. Cadastros não confirmados em ${MINUTOS_PARA_CONFIRMAR} minutos são apagados; faça o cadastro de novo.`,
    });
  }

  const confirmado = usuariosRepository.atualizar(usuario.id, {
    emailConfirmado: true,
    confirmacaoHash: undefined,
    confirmacaoExpiraEm: undefined,
  })!;
  atribuirJogosLegados();
  return res.json(respostaSessao(confirmado));
});

app.post("/api/auth/login", limitarTentativas(10, 15 * minuto), (req, res) => {
  const { email, senha } = req.body || {};
  removerCadastrosExpirados();
  const usuario = typeof email === "string" ? usuariosRepository.buscarPorEmail(email) : undefined;
  if (!usuario || typeof senha !== "string" || !authService.verificarSenha(senha, usuario.senhaHash)) {
    return res.status(401).json({ error: "E-mail ou senha inválidos." });
  }
  if (!emailConfirmado(usuario)) {
    return res.status(403).json({ error: "Confirme seu e-mail pelo link que enviamos antes de entrar." });
  }
  return res.json(respostaSessao(usuario));
});

// Todas as rotas abaixo exigem usuário autenticado.
app.use(autenticar);

app.get("/api/usuarios/me", (_req, res) => {
  return res.json({ usuario: UsuariosRepository.publico(res.locals.usuario) });
});

app.put("/api/usuarios/me", (req, res) => {
  const usuario: Usuario = res.locals.usuario;
  const { nome, email, senhaAtual, novaSenha, confirmarNovaSenha } = req.body || {};

  if (typeof senhaAtual !== "string" || !authService.verificarSenha(senhaAtual, usuario.senhaHash)) {
    return res.status(400).json({ error: "Senha atual incorreta." });
  }
  if (typeof nome !== "string" || nome.trim().length < 2) {
    return res.status(400).json({ error: "Informe seu nome." });
  }
  if (typeof email !== "string" || !regexEmail.test(email.trim())) {
    return res.status(400).json({ error: "Informe um e-mail válido." });
  }
  const outro = usuariosRepository.buscarPorEmail(email);
  if (outro && outro.id !== usuario.id) {
    return res.status(409).json({ error: "Já existe uma conta com este e-mail." });
  }

  const dados: Parameters<UsuariosRepository["atualizar"]>[1] = {
    nome: nome.trim(),
    email: email.trim().toLowerCase(),
  };
  if (novaSenha) {
    const erroSenha = validarSenha(novaSenha, confirmarNovaSenha);
    if (erroSenha) return res.status(400).json({ error: erroSenha });
    dados.senhaHash = authService.gerarHashSenha(novaSenha);
  }

  const atualizado = usuariosRepository.atualizar(usuario.id, dados)!;
  return res.json({ message: "Dados atualizados com sucesso.", usuario: UsuariosRepository.publico(atualizado) });
});

// Produtos que a pessoa quer pagar; o acesso só é liberado quando o administrador registra o pagamento.
app.put("/api/assinatura", (req, res) => {
  const { produtos } = req.body || {};
  if (!produtosValidos(produtos)) return res.status(400).json({ error: "Escolha pelo menos um produto." });
  const atualizado = usuariosRepository.atualizar(res.locals.usuario.id, { produtosSolicitados: produtos })!;
  return res.json({ usuario: UsuariosRepository.publico(atualizado) });
});

app.get("/api/admin/usuarios", somenteAdmin, (_req, res) => {
  const agora = new Date();
  const usuarios = usuariosRepository.listar().map((usuario) => {
    const produtosSolicitados = usuario.produtosSolicitados ?? [];
    return {
      ...UsuariosRepository.publico(usuario),
      criadoEm: usuario.criadoEm,
      emailConfirmado: emailConfirmado(usuario),
      valorMensal: valorMensal(produtosSolicitados),
      emDia: produtosSolicitados.length > 0 && produtosSolicitados.every((produto) => temAcesso(usuario, produto, agora)),
      pagamentos: [...(usuario.pagamentos ?? [])].reverse(),
    };
  });
  return res.json({ usuarios });
});

app.post("/api/admin/usuarios/:id/pagamentos", somenteAdmin, (req, res) => {
  const usuario = usuariosRepository.buscarPorId(req.params.id);
  if (!usuario || !emailConfirmado(usuario)) return res.status(404).json({ error: "Usuário não encontrado." });
  const produtos = req.body?.produtos ?? usuario.produtosSolicitados;
  if (!produtosValidos(produtos)) return res.status(400).json({ error: "Informe os produtos pagos." });

  const pagamento = {
    id: crypto.randomUUID(),
    produtos,
    valor: valorMensal(produtos),
    registradoEm: new Date().toISOString(),
  };
  const atualizado = usuariosRepository.atualizar(usuario.id, {
    acessoAte: estenderAcesso(usuario, produtos),
    pagamentos: [...(usuario.pagamentos ?? []), pagamento],
  })!;
  return res.status(201).json({ usuario: UsuariosRepository.publico(atualizado), pagamento });
});

app.delete("/api/admin/usuarios/:id/acesso", somenteAdmin, (req, res) => {
  const usuario = usuariosRepository.buscarPorId(req.params.id);
  if (!usuario) return res.status(404).json({ error: "Usuário não encontrado." });
  const atualizado = usuariosRepository.atualizar(usuario.id, { acessoAte: {} })!;
  return res.json({ usuario: UsuariosRepository.publico(atualizado) });
});

// O administrador define uma nova senha para a pessoa (por exemplo, quando ela esquece a atual).
app.put("/api/admin/usuarios/:id/senha", somenteAdmin, (req, res) => {
  const usuario = usuariosRepository.buscarPorId(req.params.id);
  if (!usuario || !emailConfirmado(usuario)) return res.status(404).json({ error: "Usuário não encontrado." });
  if (ehAdmin(usuario)) {
    return res.status(400).json({ error: "Altere a senha do administrador em Meus Dados." });
  }
  const { novaSenha, confirmarNovaSenha } = req.body || {};
  const erroSenha = validarSenha(novaSenha, confirmarNovaSenha);
  if (erroSenha) return res.status(400).json({ error: erroSenha });

  usuariosRepository.atualizar(usuario.id, { senhaHash: authService.gerarHashSenha(novaSenha) });
  console.log(`Senha alterada pelo administrador: ${usuario.email}.`);
  return res.json({ message: "Senha alterada com sucesso." });
});

// Apaga a conta e os jogos dela, em qualquer situação (pendente, em dia, vencida). Não tem volta.
app.delete("/api/admin/usuarios/:id", somenteAdmin, (req, res) => {
  const usuario = usuariosRepository.buscarPorId(req.params.id);
  if (!usuario) return res.status(404).json({ error: "Usuário não encontrado." });
  if (ehAdmin(usuario)) return res.status(400).json({ error: "A conta de administrador não pode ser excluída." });

  jogosAcompanhadosRepository.removerDoUsuario(usuario.id);
  usuariosRepository.remover(usuario.id);
  console.log(`Usuário excluído pelo administrador: ${usuario.email}.`);
  return res.status(204).end();
});

// Laboratório estatístico (motores em Python), só para o administrador. O Node só repassa:
// anexa os resultados do produto pedido e devolve o que o serviço Python responder.
const repassarLaboratorio =
  (acao: (req: express.Request) => Promise<unknown>) => async (req: express.Request, res: Response) => {
    try {
      return res.json(await acao(req));
    } catch (error) {
      if (error instanceof ErroLaboratorio) return res.status(error.status).json({ error: error.message });
      console.error("Erro no laboratório estatístico:", error);
      return res.status(500).json({ error: "Erro ao falar com o laboratório estatístico." });
    }
  };

app.get("/api/admin/laboratorio/modalidades", somenteAdmin, repassarLaboratorio(() => laboratorioService.modalidades()));

app.get("/api/admin/laboratorio/tarefas", somenteAdmin, repassarLaboratorio(() => laboratorioService.listarTarefas()));

app.get(
  "/api/admin/laboratorio/tarefas/:id",
  somenteAdmin,
  repassarLaboratorio((req) => laboratorioService.obterTarefa(req.params.id))
);

app.post(
  "/api/admin/laboratorio/tarefas",
  somenteAdmin,
  repassarLaboratorio(async (req) => {
    const { tipo, modalidade, parametros } = req.body || {};
    if (!TIPOS_TAREFA.includes(tipo)) throw new ErroLaboratorio(400, "Tipo de análise inválido.");
    if (!ehIdModalidade(modalidade)) throw new ErroLaboratorio(400, "Modalidade inválida.");
    return laboratorioService.criarTarefa(
      tipo as TipoTarefa,
      modalidade,
      parametros ?? {},
      contextos[modalidade].resultados,
      parametrosGeradorRepository.obter(modalidade)
    );
  })
);

// Parâmetros que o gerador do Node usa em cada produto, com o histórico de trocas.
app.get("/api/admin/laboratorio/parametros", somenteAdmin, (_req, res) => {
  const produtos = Object.fromEntries(
    Object.values(MODALIDADES).map(({ id }) => [
      id,
      { emUso: parametrosGeradorRepository.obter(id), ...parametrosGeradorRepository.registro(id) },
    ])
  );
  return res.json({ padrao: PARAMETROS_PADRAO, produtos });
});

const mesmosParametros = (a: ParametrosGerador, b: ParametrosGerador) =>
  a.janelaPerfis === b.janelaPerfis &&
  a.janelaBase === b.janelaBase &&
  (["pesoFrequencia", "pesoTendencia", "pesoAtraso"] as const).every((chave) => Math.abs(a[chave] - b[chave]) < 1e-3);

// Leva para o gerador do Node os pesos escolhidos numa otimização do laboratório. Os números vêm
// da própria tarefa no serviço Python, não do navegador, e a evidência fica registrada.
app.post(
  "/api/admin/laboratorio/parametros/:modalidade/aplicar",
  somenteAdmin,
  repassarLaboratorio(async (req) => {
    const { modalidade } = req.params;
    const { tarefaId, confirmarSemEvidencia } = req.body || {};
    if (!ehIdModalidade(modalidade)) throw new ErroLaboratorio(400, "Modalidade inválida.");
    if (typeof tarefaId !== "string" || !tarefaId) throw new ErroLaboratorio(400, "Informe a otimização a aplicar.");

    const tarefa: any = await laboratorioService.obterTarefa(tarefaId);
    if (tarefa.tipo !== "otimizacao" || tarefa.status !== "concluida" || !tarefa.resultado?.escolhido) {
      throw new ErroLaboratorio(400, "Só dá para aplicar uma otimização concluída.");
    }
    if (tarefa.modalidade !== modalidade) throw new ErroLaboratorio(400, "Essa otimização é de outro produto.");

    const r = tarefa.resultado;
    const emUso = parametrosGeradorRepository.obter(modalidade);
    const comparadoCom: ParametrosGerador = r.producao;
    if (!mesmosParametros(comparadoCom, emUso)) {
      throw new ErroLaboratorio(
        409,
        "Os parâmetros em uso mudaram depois dessa otimização, então o teste dela comparou com outra configuração. Rode a otimização de novo."
      );
    }
    const recomendada = Boolean(r.recomendacao?.aplicar);
    if (!recomendada && confirmarSemEvidencia !== true) {
      throw new ErroLaboratorio(
        409,
        "Essa otimização não superou a produção no teste com significância. Confirme para aplicar mesmo assim."
      );
    }

    const { pesoFrequencia, pesoTendencia, pesoAtraso, janelaPerfis, janelaBase } = r.escolhido;
    const validado = validarParametros({ pesoFrequencia, pesoTendencia, pesoAtraso, janelaPerfis, janelaBase });
    if ("erro" in validado) throw new ErroLaboratorio(400, `A otimização trouxe parâmetros inválidos: ${validado.erro}`);

    const registro = parametrosGeradorRepository.aplicar(modalidade, validado.parametros, "otimizacao", {
      tarefaId,
      periodoTeste: r.periodos.teste,
      excessoTeste: r.escolhido.excessoTeste,
      excessoTesteAnterior: r.producao.excessoTeste,
      pValorHolm: r.recomendacao?.pHolmContraProducao ?? null,
      significativo: recomendada,
    });
    console.log(`Parâmetros do gerador (${modalidade}) trocados pela otimização ${tarefaId}.`);
    return { registro };
  })
);

app.post("/api/admin/laboratorio/parametros/:modalidade/restaurar", somenteAdmin, (req, res) => {
  const { modalidade } = req.params;
  if (!ehIdModalidade(modalidade)) return res.status(400).json({ error: "Modalidade inválida." });
  const registro = parametrosGeradorRepository.aplicar(modalidade, PARAMETROS_PADRAO, "padrao");
  console.log(`Parâmetros do gerador (${modalidade}) restaurados ao padrão.`);
  return res.json({ registro });
});

// Daqui para baixo as rotas são de um produto e exigem acesso pago a ele.
// Sem o cabeçalho, vale a Lotofácil, para manter funcionando quem chamava a API antes das outras modalidades.
app.use((req, res, next) => {
  const id = req.header("x-modalidade") || MODALIDADE_PADRAO;
  if (!ehIdModalidade(id)) return res.status(400).json({ error: "Modalidade inválida." });
  if (!temAcesso(res.locals.usuario, id)) {
    return res.status(403).json({
      error: `Seu acesso à ${MODALIDADES[id].nome} não está ativo. Faça o pagamento para liberar.`,
      codigo: "SEM_ACESSO",
    });
  }
  res.locals.contexto = contextos[id];
  return next();
});

app.get("/api/estatisticas", (_req, res) => {
  const { modalidade, resultados } = contexto(res);
  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado ainda." });
  }
  return res.json(
    estatisticasService.calcular(
      resultados,
      jogosAcompanhadosRepository.comDesempenho(res.locals.usuario.id, modalidade.id, resultados)
    )
  );
});

app.get("/api/jogos-acompanhados", (_req, res) => {
  const { modalidade, resultados } = contexto(res);
  return res.json({
    jogos: jogosAcompanhadosRepository.comDesempenho(res.locals.usuario.id, modalidade.id, resultados),
  });
});

app.get("/api/concursos/ultimo", (_req, res) => {
  const ultimo = ultimoResultado(contexto(res).resultados);
  if (!ultimo) return res.status(404).json({ error: "Nenhum resultado carregado ainda." });
  return res.json({ ultimo, proximoConcurso: ultimo.concurso + 1 });
});

app.post("/api/jogos-acompanhados", (req, res) => {
  const { modalidade, resultados } = contexto(res);
  const { combinacoes, origem } = req.body || {};
  // Sem concurso-base informado, o jogo vale para o próximo concurso após o último resultado conhecido.
  const concursoBase = req.body?.concursoBase ?? ultimoResultado(resultados)?.concurso;
  if (!Array.isArray(combinacoes) || !Number.isInteger(concursoBase) || concursoBase <= 0) {
    return res.status(400).json({ error: "Informe jogos válidos e o concurso-base." });
  }
  if (!combinacoes.every((combinacao: unknown) => validarCombinacao(modalidade, combinacao))) {
    return res.status(400).json({
      error: `Cada jogo deve ter ${modalidade.dezenasPorJogo} dezenas diferentes entre 1 e ${modalidade.totalNumeros}.`,
    });
  }
  if (origem !== undefined && !origensValidas.includes(origem)) {
    return res.status(400).json({ error: "Origem do jogo inválida." });
  }

  const usuarioId = res.locals.usuario.id;
  const novos = jogosAcompanhadosRepository.adicionar(usuarioId, modalidade.id, combinacoes, concursoBase, origem);
  return res.status(201).json({
    message: "Jogos selecionados salvos para acompanhamento.",
    novos,
    jogos: jogosAcompanhadosRepository.comDesempenho(usuarioId, modalidade.id, resultados),
  });
});

app.delete("/api/jogos-acompanhados/:id", (req, res) => {
  const removido = jogosAcompanhadosRepository.remover(res.locals.usuario.id, req.params.id);
  return res.json({
    message: removido ? "Jogo removido do acompanhamento." : "Jogo não encontrado.",
    removido,
  });
});

app.post("/analisar-combinacao", (req, res) => {
  const { modalidade, resultados, analise } = contexto(res);
  const { combinacao } = req.body;
  console.log("Recebido:", combinacao);

  if (!Array.isArray(combinacao) || combinacao.length !== modalidade.dezenasPorJogo) {
    return res
      .status(400)
      .json({ error: `Combinacao inválida. Deve conter ${modalidade.dezenasPorJogo} números.` });
  }
  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado. Faça upload dos concursos primeiro." });
  }

  const ultimoConcurso = [...resultados].sort((a, b) => b.concurso - a.concurso)[0].dezenas;
  return res.json(analise.analisar(combinacao, ultimoConcurso));
});

app.get("/debug", (_req, res) => {
  const { resultados } = contexto(res);
  return res.json({
    totalConcursos: resultados.length,
    ultimoConcurso: resultados[resultados.length - 1] || null,
  });
});

app.get("/melhores-combinacoes", (_req, res) => {
  const { resultados, analise } = contexto(res);
  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado." });
  }
  return res.json(analise.analisarUltimos(resultados));
});

app.post("/sincronizar-resultados", async (_req, res) => {
  const ctx = contexto(res);
  try {
    const quantidadeAntes = ctx.resultados.length;
    await sincronizarResultados(ctx);
    return res.json({
      message: "Resultados sincronizados com sucesso.",
      novosResultados: ctx.resultados.length - quantidadeAntes,
      total: ctx.resultados.length,
    });
  } catch (error) {
    console.error("Erro ao sincronizar resultados:", error);
    return res.status(502).json({ error: "Não foi possível consultar os resultados da Caixa." });
  }
});

app.get("/simulador", (_req, res) => {
  const { resultados, simulador } = contexto(res);
  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado." });
  }

  try {
    return res.json(simulador.gerar(resultados));
  } catch (error) {
    return res.status(400).json({ error: (error as Error).message });
  }
});

app.get("/api/backtest", (req, res) => {
  const concursos = Number(req.query.concursos ?? 200);
  const jogosPorConcurso = Number(req.query.jogos ?? 10);
  if (!Number.isInteger(concursos) || concursos < 20 || concursos > 500) {
    return res.status(400).json({ error: "Escolha entre 20 e 500 concursos." });
  }
  if (!Number.isInteger(jogosPorConcurso) || jogosPorConcurso < 1 || jogosPorConcurso > 20) {
    return res.status(400).json({ error: "Escolha entre 1 e 20 jogos por concurso." });
  }

  try {
    const { resultados, backtest } = contexto(res);
    return res.json(backtest.executar(resultados, { concursos, jogosPorConcurso }));
  } catch (error) {
    return res.status(400).json({ error: (error as Error).message });
  }
});

app.post("/api/fechamento", (req, res) => {
  const { fechamento: fechamentoService } = contexto(res);
  const { dezenas, condicao, garantia } = req.body || {};
  const opcoes = { dezenas: Array.isArray(dezenas) ? dezenas : [], condicao, garantia };
  const erro = fechamentoService.validar(opcoes);
  if (erro) return res.status(400).json({ error: erro });

  try {
    return res.json(fechamentoService.gerar(opcoes));
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

app.post("/desdobramentos", (req, res) => {
  const { modalidade, desdobramento } = contexto(res);
  const { dezenasPorJogo, totalNumeros } = modalidade;
  const { escolhidas, excluidas } = req.body;

  if (!Array.isArray(escolhidas) || escolhidas.length < dezenasPorJogo || escolhidas.length > totalNumeros) {
    return res.status(400).json({ error: `Escolha entre ${dezenasPorJogo} e ${totalNumeros} números.` });
  }
  if (!Array.isArray(excluidas) || excluidas.length > 5) {
    return res.status(400).json({ error: "Você pode excluir no máximo 5 números." });
  }

  const restantes = escolhidas.filter((numero: number) => !excluidas.includes(numero));
  if (restantes.length < dezenasPorJogo) {
    return res.status(400).json({ error: `Sobram menos de ${dezenasPorJogo} números após exclusões.` });
  }

  try {
    return res.json(desdobramento.gerar(escolhidas, excluidas));
  } catch (error) {
    return res.status(400).json({ error: (error as Error).message });
  }
});

app.post("/upload-resultados", somenteAdmin, upload.single("arquivo"), (req: any, res) => {
  const ctx = contexto(res);
  const filePath = req.file?.path;
  if (!filePath) return res.status(400).json({ error: "Arquivo não enviado." });

  try {
    const importados = ctx.planilha.importar(filePath);
    ctx.repositorio.substituir(importados);
    ctx.resultados = importados;
    return res.json({ message: "Resultados carregados com sucesso.", total: importados.length });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Erro ao processar a planilha." });
  }
});

app.listen(PORT, () => {
  console.log(`Backend rodando na porta ${PORT}`);
  atribuirJogosLegados();
  removerCadastrosExpirados();
  setInterval(removerCadastrosExpirados, 30 * 1000);
  sincronizarTodas("automática");
  setInterval(() => sincronizarTodas("periódica"), intervaloSincronizacao);
});
