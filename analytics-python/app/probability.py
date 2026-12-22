"""Probabilidades exatas de acerto: distribuição hipergeométrica e valor esperado de uma aposta."""
from __future__ import annotations

import numpy as np
from scipy import stats

from .modalidades import Modalidade


def distribuicao_acertos(modalidade: Modalidade) -> np.ndarray:
    """P(k acertos) de um jogo qualquer, para k = 0..dezenas_por_jogo.

    Universo de N dezenas, das quais d são sorteadas; o jogo marca d dezenas.
    """
    n, d = modalidade.total_numeros, modalidade.dezenas_por_jogo
    return stats.hypergeom(M=n, n=d, N=d).pmf(np.arange(d + 1))


def media_acertos(modalidade: Modalidade) -> float:
    n, d = modalidade.total_numeros, modalidade.dezenas_por_jogo
    return d * d / n


def variancia_acertos(modalidade: Modalidade) -> float:
    n, d = modalidade.total_numeros, modalidade.dezenas_por_jogo
    return float(stats.hypergeom(M=n, n=d, N=d).var())


def probabilidade_premio(modalidade: Modalidade) -> float:
    """P(acertar qualquer faixa premiada) em um jogo."""
    p = distribuicao_acertos(modalidade)
    return float(sum(p[f] for f in modalidade.faixas_premio))


def tabela_premios(modalidade: Modalidade, premios: dict[int, float] | None = None) -> np.ndarray:
    """Vetor prêmio[k] em reais, k = 0..dezenas_por_jogo (zero fora das faixas premiadas)."""
    premios = {**modalidade.premios_referencia, **(premios or {})}
    tabela = np.zeros(modalidade.dezenas_por_jogo + 1)
    for faixa in modalidade.faixas_premio:
        tabela[faixa] = float(premios.get(faixa, 0.0))
    return tabela


def retorno_esperado(modalidade: Modalidade, premios: dict[int, float] | None = None) -> dict:
    """Valor esperado de uma aposta mínima: prêmio médio, retorno líquido e percentual devolvido."""
    p = distribuicao_acertos(modalidade)
    tabela = tabela_premios(modalidade, premios)
    premio_medio = float(p @ tabela)
    return {
        "precoAposta": modalidade.preco_aposta,
        "premioEsperado": premio_medio,
        "retornoLiquidoEsperado": premio_medio - modalidade.preco_aposta,
        "percentualDevolvido": premio_medio / modalidade.preco_aposta,
    }


def resumo(modalidade: Modalidade) -> dict:
    p = distribuicao_acertos(modalidade)
    return {
        "probabilidades": {int(k): float(v) for k, v in enumerate(p)},
        "umEm": {int(k): (float(1 / v) if v > 0 else None) for k, v in enumerate(p)},
        "mediaAcertos": media_acertos(modalidade),
        "desvioAcertos": float(np.sqrt(variancia_acertos(modalidade))),
        "probabilidadePremio": probabilidade_premio(modalidade),
    }
