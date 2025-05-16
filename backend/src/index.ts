// src/index.ts
import express from 'express';
import bodyParser from 'body-parser';
import multer from 'multer';
import * as XLSX from 'xlsx';
import fs from 'fs';

const app = express();
const PORT = 5000;

app.use(bodyParser.json());

const upload = multer({ dest: 'uploads/' });

// Variável dinâmica para armazenar os resultados carregados
let resultados: number[][] = [
  [1, 2, 5, 6, 9, 10, 11, 13, 14, 16, 18, 20, 23, 24, 25],
  [1, 4, 5, 6, 7, 9, 11, 12, 13, 15, 16, 19, 20, 23, 24],
  [1, 4, 6, 7, 8, 9, 10, 11, 12, 14, 16, 17, 20, 23, 24],
  [1, 2, 4, 5, 8, 10, 12, 13, 16, 17, 18, 19, 23, 24, 25],
  [1, 2, 4, 8, 9, 11, 12, 13, 15, 16, 19, 20, 23, 24, 25]
];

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
  const frequencia = calcularFrequencia();
  const porPosicao = calcularPorPosicao();
  const repeticoes = calcularRepeticoes();
  res.json({ frequencia, porPosicao, repeticoes });
});

app.post('/desdobramentos', (req, res) => {
  const { escolhidas } = req.body;

  if (!Array.isArray(escolhidas) || escolhidas.length !== 20) {
    return res.status(400).json({ error: 'Escolha exatamente 20 números.' });
  }

  const jogos = combinations(escolhidas, 15);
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

    fs.unlinkSync(filePath);
    res.json({ message: 'Resultados carregados com sucesso.', total: resultados.length });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao processar a planilha.' });
  }
});

app.listen(PORT, () => {
  console.log(`Backend rodando na porta ${PORT}`);
});