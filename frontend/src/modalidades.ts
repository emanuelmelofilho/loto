// frontend/src/modalidades.ts
// Mantenha em sincronia com backend/src/modalidades.ts.
import { createContext, useContext } from 'react';

export type IdModalidade = 'lotofacil' | 'megasena' | 'quina';

type Faixa = [number, number];

export type Modalidade = {
  id: IdModalidade;
  nome: string;
  descricao: string;
  totalNumeros: number;
  dezenasPorJogo: number;
  // Pontuações premiadas, da menor para a maior.
  faixasPremio: number[];
  colunasVolante: number;
  fechamento: { minDezenas: number; maxDezenas: number };
  referencias: { soma: Faixa; pares: Faixa; primos: Faixa; moldura: Faixa; repetidos: Faixa };
  premioMaximo: string;
  // Só a Lotofácil tem o conjunto "mágico" da matriz de análise.
  conjuntoMagico?: number[];
  // Tons da cor oficial da Caixa, usados onde a classe `marca-*` não chega (gráficos).
  cores: { principal: string; escura: string; clara: string };
};

export const MODALIDADES: Record<IdModalidade, Modalidade> = {
  lotofacil: {
    id: 'lotofacil',
    nome: 'Lotofácil',
    descricao: 'Marque 15 dezenas entre 25. Prêmios a partir de 11 acertos.',
    totalNumeros: 25,
    dezenasPorJogo: 15,
    faixasPremio: [11, 12, 13, 14, 15],
    colunasVolante: 5,
    fechamento: { minDezenas: 16, maxDezenas: 20 },
    referencias: { soma: [180, 220], pares: [6, 9], primos: [4, 6], moldura: [9, 11], repetidos: [8, 10] },
    premioMaximo: '15 pontos!',
    conjuntoMagico: [5, 6, 7, 12, 13, 14, 19, 20, 21],
    cores: { principal: '#930089', escura: '#62005c', clara: '#d25bc8' },
  },
  megasena: {
    id: 'megasena',
    nome: 'Mega-Sena',
    descricao: 'Marque 6 dezenas entre 60. Prêmios na quadra, quina e sena.',
    totalNumeros: 60,
    dezenasPorJogo: 6,
    faixasPremio: [4, 5, 6],
    colunasVolante: 10,
    fechamento: { minDezenas: 7, maxDezenas: 20 },
    referencias: { soma: [140, 225], pares: [2, 4], primos: [1, 3], moldura: [2, 4], repetidos: [0, 1] },
    premioMaximo: 'Sena!',
    cores: { principal: '#209869', escura: '#166246', clara: '#3db583' },
  },
  quina: {
    id: 'quina',
    nome: 'Quina',
    descricao: 'Marque 5 dezenas entre 80. Prêmios a partir de 2 acertos.',
    totalNumeros: 80,
    dezenasPorJogo: 5,
    faixasPremio: [2, 3, 4, 5],
    colunasVolante: 10,
    fechamento: { minDezenas: 6, maxDezenas: 20 },
    referencias: { soma: [150, 255], pares: [2, 3], primos: [1, 2], moldura: [1, 3], repetidos: [0, 1] },
    premioMaximo: 'Quina!',
    cores: { principal: '#260085', escura: '#190058', clara: '#6a4fd6' },
  },
};

export const LISTA_MODALIDADES = Object.values(MODALIDADES);

export const ehIdModalidade = (valor: unknown): valor is IdModalidade =>
  typeof valor === 'string' && Object.prototype.hasOwnProperty.call(MODALIDADES, valor);

// As páginas de cada produto ficam em /<modalidade>/..., então a URL diz qual API consultar.
export const modalidadeDaUrl = (): IdModalidade | null => {
  const segmento = window.location.pathname.split('/')[1];
  return ehIdModalidade(segmento) ? segmento : null;
};

export const universo = (modalidade: Modalidade) =>
  Array.from({ length: modalidade.totalNumeros }, (_, i) => i + 1);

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

export const ModalidadeContexto = createContext<Modalidade>(MODALIDADES.lotofacil);

export const useModalidade = () => useContext(ModalidadeContexto);
