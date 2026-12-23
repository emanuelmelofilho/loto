"""O port Python do gerador precisa bater com o TypeScript de produção.

A referência (fixtures/paridade_node.json) foi gerada rodando o SimuladorService.ts de verdade
sobre os últimos 40 concursos de cada produto. Para regenerar, veja o README do analytics-python.
"""
import json
from pathlib import Path

import numpy as np
import pytest

from app.generator import Gerador, ParametrosGerador, matriz_resultados
from app.modalidades import MODALIDADES

PARIDADE = json.loads((Path(__file__).parent / "fixtures" / "paridade_node.json").read_text())


@pytest.mark.parametrize("id_modalidade", list(MODALIDADES))
def test_perfis_iguais_ao_typescript(id_modalidade):
    modalidade = MODALIDADES[id_modalidade]
    referencia = PARIDADE[id_modalidade]
    _, matriz = matriz_resultados(referencia["historico"], modalidade)
    perfis = Gerador(modalidade).calcular_perfis(matriz[::-1][:30])

    esperado = referencia["perfis"]
    np.testing.assert_allclose(perfis.score, [p["score"] for p in esperado], rtol=0, atol=1e-12)
    np.testing.assert_allclose(perfis.frequencia, [p["frequencia"] for p in esperado], rtol=0, atol=1e-12)
    np.testing.assert_allclose(perfis.atraso, [p["atraso"] for p in esperado], rtol=0, atol=1e-12)


@pytest.mark.parametrize("id_modalidade", list(MODALIDADES))
def test_score_igual_ao_typescript(id_modalidade):
    modalidade = MODALIDADES[id_modalidade]
    referencia = PARIDADE[id_modalidade]
    _, matriz = matriz_resultados(referencia["historico"], modalidade)
    gerador = Gerador(modalidade)
    recentes = matriz[::-1]
    perfis = gerador.calcular_perfis(recentes[:30])

    jogos = np.zeros((len(referencia["jogos"]), modalidade.total_numeros), dtype=bool)
    for linha, item in enumerate(referencia["jogos"]):
        jogos[linha, np.array(item["jogo"]) - 1] = True
    scores = gerador.pontuar(jogos, perfis, recentes[0])
    np.testing.assert_allclose(scores, [item["score"] for item in referencia["jogos"]], rtol=0, atol=1e-9)


@pytest.mark.parametrize("id_modalidade", list(MODALIDADES))
def test_parametros_personalizados_iguais_ao_typescript(id_modalidade):
    """Pesos e janelas aplicados pelo laboratório no Node têm o mesmo efeito no Python."""
    modalidade = MODALIDADES[id_modalidade]
    referencia = PARIDADE[id_modalidade]
    p = referencia["personalizado"]["parametros"]
    parametros = ParametrosGerador(
        peso_frequencia=p["pesoFrequencia"], peso_tendencia=p["pesoTendencia"], peso_atraso=p["pesoAtraso"],
        janela_perfis=p["janelaPerfis"], janela_base=p["janelaBase"],
    )
    _, matriz = matriz_resultados(referencia["historico"], modalidade)
    gerador = Gerador(modalidade, parametros)
    recentes = matriz[::-1]
    perfis = gerador.calcular_perfis(recentes[: parametros.janela_perfis])
    np.testing.assert_allclose(perfis.score, referencia["personalizado"]["perfis"], rtol=0, atol=1e-12)

    jogos = np.zeros((len(referencia["jogos"]), modalidade.total_numeros), dtype=bool)
    for linha, item in enumerate(referencia["jogos"]):
        jogos[linha, np.array(item["jogo"]) - 1] = True
    scores = gerador.pontuar(jogos, perfis, recentes[0])
    np.testing.assert_allclose(scores, referencia["personalizado"]["jogos"], rtol=0, atol=1e-9)


@pytest.mark.parametrize("id_modalidade", list(MODALIDADES))
def test_carteira_valida_e_diversificada(id_modalidade):
    modalidade = MODALIDADES[id_modalidade]
    _, matriz = matriz_resultados(PARIDADE[id_modalidade]["historico"], modalidade)
    gerador = Gerador(modalidade, ParametrosGerador(candidatos=800))
    carteira = gerador.gerar(matriz, 10, np.random.default_rng(1))

    assert carteira.jogos.shape == (10, modalidade.dezenas_por_jogo)
    for jogo in carteira.jogos:
        assert len(set(jogo)) == modalidade.dezenas_por_jogo
        assert list(jogo) == sorted(jogo)
        assert jogo.min() >= 1 and jogo.max() <= modalidade.total_numeros
    assert len({tuple(j) for j in carteira.jogos}) == 10
    # As cinco estratégias aparecem: a carteira dá bônus a estratégia nova.
    assert len(set(carteira.estrategias)) == 5

    # Primeiros 5 jogos respeitam o limite inicial de sobreposição.
    conjuntos = [set(j) for j in carteira.jogos[:5]]
    maior = max(len(a & b) for i, a in enumerate(conjuntos) for b in conjuntos[i + 1 :])
    assert maior <= gerador.limite_inicial


def test_mesma_semente_mesmo_resultado():
    modalidade = MODALIDADES["lotofacil"]
    _, matriz = matriz_resultados(PARIDADE["lotofacil"]["historico"], modalidade)
    gerador = Gerador(modalidade, ParametrosGerador(candidatos=500))
    a = gerador.gerar(matriz, 5, np.random.default_rng(42)).jogos
    b = gerador.gerar(matriz, 5, np.random.default_rng(42)).jogos
    np.testing.assert_array_equal(a, b)


def test_amostragem_respeita_os_pesos():
    """Na estratégia "quentes" (pesos fixos), dezenas de peso maior saem mais vezes."""
    modalidade = MODALIDADES["megasena"]
    _, matriz = matriz_resultados(PARIDADE["megasena"]["historico"], modalidade)
    gerador = Gerador(modalidade)
    perfis = gerador.calcular_perfis(matriz[::-1][:30])
    amostras = gerador.amostrar("quentes", perfis, 20_000, np.random.default_rng(3))
    assert (amostras.sum(axis=1) == modalidade.dezenas_por_jogo).all()
    pesos = 0.1 + perfis.score**2
    frequencia = amostras.mean(axis=0)
    assert np.corrcoef(pesos, frequencia)[0, 1] > 0.95


def test_arredondamento_como_javascript():
    # Quina: 5 * 9/15 = 3 exato; Mega: 6 * 11/15 = 4.4; a conta precisa seguir Math.round.
    assert Gerador(MODALIDADES["quina"]).limite_final == 4
    assert Gerador(MODALIDADES["megasena"]).limite_inicial == 4
    assert Gerador(MODALIDADES["lotofacil"]).sobreposicao_tolerada == 9
