"""Otimização dos parâmetros do gerador com Optuna, sem vazar o futuro para a escolha.

Os concursos avaliados são divididos em três blocos cronológicos:

- treino: o Optuna procura os parâmetros que maximizam o excesso de acertos sobre o esperado;
- validação: os melhores candidatos do treino são reavaliados; fica o melhor aqui (congelado);
- teste: o mais recente, nunca visto pela busca. Só aqui os parâmetros escolhidos são comparados
  com os de produção e com o esperado, com correção para múltiplas comparações.

Com dezenas sorteadas de forma justa, a expectativa é o desempenho do treino "encolher" na
validação e no teste: essa diferença (otimismo) mede quanto da melhora era sobreajuste ao histórico.
"""
from __future__ import annotations

import time

import numpy as np
import optuna

from . import probability
from .backtesting import Progresso, _sem_progresso, dividir_cronologicamente, historico_necessario, rodar
from dataclasses import replace

from .generator import ParametrosGerador
from .modalidades import Modalidade
from .statistical_tests import comparar_pareado, corrigir

optuna.logging.set_verbosity(optuna.logging.WARNING)

LIMITES = {"janela_perfis": (10, 60), "janela_base": (5, 20)}


def _parametros_do_trial(trial: optuna.Trial, candidatos: int) -> ParametrosGerador:
    # Três pesos positivos normalizados para somar 1 (amostragem uniforme no simplex via exponenciais).
    brutos = [-np.log(trial.suggest_float(f"u_{nome}", 1e-6, 1.0)) for nome in ("frequencia", "tendencia", "atraso")]
    total = sum(brutos)
    return ParametrosGerador(
        peso_frequencia=brutos[0] / total,
        peso_tendencia=brutos[1] / total,
        peso_atraso=brutos[2] / total,
        janela_perfis=trial.suggest_int("janela_perfis", *LIMITES["janela_perfis"]),
        janela_base=trial.suggest_int("janela_base", *LIMITES["janela_base"]),
        candidatos=candidatos,
    )


def _excesso(modalidade: Modalidade, matriz: np.ndarray, alvos: np.ndarray, parametros: ParametrosGerador, jogos: int, sementes: list[int]):
    execucao = rodar(modalidade, matriz, alvos, parametros, jogos, sementes)
    por_concurso = execucao.acertos.mean(axis=(0, 2)) - probability.media_acertos(modalidade)
    return float(por_concurso.mean()), por_concurso


def _descrever(parametros: ParametrosGerador) -> dict:
    return {
        "pesoFrequencia": round(parametros.peso_frequencia, 4),
        "pesoTendencia": round(parametros.peso_tendencia, 4),
        "pesoAtraso": round(parametros.peso_atraso, 4),
        "janelaPerfis": parametros.janela_perfis,
        "janelaBase": parametros.janela_base,
        "candidatos": parametros.candidatos,
    }


def otimizar(
    modalidade: Modalidade,
    matriz: np.ndarray,
    concursos: np.ndarray,
    *,
    concursos_avaliados: int = 400,
    proporcoes: tuple[float, float, float] = (0.6, 0.2, 0.2),
    tentativas: int = 30,
    finalistas: int = 5,
    jogos_por_concurso: int = 5,
    candidatos: int = 600,
    sementes_avaliacao: int = 3,
    semente_base: int = 7,
    base: ParametrosGerador | None = None,
    progresso: Progresso = _sem_progresso,
) -> dict:
    """`base`: os parâmetros em uso no Node. São a referência da busca e do teste final."""
    # Primeiro alvo precisa de histórico para a maior janela que o Optuna pode sugerir.
    janela_maxima = max(LIMITES["janela_perfis"][1], LIMITES["janela_base"][1], historico_necessario(ParametrosGerador()))
    inicio = max(janela_maxima, matriz.shape[0] - concursos_avaliados)
    alvos = np.arange(inicio, matriz.shape[0])
    blocos = dividir_cronologicamente(alvos, proporcoes)
    if min(len(b) for b in blocos.values()) < 10:
        raise ValueError("Poucos concursos para dividir em treino, validação e teste (mínimo de 10 em cada).")

    # Mesmas sementes em todas as tentativas (números aleatórios comuns): a comparação entre
    # tentativas não fica dominada pelo ruído do próprio gerador.
    sementes_treino = [semente_base]
    sementes_finais = [semente_base + 100 + i for i in range(sementes_avaliacao)]
    inicio_relogio = time.monotonic()

    def objetivo(trial: optuna.Trial) -> float:
        parametros = _parametros_do_trial(trial, candidatos)
        valor, _ = _excesso(modalidade, matriz, blocos["treino"], parametros, jogos_por_concurso, sementes_treino)
        progresso(0.75 * (trial.number + 1) / tentativas, f"Optuna: tentativa {trial.number + 1}/{tentativas}")
        return valor

    estudo = optuna.create_study(direction="maximize", sampler=optuna.samplers.TPESampler(seed=semente_base))
    # A configuração de produção entra como primeira tentativa, para servir de referência na busca.
    producao = replace(base or ParametrosGerador(), candidatos=candidatos)
    for nome, (minimo, maximo) in LIMITES.items():
        if not minimo <= getattr(producao, nome) <= maximo:
            raise ValueError(f"{nome} da produção ({getattr(producao, nome)}) fora dos limites da busca ({minimo}–{maximo}).")
    # Pesos somam 1, então u = e^(−peso) reproduz exatamente os pesos de produção em _parametros_do_trial.
    estudo.enqueue_trial({"u_frequencia": float(np.exp(-producao.peso_frequencia)),
                          "u_tendencia": float(np.exp(-producao.peso_tendencia)),
                          "u_atraso": float(np.exp(-producao.peso_atraso)),
                          "janela_perfis": producao.janela_perfis, "janela_base": producao.janela_base})
    estudo.optimize(objetivo, n_trials=tentativas)

    # Validação: os melhores do treino, reavaliados em concursos que a busca não viu.
    melhores_treino = sorted(
        (t for t in estudo.trials if t.value is not None), key=lambda t: t.value, reverse=True
    )[:finalistas]
    avaliados = []
    for posicao, trial in enumerate(melhores_treino):
        parametros = _parametros_do_trial(optuna.trial.FixedTrial(trial.params), candidatos)
        valor, _ = _excesso(modalidade, matriz, blocos["validacao"], parametros, jogos_por_concurso, sementes_finais)
        avaliados.append({"trial": trial.number, "parametros": parametros, "treino": trial.value, "validacao": valor})
        progresso(0.75 + 0.1 * (posicao + 1) / len(melhores_treino), "Validando finalistas")
    escolhido = max(avaliados, key=lambda item: item["validacao"])
    congelado: ParametrosGerador = escolhido["parametros"]

    # Teste: uma única avaliação dos parâmetros congelados, contra os de produção e o esperado.
    progresso(0.88, "Avaliação no conjunto de teste")
    rng = np.random.default_rng(semente_base)
    media_otim, dif_otim = _excesso(modalidade, matriz, blocos["teste"], congelado, jogos_por_concurso, sementes_finais)
    media_prod, dif_prod = _excesso(modalidade, matriz, blocos["teste"], producao, jogos_por_concurso, sementes_finais)
    testes = {
        "otimizadoVsEsperado": comparar_pareado(dif_otim, rng),
        "producaoVsEsperado": comparar_pareado(dif_prod, rng),
        "otimizadoVsProducao": comparar_pareado(dif_otim - dif_prod, rng),
    }
    comparacoes = corrigir(
        ["Otimizado vs. esperado", "Produção vs. esperado", "Otimizado vs. produção"],
        [testes[k]["pValorT"] for k in ("otimizadoVsEsperado", "producaoVsEsperado", "otimizadoVsProducao")],
    )
    algum = any(c["significativo"] for c in comparacoes)
    # Só vale levar para o Node se superar a produção no teste, com a correção de Holm.
    contra_producao = comparacoes[2]
    supera_producao = bool(contra_producao["significativo"] and media_otim > media_prod)
    progresso(1.0, "Concluído")

    def periodo(indices: np.ndarray) -> dict:
        return {"primeiroConcurso": int(concursos[indices[0]]), "ultimoConcurso": int(concursos[indices[-1]]), "concursos": int(len(indices))}

    producao_trial = estudo.trials[0]
    return {
        "modalidade": modalidade.id,
        "periodos": {nome: periodo(indices) for nome, indices in blocos.items()},
        "configuracao": {
            "tentativas": tentativas,
            "finalistas": finalistas,
            "jogosPorConcurso": jogos_por_concurso,
            "candidatos": candidatos,
            "sementesAvaliacao": sementes_finais,
            "limites": LIMITES,
            "segundos": round(time.monotonic() - inicio_relogio, 1),
        },
        "mediaEsperada": probability.media_acertos(modalidade),
        "historico": [
            {"tentativa": t.number, "excessoTreino": t.value, "melhorAteAqui": max(x.value for x in estudo.trials[: t.number + 1] if x.value is not None)}
            for t in estudo.trials
            if t.value is not None
        ],
        "producaoNoTreino": producao_trial.value,
        "finalistas": [
            {"tentativa": a["trial"], "excessoTreino": a["treino"], "excessoValidacao": a["validacao"], **_descrever(a["parametros"])}
            for a in avaliados
        ],
        "escolhido": {
            "tentativa": escolhido["trial"],
            **_descrever(congelado),
            "excessoTreino": escolhido["treino"],
            "excessoValidacao": escolhido["validacao"],
            "excessoTeste": media_otim,
            # Quanto do ganho no treino não se repetiu no teste.
            "otimismo": escolhido["treino"] - media_otim,
        },
        "producao": {**_descrever(producao), "excessoTeste": media_prod},
        "testes": testes,
        "comparacoes": comparacoes,
        "recomendacao": {
            "aplicar": supera_producao,
            "pHolmContraProducao": contra_producao["pHolm"],
            "motivo": (
                "Os pesos otimizados superaram os de produção no teste, depois da correção de Holm."
                if supera_producao
                else "Os pesos otimizados não superaram os de produção no teste com significância estatística. "
                "Aplicar troca uma configuração por outra que, até onde os dados mostram, rende o mesmo."
            ),
        },
        "conclusao": (
            "Alguma comparação no teste é significativa depois da correção de Holm. Antes de levar os pesos "
            "para produção, repita com outro período de teste ou espere novos concursos."
            if algum
            else "No conjunto de teste, nem os pesos otimizados nem os de produção diferem do esperado depois da "
            "correção para múltiplos testes. O ganho visto no treino não se sustentou fora dele."
        ),
    }
