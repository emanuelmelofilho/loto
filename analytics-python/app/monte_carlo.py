"""Simulações de Monte Carlo.

1. Teste de permutação dos sorteios: mantém exatamente os jogos que o gerador produziu e troca o
   sorteio real de cada concurso por sorteios aleatórios. Se o gerador não "enxerga" nada do
   próximo resultado, o sorteio real é só mais um entre os simulados, e a posição dele na
   distribuição dá um p-valor que respeita a estrutura da carteira (jogos parecidos entre si,
   variância própria) sem supor normalidade.

2. Risco financeiro: distribuição do resultado líquido de quem joga g jogos por concurso durante
   C concursos, sob sorteio justo e jogos independentes.
"""
from __future__ import annotations

import numpy as np

from . import probability
from .modalidades import Modalidade


def _sorteios_aleatorios(rng: np.random.Generator, quantidade: tuple[int, ...], n: int, d: int) -> np.ndarray:
    """Sorteios uniformes de d dezenas entre n, como matriz booleana (..., n)."""
    chaves = rng.random((*quantidade, n))
    limite = np.partition(chaves, d - 1, axis=-1)[..., d - 1 : d]
    return chaves <= limite


def teste_permutacao_sorteios(
    jogos: np.ndarray,
    sorteios_reais: np.ndarray,
    modalidade: Modalidade,
    simulacoes: int,
    rng: np.random.Generator,
    premios: dict[int, float] | None = None,
    lote: int | None = None,
) -> dict:
    """`jogos`: (sementes, concursos, jogos, n) booleano; `sorteios_reais`: (concursos, n) booleano."""
    n, d = modalidade.total_numeros, modalidade.dezenas_por_jogo
    tabela = probability.tabela_premios(modalidade, premios)
    faixas = np.zeros(d + 1, dtype=bool)
    faixas[list(modalidade.faixas_premio)] = True

    # Cada concurso vira (jogos de todas as sementes, n); o sorteio é comum a todas as sementes.
    s, c, g, _ = jogos.shape
    por_concurso = np.ascontiguousarray(jogos.transpose(1, 0, 2, 3).reshape(c, s * g, n)).astype(np.float32)
    # Cada simulação ocupa c·s·g acertos; o lote mantém a memória em dezenas de MB no pior caso.
    lote = lote or max(1, min(200, 2_000_000 // (c * s * g)))

    def estatisticas(sorteios: np.ndarray) -> np.ndarray:
        """`sorteios`: (r, c, n). Retorna (r, 3): média de acertos, taxa de premiados e prêmio médio."""
        acertos = np.einsum("cjn,rcn->rcj", por_concurso, sorteios.astype(np.float32)).round().astype(int)
        return np.stack(
            [acertos.mean(axis=(1, 2)), faixas[acertos].mean(axis=(1, 2)), tabela[acertos].mean(axis=(1, 2))], axis=1
        )

    observado = estatisticas(sorteios_reais[None])[0]
    nulos = []
    for inicio in range(0, simulacoes, lote):
        quantos = min(lote, simulacoes - inicio)
        nulos.append(estatisticas(_sorteios_aleatorios(rng, (quantos, c), n, d)))
    nulo = np.vstack(nulos)

    esperados = np.array(
        [
            probability.media_acertos(modalidade),
            probability.probabilidade_premio(modalidade),
            float(probability.distribuicao_acertos(modalidade) @ tabela),
        ]
    )

    def resumo(indice: int) -> dict:
        valores = nulo[:, indice]
        # Bilateral: quão longe do esperado o real ficou, comparado com as simulações.
        distancia_real = abs(observado[indice] - esperados[indice])
        extremos = int((np.abs(valores - esperados[indice]) >= distancia_real - 1e-12).sum())
        return {
            "observado": float(observado[indice]),
            "esperado": float(esperados[indice]),
            "mediaNula": float(valores.mean()),
            "percentilObservado": float((valores < observado[indice]).mean()),
            "faixaNula95": [float(np.quantile(valores, 0.025)), float(np.quantile(valores, 0.975))],
            "pValor": (extremos + 1) / (len(valores) + 1),
            "histograma": _histograma(valores),
        }

    return {
        "simulacoes": int(simulacoes),
        "acertos": resumo(0),
        "premiados": resumo(1),
        "premioMedio": resumo(2),
    }


def _histograma(valores: np.ndarray, faixas: int = 30) -> list[dict]:
    contagem, bordas = np.histogram(valores, bins=faixas)
    return [
        {"inicio": float(bordas[i]), "fim": float(bordas[i + 1]), "quantidade": int(contagem[i])} for i in range(len(contagem))
    ]


def simular_financeiro(
    modalidade: Modalidade,
    *,
    concursos: int,
    jogos_por_concurso: int,
    simulacoes: int,
    premios: dict[int, float] | None,
    rng: np.random.Generator,
) -> dict:
    """Resultado líquido de jogar `jogos_por_concurso` apostas mínimas em cada um de `concursos` sorteios."""
    n, d = modalidade.total_numeros, modalidade.dezenas_por_jogo
    tabela = probability.tabela_premios(modalidade, premios)
    custo = concursos * jogos_por_concurso * modalidade.preco_aposta
    maior_faixa = max(modalidade.faixas_premio)
    faixas_fixas = list(modalidade.premios_fixos)

    liquidos = np.empty(simulacoes)
    so_fixos = np.empty(simulacoes) if faixas_fixas else None
    acertou_maior = np.zeros(simulacoes, dtype=bool)
    premiados = np.empty(simulacoes)
    tabela_fixos = np.where(np.isin(np.arange(d + 1), faixas_fixas), tabela, 0.0)
    lote = max(1, 2_000_000 // max(1, concursos * jogos_por_concurso))
    for inicio in range(0, simulacoes, lote):
        fim = min(simulacoes, inicio + lote)
        acertos = rng.hypergeometric(d, n - d, d, size=(fim - inicio, concursos * jogos_por_concurso))
        liquidos[inicio:fim] = tabela[acertos].sum(axis=1) - custo
        if so_fixos is not None:
            so_fixos[inicio:fim] = tabela_fixos[acertos].sum(axis=1) - custo
        acertou_maior[inicio:fim] = (acertos == maior_faixa).any(axis=1)
        premiados[inicio:fim] = np.isin(acertos, modalidade.faixas_premio).sum(axis=1)

    p = probability.distribuicao_acertos(modalidade)
    apostas = concursos * jogos_por_concurso
    esperado = float(apostas * (p @ tabela) - custo)

    def percentis(valores: np.ndarray) -> dict:
        return {f"p{q}": float(np.percentile(valores, q)) for q in (1, 5, 25, 50, 75, 95, 99)}

    resultado = {
        "concursos": concursos,
        "jogosPorConcurso": jogos_por_concurso,
        "simulacoes": simulacoes,
        "apostas": apostas,
        "custoTotal": custo,
        "liquidoEsperado": esperado,
        "liquidoMedioSimulado": float(liquidos.mean()),
        "probLucro": float((liquidos > 0).mean()),
        "probPerderTudo": float((liquidos <= -custo).mean()),
        "percentis": percentis(liquidos),
        "histograma": _histograma(np.clip(liquidos, None, np.percentile(liquidos, 99))),
        "probMaiorFaixa": float(acertou_maior.mean()),
        "probMaiorFaixaExata": float(1 - (1 - p[maior_faixa]) ** apostas),
        "premiadosMedio": float(premiados.mean()),
        "premios": {int(k): float(tabela[k]) for k in modalidade.faixas_premio},
        "precoAposta": modalidade.preco_aposta,
    }
    if so_fixos is not None:
        # Sem as faixas por rateio (valores incertos), o resultado depende só dos prêmios fixos.
        resultado["soPremiosFixos"] = {
            "faixas": faixas_fixas,
            "liquidoMedio": float(so_fixos.mean()),
            "probLucro": float((so_fixos > 0).mean()),
            "percentis": percentis(so_fixos),
        }
    return resultado
