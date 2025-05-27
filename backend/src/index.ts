// src/index.ts
import express from 'express';
import bodyParser from 'body-parser';
import multer from 'multer';
import * as XLSX from 'xlsx';
import fs from 'fs';
import cors from 'cors';

const DB_PATH = './db.json';

const app = express();
const PORT = 5000;

app.use(cors());
app.use(bodyParser.json());

const upload = multer({ dest: 'uploads/' });

// Variável dinâmica para armazenar os resultados carregados
let resultados: number[][] = carregarResultadosDoDisco();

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

function calcularFrequencia() {
  const freq: Record<number, number> = {};
  resultados.flat().forEach((num) => {
    freq[num] = (freq[num] || 0) + 1;
  });
  return freq;
}

function calcularPorPosicao() {
  const posicoes: Record<number, Record<number, number>> = {};
  resultados.forEach((linha) => {
    linha.forEach((num, idx) => {
      if (!posicoes[idx + 1]) posicoes[idx + 1] = {};
      posicoes[idx + 1][num] = (posicoes[idx + 1][num] || 0) + 1;
    });
  });
  return posicoes;
}

function calcularRepeticoes() {
  const repeticoes: number[] = [];
  for (let i = 1; i < resultados.length; i++) {
    const atual = new Set(resultados[i]);
    const anterior = new Set(resultados[i - 1]);
    const repetidos = [...atual].filter((n) => anterior.has(n)).length;
    repeticoes.push(repetidos);
  }
  return repeticoes;
}

app.get('/estatisticas', (_req, res) => {
  if (resultados.length === 0) {
    return res.status(400).json({ error: 'Nenhum resultado carregado ainda.' });
  }

  const frequencia = calcularFrequencia();
  const porPosicao = calcularPorPosicao();
  const repeticoes = calcularRepeticoes();
  res.json({ frequencia, porPosicao, repeticoes });
});

const PRIMOS = [2, 3, 5, 7, 11, 13, 17, 19, 23];
const MOLDURA = [1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 25];

function calcularScoreIdeal(jogo) {
  let score = 0;

  const soma = jogo.reduce((acc, n) => acc + n, 0);
  if (soma >= 180 && soma <= 220) score += 2;

  const pares = jogo.filter(n => n % 2 === 0).length;
  if (pares >= 6 && pares <= 9) score += 2;

  const naMoldura = jogo.filter(n => MOLDURA.includes(n)).length;
  if (naMoldura >= 8 && naMoldura <= 11) score += 1;

  const primos = jogo.filter(n => PRIMOS.includes(n)).length;
  if (primos >= 3 && primos <= 6) score += 1;

  return score;
}

function analisarCombinacao(combinacao, ultimoConcurso) {
  const soma = combinacao.reduce((acc, n) => acc + n, 0);
  const pares = combinacao.filter(n => n % 2 === 0).length;
  const impares = 15 - pares;
  const primos = combinacao.filter(n => PRIMOS.includes(n)).length;
  const repetidosComUltimoConcurso = combinacao.filter(n => ultimoConcurso.includes(n)).length;
  const scoreIdeal = calcularScoreIdeal(combinacao);

  return {
    soma,
    pares,
    impares,
    primos,
    repetidosComUltimoConcurso,
    scoreIdeal
  };
}


app.post('/analisar-combinacao', (req, res) => {
  const { combinacao } = req.body;
   console.log('Recebido:', combinacao);

  if (!Array.isArray(combinacao) || combinacao.length !== 15) {
    return res.status(400).json({ error: "Combinacao inválida. Deve conter 15 números." });
  }

  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado. Faça upload dos concursos primeiro." });
  }

  const ultimoConcurso = resultados[resultados.length - 1];
  const resultado = analisarCombinacao(combinacao, ultimoConcurso);

  res.json(resultado);
});

app.get('/debug', (_req, res) => {
  res.json({
    totalConcursos: resultados.length,
    ultimoConcurso: resultados[resultados.length - 1] || null
  });
});

function gerarCombinacaoAleatoria(): number[] {
  const numeros = Array.from({ length: 25 }, (_, i) => i + 1);
  const embaralhado = numeros.sort(() => Math.random() - 0.5);
  return embaralhado.slice(0, 15).sort((a, b) => a - b);
}

app.get('/melhores-combinacoes', (req, res) => {
  if (resultados.length === 0) {
    return res.status(400).json({ error: "Nenhum resultado carregado." });
  }

  const ultimoConcurso = resultados[resultados.length - 1];

  const combinacoesAnalisadas = Array.from({ length: 1000 }, () => {
    const combinacao = gerarCombinacaoAleatoria();
    const analise = analisarCombinacao(combinacao, ultimoConcurso);
    return {
      combinacao,
      ...analise
    };
  });

  const melhores = combinacoesAnalisadas
    .sort((a, b) => b.scoreIdeal - a.scoreIdeal)
    .slice(0, 15);

  res.json({ total: 1000, melhores });
});


app.post('/desdobramentos', (req, res) => {
  const { escolhidas, excluidas } = req.body;

  if (!Array.isArray(escolhidas) || escolhidas.length < 15 || escolhidas.length > 25) {
    return res.status(400).json({ error: 'Escolha entre 15 e 25 números.' });
  }

  if (!Array.isArray(excluidas) || excluidas.length > 5) {
    return res.status(400).json({ error: 'Você pode excluir no máximo 5 números.' });
  }

  const restantes = escolhidas.filter(num => !excluidas.includes(num));

  if (restantes.length < 15) {
    return res.status(400).json({ error: 'Sobram menos de 15 números após exclusões.' });
  }

  const totalCombinacoes = calcularCombinacoes(restantes.length, 15);

  if (totalCombinacoes > 1000) {
    return res.status(400).json({ error: `Essa combinação geraria ${totalCombinacoes} jogos. Tente reduzir a quantidade de números escolhidos.` });
  }

  const jogos = combinations(restantes, 15).map(jogo => jogo.sort((a, b) => a - b));
  res.json({ total: jogos.length, jogos });
});

app.post('/upload-resultados', upload.single('arquivo'), (req, res) => {
  const filePath = req.file.path;

  try {
    const workbook = XLSX.readFile(filePath);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    const linhas = data.slice(1); // remove cabeçalho
    resultados = linhas.map((linha: any) => {
    let bolas: number[] = [];

    // Caso seja um array (por posição)
    if (Array.isArray(linha)) {
      bolas = linha.slice(2, 17).map(n => Number(n)).filter(n => !isNaN(n));
    } 
    // Caso seja um objeto com nomes de colunas
    else {
      for (let i = 1; i <= 15; i++) {
        const valor = linha[`bola ${i}`];
        if (!isNaN(valor)) bolas.push(Number(valor));
      }
    }

    return bolas.sort((a, b) => a - b);
  });

    // Salva no disco após importar
    salvarResultadosNoDisco(resultados);

    fs.unlinkSync(filePath);
    res.json({ message: 'Resultados carregados com sucesso.', total: resultados.length });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao processar a planilha.' });
  }
});

function carregarResultadosDoDisco(): number[][] {
  if (fs.existsSync(DB_PATH)) {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    try {
      return JSON.parse(raw);
    } catch (err) {
      console.error('Erro ao ler db.json:', err);
    }
  }
  return [];
}

function salvarResultadosNoDisco(data: number[][]) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
}

app.listen(PORT, () => {
  console.log(`Backend rodando na porta ${PORT}`);
});