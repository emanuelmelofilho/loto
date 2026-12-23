"""Backtest cronológico (walk-forward) do gerador, com várias sementes e avaliação estatística.

Para cada concurso-alvo o gerador só vê os concursos anteriores, como aconteceria de verdade.
A unidade estatística é o concurso: os jogos de um mesmo sorteio não são independentes entre si,
então cada concurso entra como um único valor (a média dos seus jogos) nos testes e intervalos.

Referência principal: a esperança exata da hipergeométrica (d²/n acertos por jogo). Sob sorteio
justo, qualquer jogo — de qualquer gerador — tem essa esperança, porque o sorteio não depende do
que foi apostado. Comparar com ela não tem ruído de amostragem do lado da referência; a comparação
com jogos aleatórios sorteados fica como conferência, no mesmo formato do backtest do Node.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

import numpy as np

from . import monte_carlo, probability
from dataclasses import replace

from .generator import Gerador, ParametrosGerador
from .modalidades import Modalidade
from .statistical_tests import _f, comparar_pareado, corrigir, intervalo_bootstrap

Progresso = Callable[[float, str], None]


def _sem_progresso(_fracao: float, _mensagem: str) -> None:
    return None


@dataclass
class Execucao:
    """Jogos gerados e acertos de uma rodada walk-forward, para todas as sementes."""

    alvos: np.ndarray  # índices (na matriz) dos concursos avaliados
    jogos: np.ndarray  # (sementes, alvos, jogos, n) booleano
    acertos: np.ndarray  # (sementes, alvos, jogos)
    acertos_aleatorios: np.ndarray  # (sementes, alvos, jogos)


def historico_necessario(parametros: ParametrosGerador) -> int:
    return max(parametros.janela_perfis, parametros.janela_base)


def rodar(
    modalidade: Modalidade,
    matriz: np.ndarray,
    alvos: np.ndarray,
    parametros: ParametrosGerador,
    jogos_por_concurso: int,
    sementes: list[int],
    progresso: Progresso = _sem_progresso,
    inicio_progresso: float = 0.0,
    peso_progresso: float = 1.0,
) -> Execucao:
    gerador = Gerador(modalidade, parametros)
    janela = historico_necessario(parametros)
    n, d = modalidade.total_numeros, modalidade.dezenas_por_jogo
    if len(alvos) == 0 or alvos.min() < janela:
        raise ValueError(f"São necessários pelo menos {janela} concursos anteriores a cada alvo.")

    jogos = np.zeros((len(sementes), len(alvos), jogos_por_concurso, n), dtype=bool)
    acertos = np.zeros((len(sementes), len(alvos), jogos_por_concurso), dtype=np.int16)
    aleatorios = np.zeros_like(acertos)
    total = len(sementes) * len(alvos)
    passo = 0
    for s, semente in enumerate(sementes):
        rng = np.random.default_rng(semente)
        for a, alvo in enumerate(alvos):
            # Só o passado: concursos [alvo − janela, alvo).
            carteira = gerador.gerar(matriz[alvo - janela : alvo], jogos_por_concurso, rng)
            quantos = len(carteira.jogos)
            jogos[s, a, np.arange(quantos)[:, None], carteira.jogos - 1] = True
            acertos[s, a, :quantos] = jogos[s, a, :quantos].astype(np.int16) @ matriz[alvo].astype(np.int16)
            # Jogo aleatório contra o sorteio: os acertos seguem exatamente a hipergeométrica.
            aleatorios[s, a] = rng.hypergeometric(d, n - d, d, size=jogos_por_concurso)
            passo += 1
            if passo % 10 == 0 or passo == total:
                progresso(inicio_progresso + peso_progresso * passo / total, f"Gerando jogos: {passo}/{total}")
    return Execucao(alvos=alvos, jogos=jogos, acertos=acertos, acertos_aleatorios=aleatorios)


# ---------------------------------------------------------------------- métricas


def _premiados(acertos: np.ndarray, modalidade: Modalidade) -> np.ndarray:
    return np.isin(acertos, modalidade.faixas_premio)


def _distribuicao(acertos: np.ndarray, modalidade: Modalidade) -> dict[int, int]:
    contagem = np.bincount(acertos.ravel().astype(int), minlength=modalidade.dezenas_por_jogo + 1)
    return {int(k): int(v) for k, v in enumerate(contagem)}


def avaliar_financeiro(acertos: np.ndarray, modalidade: Modalidade, premios: dict[int, float] | None) -> dict:
    """Custo, prêmios e lucro líquido de jogar todos os jogos de `acertos` (…, jogos)."""
    tabela = probability.tabela_premios(modalidade, premios)
    custo = float(acertos.size * modalidade.preco_aposta)
    premio = float(tabela[acertos.astype(int)].sum())
    return {
        "apostas": int(acertos.size),
        "custo": custo,
        "premios": premio,
        "liquido": premio - custo,
        "retornoPercentual": premio / custo if custo else None,
    }


def resumir(execucao: Execucao, modalidade: Modalidade, premios: dict[int, float] | None, rng: np.random.Generator) -> dict:
    """Desempenho do gerador e da referência sobre uma execução."""
    esperado = probability.media_acertos(modalidade)
    p_premio = probability.probabilidade_premio(modalidade)
    tabela = probability.tabela_premios(modalidade, premios)
    premio_esperado = float(probability.distribuicao_acertos(modalidade) @ tabela)

    # Por concurso: média sobre sementes e jogos (a unidade estatística).
    media_por_concurso = execucao.acertos.mean(axis=(0, 2))
    media_aleatoria = execucao.acertos_aleatorios.mean(axis=(0, 2))
    premiados_por_concurso = _premiados(execucao.acertos, modalidade).mean(axis=(0, 2))
    valor_por_concurso = tabela[execucao.acertos.astype(int)].mean(axis=(0, 2))

    por_semente = []
    for s in range(execucao.acertos.shape[0]):
        acertos = execucao.acertos[s]
        diferencas = acertos.mean(axis=1) - esperado
        comparacao = comparar_pareado(diferencas, rng)
        por_semente.append(
            {
                "indice": s,
                "mediaAcertos": float(acertos.mean()),
                "taxaPremiados": float(_premiados(acertos, modalidade).mean()),
                "melhorAcerto": int(acertos.max()),
                "diferencaMedia": comparacao["diferencaMedia"],
                "ic95": comparacao["ic95Bootstrap"],
                "pValor": comparacao["pValorT"],
                "financeiro": avaliar_financeiro(acertos, modalidade, premios),
            }
        )
    medias_sementes = np.array([item["mediaAcertos"] for item in por_semente])

    return {
        "concursosAvaliados": int(len(execucao.alvos)),
        "jogosPorConcurso": int(execucao.acertos.shape[2]),
        "sementes": int(execucao.acertos.shape[0]),
        "referencia": {
            "mediaAcertos": esperado,
            "taxaPremiados": p_premio,
            "premioMedioPorJogo": premio_esperado,
        },
        "gerador": {
            "mediaAcertos": float(execucao.acertos.mean()),
            "taxaPremiados": float(premiados_por_concurso.mean()),
            "premioMedioPorJogo": float(valor_por_concurso.mean()),
            "melhorAcerto": int(execucao.acertos.max()),
            "distribuicao": _distribuicao(execucao.acertos, modalidade),
            "variacaoEntreSementes": {
                "minimo": float(medias_sementes.min()),
                "maximo": float(medias_sementes.max()),
                "desvio": _f(medias_sementes.std(ddof=1)) if len(medias_sementes) > 1 else None,
            },
        },
        "aleatorio": {
            "mediaAcertos": float(execucao.acertos_aleatorios.mean()),
            "taxaPremiados": float(_premiados(execucao.acertos_aleatorios, modalidade).mean()),
            "distribuicao": _distribuicao(execucao.acertos_aleatorios, modalidade),
        },
        "testes": {
            "acertosVsEsperado": comparar_pareado(media_por_concurso - esperado, rng),
            "premiadosVsEsperado": comparar_pareado(premiados_por_concurso - p_premio, rng),
            "acertosVsAleatorio": comparar_pareado(media_por_concurso - media_aleatoria, rng),
        },
        "porSemente": por_semente,
        "financeiro": {
            "gerador": avaliar_financeiro(execucao.acertos, modalidade, premios),
            "aleatorio": avaliar_financeiro(execucao.acertos_aleatorios, modalidade, premios),
            "esperado": {
                **probability.retorno_esperado(modalidade, premios),
                "liquidoTotal": (premio_esperado - modalidade.preco_aposta) * execucao.acertos.size,
            },
            # Lucro líquido médio por concurso jogando a carteira inteira, com IC por bootstrap.
            "liquidoPorConcurso": {
                "media": float((valor_por_concurso - modalidade.preco_aposta).mean() * execucao.acertos.shape[2]),
                "ic95": [
                    v * execucao.acertos.shape[2]
                    for v in intervalo_bootstrap(valor_por_concurso - modalidade.preco_aposta, rng)
                ],
            },
        },
    }


def por_janelas(execucao: Execucao, concursos: np.ndarray, modalidade: Modalidade, blocos: int, rng: np.random.Generator) -> list[dict]:
    """Divide os alvos em blocos cronológicos e testa cada um separadamente."""
    esperado = probability.media_acertos(modalidade)
    media_por_concurso = execucao.acertos.mean(axis=(0, 2))
    janelas = []
    for indices in np.array_split(np.arange(len(execucao.alvos)), blocos):
        if len(indices) < 2:
            continue
        comparacao = comparar_pareado(media_por_concurso[indices] - esperado, rng)
        janelas.append(
            {
                "primeiroConcurso": int(concursos[execucao.alvos[indices[0]]]),
                "ultimoConcurso": int(concursos[execucao.alvos[indices[-1]]]),
                "concursos": int(len(indices)),
                "mediaAcertos": float(media_por_concurso[indices].mean()),
                **{k: comparacao[k] for k in ("diferencaMedia", "ic95Bootstrap", "pValorT", "pValorWilcoxon")},
            }
        )
    return janelas


def dividir_cronologicamente(alvos: np.ndarray, proporcoes: tuple[float, float, float]) -> dict[str, np.ndarray]:
    """Treino, validação e teste em blocos consecutivos, nessa ordem (o teste é sempre o mais recente)."""
    total = len(alvos)
    fim_treino = int(round(total * proporcoes[0]))
    fim_validacao = fim_treino + int(round(total * proporcoes[1]))
    return {"treino": alvos[:fim_treino], "validacao": alvos[fim_treino:fim_validacao], "teste": alvos[fim_validacao:]}


def escolher_alvos(matriz: np.ndarray, concursos: int, parametros: ParametrosGerador) -> np.ndarray:
    inicio = max(historico_necessario(parametros), matriz.shape[0] - concursos)
    return np.arange(inicio, matriz.shape[0])


# ---------------------------------------------------------------------- tarefa completa


def backtest_completo(
    modalidade: Modalidade,
    matriz: np.ndarray,
    concursos: np.ndarray,
    *,
    concursos_avaliados: int = 200,
    jogos_por_concurso: int = 10,
    sementes: int = 5,
    candidatos: int | None = None,
    base: ParametrosGerador | None = None,
    blocos: int = 4,
    simulacoes_monte_carlo: int = 2000,
    premios: dict[int, float] | None = None,
    semente_base: int = 20240101,
    progresso: Progresso = _sem_progresso,
) -> dict:
    # `base`: os parâmetros em uso no Node (pesos e janelas); sem ela, o padrão do código.
    parametros = base or ParametrosGerador()
    if candidatos is not None:
        parametros = replace(parametros, candidatos=candidatos)
    alvos = escolher_alvos(matriz, concursos_avaliados, parametros)
    if len(alvos) < 10:
        raise ValueError("Histórico insuficiente para o backtest.")
    lista_sementes = [semente_base + i for i in range(sementes)]
    rng = np.random.default_rng(semente_base)

    execucao = rodar(modalidade, matriz, alvos, parametros, jogos_por_concurso, lista_sementes, progresso, 0.0, 0.8)
    progresso(0.82, "Calculando estatísticas")
    resumo = resumir(execucao, modalidade, premios, rng)
    janelas = por_janelas(execucao, concursos, modalidade, blocos, rng)
    progresso(0.88, "Teste de Monte Carlo")
    teste_mc = monte_carlo.teste_permutacao_sorteios(
        execucao.jogos, matriz[alvos], modalidade, simulacoes_monte_carlo, rng, premios
    )

    # Família de comparações para a correção: as métricas no período inteiro e cada janela.
    nomes = [
        "Acertos vs. esperado (período inteiro)",
        "Premiados vs. esperado (período inteiro)",
        "Acertos vs. aleatório (período inteiro)",
        "Monte Carlo: acertos (período inteiro)",
    ] + [f"Acertos vs. esperado ({j['primeiroConcurso']}–{j['ultimoConcurso']})" for j in janelas]
    p_valores = [
        resumo["testes"]["acertosVsEsperado"]["pValorT"],
        resumo["testes"]["premiadosVsEsperado"]["pValorT"],
        resumo["testes"]["acertosVsAleatorio"]["pValorT"],
        teste_mc["acertos"]["pValor"],
    ] + [j["pValorT"] for j in janelas]
    comparacoes = corrigir(nomes, p_valores)
    algum = any(c["significativo"] for c in comparacoes)

    progresso(1.0, "Concluído")
    return {
        "modalidade": modalidade.id,
        "primeiroConcurso": int(concursos[alvos[0]]),
        "ultimoConcurso": int(concursos[alvos[-1]]),
        "parametros": {
            **parametros.como_dict(),
            "jogosPorConcurso": jogos_por_concurso,
            "sementes": lista_sementes,
            "blocos": blocos,
            "simulacoesMonteCarlo": simulacoes_monte_carlo,
        },
        **resumo,
        "janelas": janelas,
        "monteCarlo": teste_mc,
        "comparacoes": comparacoes,
        "conclusao": (
            "Ao menos uma comparação segue significativa depois da correção de Holm. Confirme em concursos "
            "futuros antes de tratar como vantagem: um resultado acima do aleatório no histórico não garante "
            "desempenho nos próximos sorteios."
            if algum
            else "Nenhuma comparação é significativa depois da correção para múltiplos testes: no histórico, "
            "o gerador se comporta como jogos aleatórios."
        ),
    }
