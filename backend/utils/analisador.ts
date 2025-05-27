type ResultadoAnalise = {
  soma: number;
  pares: number;
  impares: number;
  primos: number;
  repetidosComUltimoConcurso: number;
  scoreHeuristico: number;
};

const PRIMOS = [2, 3, 5, 7, 11, 13, 17, 19, 23];

export function analisarCombinacao(combinacao: number[], ultimoConcurso: number[]): ResultadoAnalise {
  const soma = combinacao.reduce((acc, n) => acc + n, 0);
  const pares = combinacao.filter(n => n % 2 === 0).length;
  const impares = 15 - pares;
  const primos = combinacao.filter(n => PRIMOS.includes(n)).length;
  const repetidosComUltimoConcurso = combinacao.filter(n => ultimoConcurso.includes(n)).length;

  const scoreHeuristico =
    (soma >= 180 && soma <= 220 ? 20 : 0) +
    (pares >= 6 && pares <= 9 ? 20 : 0) +
    (primos >= 4 && primos <= 6 ? 15 : 0) +
    (repetidosComUltimoConcurso <= 6 ? 15 : 0);

  return {
    soma,
    pares,
    impares,
    primos,
    repetidosComUltimoConcurso,
    scoreHeuristico,
  };
}