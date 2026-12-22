// frontend/src/components/laboratorio/formatos.ts
export const numero = (valor: number | null | undefined, casas = 3) =>
  valor === null || valor === undefined || Number.isNaN(valor)
    ? '–'
    : valor.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

export const sinal = (valor: number | null | undefined, casas = 3) =>
  valor === null || valor === undefined ? '–' : `${valor > 0 ? '+' : ''}${numero(valor, casas)}`;

export const porcentagem = (valor: number | null | undefined, casas = 1) =>
  valor === null || valor === undefined ? '–' : `${numero(valor * 100, casas)}%`;

export const pValor = (valor: number | null | undefined) => {
  if (valor === null || valor === undefined) return '–';
  if (valor < 0.001) return '< 0,001';
  return numero(valor, 3);
};

export const intervalo = (par: (number | null)[] | undefined, casas = 3) =>
  par && par[0] !== null && par[1] !== null ? `${sinal(par[0], casas)} a ${sinal(par[1], casas)}` : '–';

export const reais = (valor: number | null | undefined) =>
  valor === null || valor === undefined
    ? '–'
    : valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: Math.abs(valor) >= 1000 ? 0 : 2 });

export const umEm = (probabilidade: number) =>
  probabilidade > 0 ? `1 em ${Math.round(1 / probabilidade).toLocaleString('pt-BR')}` : '–';
