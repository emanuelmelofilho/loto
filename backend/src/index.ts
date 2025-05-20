// src/index.ts
import express from 'express';
import bodyParser from 'body-parser';
import multer from 'multer';
import * as XLSX from 'xlsx';
import fs from 'fs';

const DB_PATH = './db.json';

const app = express();
const PORT = 5000;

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
      const bolas = linha.slice(2, 17)
                        .map(v => Number(v))
                        .filter(num => !isNaN(num));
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