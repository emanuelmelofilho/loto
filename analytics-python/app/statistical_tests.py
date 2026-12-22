"""Testes de significância, intervalos de confiança e correção para múltiplas comparações."""
from __future__ import annotations

import numpy as np
from scipy import stats

ALFA = 0.05


def _f(valor) -> float | None:
    """float JSON-seguro (NaN/inf viram None)."""
    valor = float(valor)
    return valor if np.isfinite(valor) else None


def intervalo_bootstrap(
    valores: np.ndarray, rng: np.random.Generator, reamostras: int = 5000, nivel: float = 0.95, estatistica=np.mean
) -> tuple[float, float]:
    """Intervalo percentil por bootstrap. Cada elemento de `valores` é uma unidade independente
    (aqui, um concurso), então os jogos de um mesmo sorteio nunca são reamostrados separadamente."""
    valores = np.asarray(valores, dtype=float)
    if len(valores) < 2:
        return (float("nan"), float("nan"))
    indices = rng.integers(0, len(valores), size=(reamostras, len(valores)))
    amostras = estatistica(valores[indices], axis=1)
    cauda = (1 - nivel) / 2
    return float(np.quantile(amostras, cauda)), float(np.quantile(amostras, 1 - cauda))


def intervalo_t(valores: np.ndarray, nivel: float = 0.95) -> tuple[float, float]:
    valores = np.asarray(valores, dtype=float)
    if len(valores) < 2:
        return (float("nan"), float("nan"))
    erro = stats.sem(valores)
    if erro == 0:
        media = float(valores.mean())
        return (media, media)
    return tuple(float(v) for v in stats.t.interval(nivel, len(valores) - 1, loc=valores.mean(), scale=erro))


def comparar_pareado(diferencas: np.ndarray, rng: np.random.Generator) -> dict:
    """Diferenças por concurso (gerador − referência). Teste t pareado, Wilcoxon e IC 95%.

    O teste é bilateral: tanto "acima" quanto "abaixo" do aleatório contam como diferença.
    """
    d = np.asarray(diferencas, dtype=float)
    n = len(d)
    media = float(d.mean()) if n else float("nan")
    resultado = {
        "n": n,
        "diferencaMedia": _f(media),
        "desvio": _f(d.std(ddof=1)) if n > 1 else None,
        "ic95T": [_f(v) for v in intervalo_t(d)],
        "ic95Bootstrap": [_f(v) for v in intervalo_bootstrap(d, rng)],
        "pValorT": None,
        "pValorWilcoxon": None,
        "tamanhoEfeito": None,
    }
    if n > 1 and np.any(d != d[0]):
        resultado["pValorT"] = _f(stats.ttest_1samp(d, 0.0).pvalue)
        # d de Cohen para amostras pareadas: diferença média em desvios-padrão.
        resultado["tamanhoEfeito"] = _f(media / d.std(ddof=1))
    if n > 1 and np.any(d != 0):
        resultado["pValorWilcoxon"] = _f(stats.wilcoxon(d, zero_method="zsplit").pvalue)
    return resultado


def holm(p_valores: list[float | None]) -> list[float | None]:
    """Holm-Bonferroni: controla a probabilidade de qualquer falso positivo (FWER)."""
    validos = [(i, p) for i, p in enumerate(p_valores) if p is not None]
    m = len(validos)
    ajustados: list[float | None] = [None] * len(p_valores)
    maximo = 0.0
    for posicao, (i, p) in enumerate(sorted(validos, key=lambda par: par[1])):
        maximo = max(maximo, min(1.0, (m - posicao) * p))
        ajustados[i] = maximo
    return ajustados


def benjamini_hochberg(p_valores: list[float | None]) -> list[float | None]:
    """Benjamini-Hochberg: controla a proporção esperada de falsos positivos entre os achados (FDR)."""
    validos = [(i, p) for i, p in enumerate(p_valores) if p is not None]
    m = len(validos)
    ajustados: list[float | None] = [None] * len(p_valores)
    minimo = 1.0
    for posicao, (i, p) in reversed(list(enumerate(sorted(validos, key=lambda par: par[1])))):
        minimo = min(minimo, p * m / (posicao + 1))
        ajustados[i] = min(1.0, minimo)
    return ajustados


def corrigir(nomes: list[str], p_valores: list[float | None], alfa: float = ALFA) -> list[dict]:
    """Tabela de comparações com p bruto, Holm e BH; `significativo` usa o Holm (o mais conservador)."""
    p_holm = holm(p_valores)
    p_bh = benjamini_hochberg(p_valores)
    return [
        {
            "comparacao": nome,
            "pValor": p,
            "pHolm": ph,
            "qBH": pb,
            "significativoBruto": p is not None and p < alfa,
            "significativo": ph is not None and ph < alfa,
        }
        for nome, p, ph, pb in zip(nomes, p_valores, p_holm, p_bh)
    ]


def uniformidade_dezenas(matriz: np.ndarray) -> dict:
    """Qui-quadrado das frequências contra "todas as dezenas têm a mesma chance".

    Em cada concurso saem d dezenas distintas de n, então as contagens não são multinomiais:
    o X² de Pearson tem média n − d (não n − 1). O fator (n − 1)/(n − d) corrige isso e deixa
    a estatística com distribuição aproximadamente χ² com n − 1 graus de liberdade.
    """
    concursos, n = matriz.shape
    d = int(matriz[0].sum())
    observados = matriz.sum(axis=0).astype(float)
    esperado = concursos * d / n
    x2 = float(((observados - esperado) ** 2 / esperado).sum())
    corrigido = x2 * (n - 1) / (n - d)
    p = float(stats.chi2.sf(corrigido, n - 1))

    # Teste por dezena: proporção de concursos em que ela saiu contra d/n (binomial exato).
    p0 = d / n
    p_dezenas = [float(stats.binomtest(int(x), concursos, p0).pvalue) for x in observados]
    z = (observados - esperado) / np.sqrt(concursos * p0 * (1 - p0))
    return {
        "concursos": int(concursos),
        "esperadoPorDezena": esperado,
        "estatistica": corrigido,
        "grausLiberdade": n - 1,
        "pValor": p,
        "observados": observados.astype(int).tolist(),
        "z": z.tolist(),
        "pValoresDezenas": p_dezenas,
        "pHolm": holm(p_dezenas),
        "qBH": benjamini_hochberg(p_dezenas),
    }


def independencia_consecutivos(matriz: np.ndarray) -> dict:
    """Quantas dezenas se repetem de um concurso para o seguinte, contra a hipergeométrica esperada."""
    concursos, n = matriz.shape
    d = int(matriz[0].sum())
    repeticoes = (matriz[1:] & matriz[:-1]).sum(axis=1)
    k = np.arange(d + 1)
    p = stats.hypergeom(M=n, n=d, N=d).pmf(k)
    observados = np.bincount(repeticoes, minlength=d + 1).astype(float)
    esperados = p * len(repeticoes)
    # Agrupa as caudas até cada célula esperar pelo menos 5, condição do qui-quadrado.
    obs_grupos, esp_grupos, atual_o, atual_e = [], [], 0.0, 0.0
    for o, e in zip(observados, esperados):
        atual_o, atual_e = atual_o + o, atual_e + e
        if atual_e >= 5:
            obs_grupos.append(atual_o)
            esp_grupos.append(atual_e)
            atual_o = atual_e = 0.0
    if atual_e and esp_grupos:
        obs_grupos[-1] += atual_o
        esp_grupos[-1] += atual_e
    if len(esp_grupos) >= 2:
        resultado = stats.chisquare(obs_grupos, esp_grupos)
        estatistica, p_valor, gl = float(resultado.statistic), float(resultado.pvalue), len(esp_grupos) - 1
    else:
        estatistica, p_valor, gl = None, None, 0
    return {
        "mediaObservada": float(repeticoes.mean()) if len(repeticoes) else None,
        "mediaEsperada": d * d / n,
        "estatistica": estatistica,
        "grausLiberdade": gl,
        "pValor": p_valor,
        "distribuicao": [
            {"repetidas": int(i), "observado": int(o), "esperado": float(e)} for i, (o, e) in enumerate(zip(observados, esperados))
        ],
    }
