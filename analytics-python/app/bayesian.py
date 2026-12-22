"""Inferência bayesiana sobre a taxa de saída de cada dezena.

Modelo: em cada concurso a dezena i sai com probabilidade θᵢ. Sob sorteio justo, θᵢ = d/n para todas.
Priori Beta centrada em d/n com "força" equivalente a `forca_priori` concursos: quanto maior, mais
evidência é preciso para a posteriori se afastar do sorteio justo. A posteriori é Beta conjugada.

O fator de Bayes compara, para cada dezena, a hipótese "θᵢ = d/n" (sorteio justo) contra
"θᵢ ~ Beta(priori)" (a dezena tem taxa própria). Escala usual (Kass & Raftery): log10 BF₀₁ acima de
0,5 é evidência a favor do sorteio justo; abaixo de −0,5, a favor de uma taxa própria.

As dezenas de um mesmo concurso não são independentes (a soma é fixa em d); tratar cada dezena
separadamente é uma aproximação, conservadora para o que se quer saber aqui.
"""
from __future__ import annotations

import numpy as np
from scipy import special, stats

from .statistical_tests import _f


def _log_beta_binomial(x: np.ndarray, n: int, a: float, b: float) -> np.ndarray:
    return special.gammaln(n + 1) - special.gammaln(x + 1) - special.gammaln(n - x + 1) + special.betaln(x + a, n - x + b) - special.betaln(a, b)


def analisar_dezenas(matriz: np.ndarray, forca_priori: float = 100.0, janela: int | None = None) -> dict:
    """`matriz`: booleana (concursos, n), cronológica. `janela`: usa só os últimos N concursos."""
    if janela:
        matriz = matriz[-janela:]
    concursos, n = matriz.shape
    d = int(matriz[0].sum())
    p0 = d / n
    a0, b0 = p0 * forca_priori, (1 - p0) * forca_priori

    x = matriz.sum(axis=0).astype(float)
    a, b = a0 + x, b0 + concursos - x
    posteriori = stats.beta(a, b)
    media = a / (a + b)
    baixo, alto = posteriori.ppf(0.025), posteriori.ppf(0.975)
    p_acima = posteriori.sf(p0)

    log_h0 = stats.binom.logpmf(x, concursos, p0)
    log_h1 = _log_beta_binomial(x, concursos, a0, b0)
    log10_bf01 = (log_h0 - log_h1) / np.log(10)

    dezenas = []
    for i in range(n):
        dezenas.append(
            {
                "dezena": i + 1,
                "saidas": int(x[i]),
                "taxaObservada": float(x[i] / concursos),
                "mediaPosteriori": float(media[i]),
                "ic95": [float(baixo[i]), float(alto[i])],
                "probAcimaDoJusto": float(p_acima[i]),
                "log10FatorBayesJusto": _f(log10_bf01[i]),
                "contemJusto": bool(baixo[i] <= p0 <= alto[i]),
            }
        )

    # Probabilidade, sob a posteriori conjunta, de que a dezena seja a de maior taxa: mostra quanto
    # a "dezena mais quente" é distinguível das demais.
    rng = np.random.default_rng(0)
    amostras = rng.beta(a, b, size=(20_000, n))
    prob_maior = np.bincount(amostras.argmax(axis=1), minlength=n) / len(amostras)
    for i, item in enumerate(dezenas):
        item["probSerAMaisFrequente"] = float(prob_maior[i])

    fora_do_intervalo = sum(not item["contemJusto"] for item in dezenas)
    favor_justo = sum((item["log10FatorBayesJusto"] or 0) > 0.5 for item in dezenas)
    favor_propria = sum((item["log10FatorBayesJusto"] or 0) < -0.5 for item in dezenas)
    return {
        "concursos": int(concursos),
        "taxaJusta": p0,
        "forcaPriori": forca_priori,
        "dezenas": dezenas,
        "resumo": {
            "foraDoIntervalo": fora_do_intervalo,
            # Sob sorteio justo, ~5% das dezenas ficam fora do intervalo de 95% por acaso.
            "foraEsperadoPorAcaso": round(0.05 * n, 1),
            "evidenciaSorteioJusto": favor_justo,
            "evidenciaTaxaPropria": favor_propria,
            "inconclusivas": n - favor_justo - favor_propria,
            "maiorProbSerAMaisFrequente": float(prob_maior.max()),
        },
    }
