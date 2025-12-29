// src/index.ts
import express from "express";
import bodyParser from "body-parser";
import multer from "multer";
import * as XLSX from "xlsx";
import fs from "fs";
import cors from "cors";

const DB_PATH = "./db.json";

const app = express();
const PORT = 5000;

app.use(cors());
app.use(bodyParser.json());

const upload = multer({ dest: "uploads/" });

// ==============================
// Tipos e “DB” em disco
// ==============================
type ResultadoConcurso = {
  concurso: number;
  dezenas: number[];
};

// Variável dinâmica para armazenar os resultados carregados
let resultados: ResultadoConcurso[] = carregarResultadosDoDisco();

// ==============================
// Utilitários
// ==============================
function calcularCombinacoes(n: number, k: number): number {
  if (k > n) return 0;
  let res = 1;
  for (let i = 1; i <= k; i++) {
    res *= (n - i + 1) / i;
  }
  return Math.round(res);
}

function combinations(arr: number[], k: number): number[][] {
  const result: number[][] = [];
  function combine(start: number, path: number[]) {
    if (path.length === k) {
      result.push([...path]);
      return;
    }
    for (let i = start; i < arr.length; i++) {
      combine(i + 1, [...path, arr[i]]);
    }
  }
  combine(0, []);
  return result;
}

function apenasDezenas(): number[][] {
  return resultados.map((r) => r.dezenas);
}

function calcularFrequencia() {
  const freq: Record<number, number> = {};
  apenasDezenas()
    .flat()
    .forEach((num) => {
      freq[num] = (freq[num] || 0) + 1;
    });
  return freq;
}

function calcularPorPosicao() {
  const posicoes: Record<number, Record<number, number>> = {};
  apenasDezenas().forEach((linha) => {
    linha.forEach((num, idx) => {
      if (!posicoes[idx + 1]) posicoes[idx + 1] = {};
      posicoes[idx + 1][num] = (posicoes[idx + 1][num] || 0) + 1;
    });
  });
  return posicoes;
}

function calcularRepeticoes() {
  const repeticoes: number[] = [];
  const dz = apenasDezenas();
  for (let i = 1; i < dz.length; i++) {
    const atual = new Set(dz[i]);
    const anterior = new Set(dz[i - 1]);
    const repetidos = [...atual].filter((n) => anterior.has(n)).length;
    repeticoes.push(repetidos);
  }
  return repeticoes;
}

app.get("/estatisticas", (_req, res) => {
  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado ainda." });
  }

  const frequencia = calcularFrequencia();
  const porPosicao = calcularPorPosicao();
  const repeticoes = calcularRepeticoes();
  res.json({ frequencia, porPosicao, repeticoes });
});

const PRIMOS = [2, 3, 5, 7, 11, 13, 17, 19, 23];
const MOLDURA = [1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 25];

function calcularScoreHeuristico(jogo: number[]) {
  let score = 0;

  const soma = jogo.reduce((acc, n) => acc + n, 0);
  if (soma >= 180 && soma <= 220) score += 2;

  const pares = jogo.filter((n) => n % 2 === 0).length;
  if (pares >= 6 && pares <= 9) score += 2;

  const naMoldura = jogo.filter((n) => MOLDURA.includes(n)).length;
  if (naMoldura >= 8 && naMoldura <= 11) score += 1;

  const primos = jogo.filter((n) => PRIMOS.includes(n)).length;
  if (primos >= 3 && primos <= 6) score += 1;

  return score;
}

function analisarCombinacao(combinacao: number[], ultimoConcurso: number[]) {
  const soma = combinacao.reduce((acc, n) => acc + n, 0);
  const pares = combinacao.filter((n) => n % 2 === 0).length;
  const impares = 15 - pares;
  const primos = combinacao.filter((n) => PRIMOS.includes(n)).length;
  const repetidosComUltimoConcurso = combinacao.filter((n) => ultimoConcurso.includes(n)).length;
  const scoreHeuristico = calcularScoreHeuristico(combinacao);

  return {
    soma,
    pares,
    impares,
    primos,
    repetidosComUltimoConcurso,
    scoreHeuristico,
  };
}

app.post("/analisar-combinacao", (req, res) => {
  const { combinacao } = req.body;
  console.log("Recebido:", combinacao);

  if (!Array.isArray(combinacao) || combinacao.length !== 15) {
    return res.status(400).json({ error: "Combinacao inválida. Deve conter 15 números." });
  }

  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado. Faça upload dos concursos primeiro." });
  }

  const ultimoConcurso = resultados[resultados.length - 1].dezenas;
  const resultado = analisarCombinacao(combinacao, ultimoConcurso);

  res.json(resultado);
});

app.get("/debug", (_req, res) => {
  res.json({
    totalConcursos: resultados.length,
    ultimoConcurso: resultados[resultados.length - 1] || null,
  });
});

function gerarCombinacaoAleatoria(): number[] {
  const numeros = Array.from({ length: 25 }, (_, i) => i + 1);
  const embaralhado = numeros.sort(() => Math.random() - 0.5);
  return embaralhado.slice(0, 15).sort((a, b) => a - b);
}

/**
 * ✅ Agora esse endpoint retorna os ÚLTIMOS 15 CONCURSOS (DESC),
 * já analisados, e cada linha vai com o seu "concurso" correto.
 *
 * Formato:
 * [
 *   { concurso: 3573, combinacao: [...], soma, pares, impares, primos, repetidosComUltimoConcurso, scoreHeuristico },
 *   { concurso: 3572, ... },
 *   ...
 * ]
 */
app.get("/melhores-combinacoes", (_req, res) => {
  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado." });
  }

  const ordenadosDesc = [...resultados].sort((a, b) => b.concurso - a.concurso);
  const ultimos15Desc = ordenadosDesc.slice(0, 15);
  const analisados = ultimos15Desc.map((r, idx) => {
    const anteriorNoTempo =
      idx + 1 < ultimos15Desc.length ? ultimos15Desc[idx + 1].dezenas : [];

    const analise = analisarCombinacao(r.dezenas, anteriorNoTempo);

    return {
      concurso: r.concurso,
      combinacao: r.dezenas,
      ...analise,
    };
  });

  res.json({ total: resultados.length, melhores: analisados });
});

function shuffle<T>(arr: T[]) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function sampleK(arr: number[], k: number) {
  return shuffle(arr).slice(0, k);
}

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// ✅ NOVA ROTA: gera 10 jogos com base nos últimos 15 concursos
app.get("/simulador", (_req, res) => {
  if (!resultados || resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado." });
  }

  const ordenadosDesc = [...resultados].sort((a, b) => b.concurso - a.concurso);
  const ultimos15 = ordenadosDesc.slice(0, 15);

  const pool = Array.from(
    new Set(
      ultimos15.flatMap((r) => (Array.isArray(r.dezenas) ? r.dezenas : []))
    )
  ).filter((n) => Number.isFinite(n) && n >= 1 && n <= 25);

  if (pool.length === 0) {
    return res.status(400).json({ error: "Últimos 15 concursos sem dezenas válidas." });
  }

  const jogos: number[][] = [];

  for (let i = 0; i < 10; i++) {
    // 14 números base (aleatórios do pool)
    let base14 = sampleK(pool, Math.min(14, pool.length));

    // garante 14 únicos
    base14 = Array.from(new Set(base14));

    while (base14.length < 14) {
      const candidato = randomInt(1, 25);
      if (!base14.includes(candidato)) base14.push(candidato);
    }

    // 15º número: aleatório 1..25 que NÃO esteja nos 14
    const disponiveis: number[] = [];
    for (let n = 1; n <= 25; n++) {
      if (!base14.includes(n)) disponiveis.push(n);
    }
    const ultimo = disponiveis[Math.floor(Math.random() * disponiveis.length)];

    const jogo = [...base14, ultimo].sort((a, b) => a - b);
    jogos.push(jogo);
  }

  return res.json({
    baseConcursos: ultimos15.map((r) => r.concurso),
    totalBase: ultimos15.length,
    melhores: jogos.map((combinacao) => ({ combinacao })),
  });
});


app.post("/desdobramentos", (req, res) => {
  const { escolhidas, excluidas } = req.body;

  if (!Array.isArray(escolhidas) || escolhidas.length < 15 || escolhidas.length > 25) {
    return res.status(400).json({ error: "Escolha entre 15 e 25 números." });
  }

  if (!Array.isArray(excluidas) || excluidas.length > 5) {
    return res.status(400).json({ error: "Você pode excluir no máximo 5 números." });
  }

  const restantes = escolhidas.filter((num: number) => !excluidas.includes(num));

  if (restantes.length < 15) {
    return res.status(400).json({ error: "Sobram menos de 15 números após exclusões." });
  }

  const totalCombinacoes = calcularCombinacoes(restantes.length, 15);

  if (totalCombinacoes > 1000) {
    return res.status(400).json({
      error: `Essa combinação geraria ${totalCombinacoes} jogos. Tente reduzir a quantidade de números escolhidos.`,
    });
  }

  const jogos = combinations(restantes, 15).map((jogo) => jogo.sort((a, b) => a - b));
  res.json({ total: jogos.length, jogos });
});

app.post("/upload-resultados", upload.single("arquivo"), (req: any, res) => {
  const filePath = req.file.path;

  try {
    const workbook = XLSX.readFile(filePath);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const data: any[] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    const linhas = data.slice(1); // remove cabeçalho

    const parsed: ResultadoConcurso[] = linhas
      .map((linha: any) => {
        // Formato mais comum: [concurso, data, bola1..bola15, ...]
        if (Array.isArray(linha)) {
          const concurso = Number(linha[0]);
          const dezenas = linha
            .slice(2, 17)
            .map((n: any) => Number(n))
            .filter((n: any) => !isNaN(n))
            .sort((a: number, b: number) => a - b);

          if (!concurso || dezenas.length !== 15) return null;
          return { concurso, dezenas };
        }

        // Caso venha em objeto (colunas nomeadas)
        const concurso = Number(linha["concurso"] ?? linha["Concurso"] ?? linha["CONCURSO"]);
        const dezenas: number[] = [];

        for (let i = 1; i <= 15; i++) {
          const v =
            linha[`bola ${i}`] ??
            linha[`BOLA ${i}`] ??
            linha[`Bola ${i}`] ??
            linha[`Dezena ${i}`] ??
            linha[`dezena ${i}`];

          const num = Number(v);
          if (!isNaN(num)) dezenas.push(num);
        }

        const dezenasOrdenadas = dezenas.sort((a, b) => a - b);
        if (!concurso || dezenasOrdenadas.length !== 15) return null;

        return { concurso, dezenas: dezenasOrdenadas };
      })
      .filter(Boolean) as ResultadoConcurso[];

    resultados = parsed;

    // Salva no disco após importar
    salvarResultadosNoDisco(resultados);

    fs.unlinkSync(filePath);
    res.json({ message: "Resultados carregados com sucesso.", total: resultados.length });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Erro ao processar a planilha." });
  }
});

function carregarResultadosDoDisco(): ResultadoConcurso[] {
  if (!fs.existsSync(DB_PATH)) return [];

  const raw = fs.readFileSync(DB_PATH, "utf-8");
  try {
    const parsed = JSON.parse(raw);

    // ✅ formato novo: [{ concurso, dezenas }]
    if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === "object" && parsed[0]?.dezenas) {
      return parsed
        .map((r: any) => ({
          concurso: Number(r.concurso),
          dezenas: (Array.isArray(r.dezenas) ? r.dezenas : []).map((n: any) => Number(n)).filter((n: any) => !isNaN(n)),
        }))
        .filter((r: any) => r.concurso && r.dezenas.length === 15)
        .map((r: any) => ({ ...r, dezenas: r.dezenas.sort((a: number, b: number) => a - b) }));
    }

    // ⚠️ compat: formato antigo number[][]
    // (vai gerar concursos sequenciais apenas para não quebrar o app)
    if (Array.isArray(parsed) && Array.isArray(parsed[0])) {
      return (parsed as number[][])
        .map((dezenas, idx) => ({
          concurso: idx + 1,
          dezenas: (dezenas || []).map((n) => Number(n)).filter((n) => !isNaN(n)).sort((a, b) => a - b),
        }))
        .filter((r) => r.dezenas.length === 15);
    }

    return [];
  } catch (err) {
    console.error("Erro ao ler db.json:", err);
    return [];
  }
}

function salvarResultadosNoDisco(data: ResultadoConcurso[]) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

app.listen(PORT, () => {
  console.log(`Backend rodando na porta ${PORT}`);
});
