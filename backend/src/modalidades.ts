// Mantenha em sincronia com frontend/src/modalidades.ts.
export type IdModalidade = "lotofacil" | "megasena" | "quina";

type Faixa = [number, number];

export type Modalidade = {
  id: IdModalidade;
  nome: string;
  totalNumeros: number;
  dezenasPorJogo: number;
  // Pontuações premiadas, da menor para a maior.
  faixasPremio: number[];
  colunasVolante: number;
  fechamento: { minDezenas: number; maxDezenas: number };
  // Faixas típicas dos resultados, usadas pelo score heurístico e pelo raio-x do jogo.
  referencias: { soma: Faixa; pares: Faixa; primos: Faixa; moldura: Faixa; repetidos: Faixa };
  arquivoResultados: string;
};

export const MODALIDADES: Record<IdModalidade, Modalidade> = {
  lotofacil: {
    id: "lotofacil",
    nome: "Lotofácil",
    totalNumeros: 25,
    dezenasPorJogo: 15,
    faixasPremio: [11, 12, 13, 14, 15],
    colunasVolante: 5,
    fechamento: { minDezenas: 16, maxDezenas: 20 },
    referencias: { soma: [180, 220], pares: [6, 9], primos: [4, 6], moldura: [9, 11], repetidos: [8, 10] },
    arquivoResultados: "./db.json",
  },
  megasena: {
    id: "megasena",
    nome: "Mega-Sena",
    totalNumeros: 60,
    dezenasPorJogo: 6,
    faixasPremio: [4, 5, 6],
    colunasVolante: 10,
    fechamento: { minDezenas: 7, maxDezenas: 20 },
    referencias: { soma: [140, 225], pares: [2, 4], primos: [1, 3], moldura: [2, 4], repetidos: [0, 1] },
    arquivoResultados: "./db-megasena.json",
  },
  quina: {
    id: "quina",
    nome: "Quina",
    totalNumeros: 80,
    dezenasPorJogo: 5,
    faixasPremio: [2, 3, 4, 5],
    colunasVolante: 10,
    fechamento: { minDezenas: 6, maxDezenas: 20 },
    referencias: { soma: [150, 255], pares: [2, 3], primos: [1, 2], moldura: [1, 3], repetidos: [0, 1] },
    arquivoResultados: "./db-quina.json",
  },
};

// Jogos e requisições sem modalidade são da Lotofácil, a única que existia antes.
export const MODALIDADE_PADRAO: IdModalidade = "lotofacil";

export const ehIdModalidade = (valor: unknown): valor is IdModalidade =>
  typeof valor === "string" && Object.prototype.hasOwnProperty.call(MODALIDADES, valor);

export const universo = (modalidade: Modalidade) =>
  Array.from({ length: modalidade.totalNumeros }, (_, indice) => indice + 1);

export const ehPrimo = (numero: number) => {
  if (numero < 2) return false;
  for (let divisor = 2; divisor * divisor <= numero; divisor++) if (numero % divisor === 0) return false;
  return true;
};

// Dezenas na borda do volante (primeira/última linha ou coluna).
export const moldura = (modalidade: Modalidade) => {
  const colunas = modalidade.colunasVolante;
  const linhas = Math.ceil(modalidade.totalNumeros / colunas);
  return universo(modalidade).filter((numero) => {
    const linha = Math.floor((numero - 1) / colunas);
    const coluna = (numero - 1) % colunas;
    return linha === 0 || linha === linhas - 1 || coluna === 0 || coluna === colunas - 1;
  });
};

export const combinacoes = (n: number, k: number): number => {
  if (k < 0 || k > n) return 0;
  let resultado = 1;
  for (let indice = 1; indice <= k; indice++) resultado = (resultado * (n - k + indice)) / indice;
  return Math.round(resultado);
};

export const validarCombinacao = (modalidade: Modalidade, combinacao: unknown): combinacao is number[] =>
  Array.isArray(combinacao) &&
  combinacao.length === modalidade.dezenasPorJogo &&
  new Set(combinacao).size === combinacao.length &&
  combinacao.every((numero) => Number.isInteger(numero) && numero >= 1 && numero <= modalidade.totalNumeros);
