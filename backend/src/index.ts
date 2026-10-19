import express from "express";
import bodyParser from "body-parser";
import multer from "multer";
import cors from "cors";
import { ResultadosRepository } from "./repositories/ResultadosRepository";
import { JogosAcompanhadosRepository } from "./repositories/JogosAcompanhadosRepository";
import { UsuariosRepository } from "./repositories/UsuariosRepository";
import { criarMiddlewareAutenticacao } from "./middlewares/autenticar";
import { AuthService } from "./services/AuthService";
import { AnaliseCombinacaoService } from "./services/AnaliseCombinacaoService";
import { BacktestService } from "./services/BacktestService";
import { DesdobramentoService } from "./services/DesdobramentoService";
import { EstatisticasService } from "./services/EstatisticasService";
import { FechamentoService } from "./services/FechamentoService";
import { PlanilhaResultadosService } from "./services/PlanilhaResultadosService";
import { ResultadosApiService } from "./services/ResultadosApiService";
import { SimuladorService } from "./services/SimuladorService";
import { Usuario } from "./types/Usuario";

const app = express();
const PORT = 5000;
const upload = multer({ dest: "uploads/" });

const resultadosRepository = new ResultadosRepository("./db.json");
const jogosAcompanhadosRepository = new JogosAcompanhadosRepository("./jogos-acompanhados.json");
const usuariosRepository = new UsuariosRepository("./usuarios.json");
const authService = new AuthService("./.auth-secret");
const autenticar = criarMiddlewareAutenticacao(authService, usuariosRepository);
const analiseService = new AnaliseCombinacaoService();
const backtestService = new BacktestService();
const desdobramentoService = new DesdobramentoService();
const estatisticasService = new EstatisticasService();
const fechamentoService = new FechamentoService();
const planilhaService = new PlanilhaResultadosService();
const resultadosApiService = new ResultadosApiService();
const simuladorService = new SimuladorService();
const intervaloSincronizacao = 60 * 60 * 1000;
const emailDonoJogosLegados = (process.env.EMAIL_DONO_JOGOS_LEGADOS || "emanuelmelofilho@gmail.com").toLowerCase();
const regexEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const tamanhoMinimoSenha = 6;
const origensValidas = ["manual", "gerador", "fechamento"];

let resultados = resultadosRepository.listar();
let sincronizacaoEmAndamento = false;

async function sincronizarResultados() {
  if (sincronizacaoEmAndamento) return resultados;

  sincronizacaoEmAndamento = true;
  try {
    const resultadosSincronizados = await resultadosApiService.sincronizar(resultados);
    if (resultadosSincronizados.length !== resultados.length) {
      resultados = resultadosSincronizados;
      resultadosRepository.substituir(resultados);
      console.log(`Resultados sincronizados: ${resultados.length} concursos disponíveis.`);
    }
    return resultados;
  } finally {
    sincronizacaoEmAndamento = false;
  }
}

function ultimoResultado() {
  return resultados.reduce<(typeof resultados)[number] | undefined>(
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

app.use(cors());
app.use(bodyParser.json());

app.post("/api/auth/cadastro", (req, res) => {
  const { nome, email, senha, confirmarSenha } = req.body || {};
  if (typeof nome !== "string" || nome.trim().length < 2) {
    return res.status(400).json({ error: "Informe seu nome." });
  }
  if (typeof email !== "string" || !regexEmail.test(email.trim())) {
    return res.status(400).json({ error: "Informe um e-mail válido." });
  }
  const erroSenha = validarSenha(senha, confirmarSenha);
  if (erroSenha) return res.status(400).json({ error: erroSenha });
  if (usuariosRepository.buscarPorEmail(email)) {
    return res.status(409).json({ error: "Já existe uma conta com este e-mail." });
  }

  const usuario = usuariosRepository.criar(nome, email, authService.gerarHashSenha(senha));
  atribuirJogosLegados();
  return res.status(201).json(respostaSessao(usuario));
});

app.post("/api/auth/login", (req, res) => {
  const { email, senha } = req.body || {};
  const usuario = typeof email === "string" ? usuariosRepository.buscarPorEmail(email) : undefined;
  if (!usuario || typeof senha !== "string" || !authService.verificarSenha(senha, usuario.senhaHash)) {
    return res.status(401).json({ error: "E-mail ou senha inválidos." });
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

app.get("/api/estatisticas", (_req, res) => {
  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado ainda." });
  }
  return res.json(
    estatisticasService.calcular(
      resultados,
      jogosAcompanhadosRepository.comDesempenho(res.locals.usuario.id, resultados)
    )
  );
});

app.get("/api/jogos-acompanhados", (_req, res) => {
  return res.json({ jogos: jogosAcompanhadosRepository.comDesempenho(res.locals.usuario.id, resultados) });
});

app.get("/api/concursos/ultimo", (_req, res) => {
  const ultimo = ultimoResultado();
  if (!ultimo) return res.status(404).json({ error: "Nenhum resultado carregado ainda." });
  return res.json({ ultimo, proximoConcurso: ultimo.concurso + 1 });
});

app.post("/api/jogos-acompanhados", (req, res) => {
  const { combinacoes, origem } = req.body || {};
  // Sem concurso-base informado, o jogo vale para o próximo concurso após o último resultado conhecido.
  const concursoBase = req.body?.concursoBase ?? ultimoResultado()?.concurso;
  if (!Array.isArray(combinacoes) || !Number.isInteger(concursoBase) || concursoBase <= 0) {
    return res.status(400).json({ error: "Informe jogos válidos e o concurso-base." });
  }
  const combinacaoInvalida = combinacoes.some(
    (combinacao: unknown) =>
      !Array.isArray(combinacao) ||
      new Set(combinacao).size !== 15 ||
      combinacao.some((numero) => !Number.isInteger(numero) || numero < 1 || numero > 25)
  );
  if (combinacaoInvalida) {
    return res.status(400).json({ error: "Cada jogo deve ter 15 dezenas diferentes entre 1 e 25." });
  }
  if (origem !== undefined && !origensValidas.includes(origem)) {
    return res.status(400).json({ error: "Origem do jogo inválida." });
  }

  const usuarioId = res.locals.usuario.id;
  const novos = jogosAcompanhadosRepository.adicionar(usuarioId, combinacoes, concursoBase, origem);
  return res.status(201).json({
    message: "Jogos selecionados salvos para acompanhamento.",
    novos,
    jogos: jogosAcompanhadosRepository.comDesempenho(usuarioId, resultados),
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
  const { combinacao } = req.body;
  console.log("Recebido:", combinacao);

  if (!Array.isArray(combinacao) || combinacao.length !== 15) {
    return res.status(400).json({ error: "Combinacao inválida. Deve conter 15 números." });
  }
  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado. Faça upload dos concursos primeiro." });
  }

  const ultimoConcurso = [...resultados].sort((a, b) => b.concurso - a.concurso)[0].dezenas;
  return res.json(analiseService.analisar(combinacao, ultimoConcurso));
});

app.get("/debug", (_req, res) => {
  return res.json({
    totalConcursos: resultados.length,
    ultimoConcurso: resultados[resultados.length - 1] || null,
  });
});

app.get("/melhores-combinacoes", (_req, res) => {
  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado." });
  }
  return res.json(analiseService.analisarUltimos(resultados));
});

app.post("/sincronizar-resultados", async (_req, res) => {
  try {
    const quantidadeAntes = resultados.length;
    await sincronizarResultados();
    return res.json({
      message: "Resultados sincronizados com sucesso.",
      novosResultados: resultados.length - quantidadeAntes,
      total: resultados.length,
    });
  } catch (error) {
    console.error("Erro ao sincronizar resultados:", error);
    return res.status(502).json({ error: "Não foi possível consultar os resultados da Caixa." });
  }
});

app.get("/simulador", (_req, res) => {
  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado." });
  }

  try {
    return res.json(simuladorService.gerar(resultados));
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
    return res.json(backtestService.executar(resultados, { concursos, jogosPorConcurso }));
  } catch (error) {
    return res.status(400).json({ error: (error as Error).message });
  }
});

app.post("/api/fechamento", (req, res) => {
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
  const { escolhidas, excluidas } = req.body;

  if (!Array.isArray(escolhidas) || escolhidas.length < 15 || escolhidas.length > 25) {
    return res.status(400).json({ error: "Escolha entre 15 e 25 números." });
  }
  if (!Array.isArray(excluidas) || excluidas.length > 5) {
    return res.status(400).json({ error: "Você pode excluir no máximo 5 números." });
  }

  const restantes = escolhidas.filter((numero: number) => !excluidas.includes(numero));
  if (restantes.length < 15) {
    return res.status(400).json({ error: "Sobram menos de 15 números após exclusões." });
  }

  try {
    return res.json(desdobramentoService.gerar(escolhidas, excluidas));
  } catch (error) {
    return res.status(400).json({ error: (error as Error).message });
  }
});

app.post("/upload-resultados", upload.single("arquivo"), (req: any, res) => {
  const filePath = req.file?.path;
  if (!filePath) return res.status(400).json({ error: "Arquivo não enviado." });

  try {
    const importados = planilhaService.importar(filePath);
    resultadosRepository.substituir(importados);
    resultados = importados;
    return res.json({ message: "Resultados carregados com sucesso.", total: resultados.length });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "Erro ao processar a planilha." });
  }
});

app.listen(PORT, () => {
  console.log(`Backend rodando na porta ${PORT}`);
  atribuirJogosLegados();
  sincronizarResultados().catch((error) =>
    console.error("Sincronização automática indisponível:", error)
  );
  setInterval(() => {
    sincronizarResultados().catch((error) =>
      console.error("Sincronização periódica indisponível:", error)
    );
  }, intervaloSincronizacao);
});
