import math

import numpy as np
import pytest
from scipy import stats

from app import bayesian, monte_carlo, probability, statistical_tests
from app.modalidades import MODALIDADES


def sorteios_justos(modalidade, concursos, semente):
    return monte_carlo._sorteios_aleatorios(
        np.random.default_rng(semente), (concursos,), modalidade.total_numeros, modalidade.dezenas_por_jogo
    )


# ---------------------------------------------------------------- probabilidade


def test_probabilidades_conhecidas():
    mega = probability.distribuicao_acertos(MODALIDADES["megasena"])
    assert mega.sum() == pytest.approx(1)
    assert 1 / mega[6] == pytest.approx(50_063_860)
    loto = probability.distribuicao_acertos(MODALIDADES["lotofacil"])
    assert 1 / loto[15] == pytest.approx(3_268_760)
    quina = probability.distribuicao_acertos(MODALIDADES["quina"])
    assert 1 / quina[5] == pytest.approx(24_040_016)
    assert probability.media_acertos(MODALIDADES["lotofacil"]) == 9


def test_retorno_esperado_com_premios_informados():
    loto = MODALIDADES["lotofacil"]
    so_fixos = probability.retorno_esperado(loto, {14: 0, 15: 0})
    p = probability.distribuicao_acertos(loto)
    assert so_fixos["premioEsperado"] == pytest.approx(7 * p[11] + 14 * p[12] + 35 * p[13])


# ---------------------------------------------------------------- correções


def test_holm_e_bh_contra_valores_de_referencia():
    p = [0.01, 0.04, 0.03, 0.005]
    # Referência: statsmodels.stats.multitest.multipletests(p, method="holm" / "fdr_bh").
    assert statistical_tests.holm(p) == pytest.approx([0.03, 0.06, 0.06, 0.02])
    assert statistical_tests.benjamini_hochberg(p) == pytest.approx([0.02, 0.04, 0.04, 0.02])


def test_correcao_ignora_valores_ausentes():
    assert statistical_tests.holm([None, 0.01, 0.02]) == [None, pytest.approx(0.02), pytest.approx(0.02)]


# ---------------------------------------------------------------- calibração sob sorteio justo


@pytest.mark.parametrize("id_modalidade", ["lotofacil", "megasena"])
def test_qui_quadrado_corrigido_calibrado(id_modalidade):
    """Sob sorteio justo, a estatística corrigida tem média n − 1 e ~5% dos p-valores abaixo de 0,05."""
    modalidade = MODALIDADES[id_modalidade]
    estatisticas, p_valores = [], []
    for semente in range(400):
        resultado = statistical_tests.uniformidade_dezenas(sorteios_justos(modalidade, 300, semente))
        estatisticas.append(resultado["estatistica"])
        p_valores.append(resultado["pValor"])
    n = modalidade.total_numeros
    assert np.mean(estatisticas) == pytest.approx(n - 1, rel=0.06)
    assert 0.02 <= np.mean(np.array(p_valores) < 0.05) <= 0.09


def test_qui_quadrado_detecta_dezena_viciada():
    modalidade = MODALIDADES["lotofacil"]
    matriz = sorteios_justos(modalidade, 1000, 1)
    # Força a dezena 1 em todos os concursos (troca por outra que tinha saído).
    for linha in matriz:
        if not linha[0]:
            linha[np.flatnonzero(linha)[0]] = False
            linha[0] = True
    resultado = statistical_tests.uniformidade_dezenas(matriz)
    assert resultado["pValor"] < 1e-6
    assert resultado["pHolm"][0] < 1e-6


def test_comparacao_pareada_sem_diferenca():
    rng = np.random.default_rng(0)
    rejeicoes = sum(
        statistical_tests.comparar_pareado(rng.normal(0, 1, 200), rng)["pValorT"] < 0.05 for _ in range(300)
    )
    assert 0.02 <= rejeicoes / 300 <= 0.09


def test_intervalo_bootstrap_contem_a_media():
    rng = np.random.default_rng(1)
    valores = rng.normal(5, 2, 500)
    baixo, alto = statistical_tests.intervalo_bootstrap(valores, rng)
    assert baixo < 5 < alto
    assert alto - baixo == pytest.approx(2 * 1.96 * 2 / math.sqrt(500), rel=0.2)


# ---------------------------------------------------------------- bayesiano


def test_posteriori_conjugada():
    modalidade = MODALIDADES["megasena"]
    matriz = sorteios_justos(modalidade, 2000, 5)
    resultado = bayesian.analisar_dezenas(matriz, forca_priori=100)
    p0 = 6 / 60
    a0, b0 = p0 * 100, (1 - p0) * 100
    primeira = resultado["dezenas"][0]
    x = primeira["saidas"]
    assert primeira["mediaPosteriori"] == pytest.approx((a0 + x) / (a0 + b0 + 2000))
    assert primeira["ic95"][0] == pytest.approx(stats.beta(a0 + x, b0 + 2000 - x).ppf(0.025))
    # Sorteio justo: no esperado exato, log10 BF₀₁ ≈ ½·log10(1 + 2000/100) ≈ 0,66, então cerca de
    # metade das dezenas passa do corte de 0,5. Evidência a favor de taxa própria exige |z| > ~2,3
    # (~2% das dezenas), e fora do intervalo de 95% ficam ~5%.
    assert resultado["resumo"]["evidenciaSorteioJusto"] >= 25
    assert resultado["resumo"]["evidenciaTaxaPropria"] <= 5
    assert resultado["resumo"]["foraDoIntervalo"] <= 10


def test_bayes_detecta_dezena_viciada():
    modalidade = MODALIDADES["quina"]
    matriz = sorteios_justos(modalidade, 3000, 8)
    rng = np.random.default_rng(9)
    for linha in matriz:
        if not linha[0] and rng.random() < 0.15:
            linha[np.flatnonzero(linha)[0]] = False
            linha[0] = True
    primeira = bayesian.analisar_dezenas(matriz)["dezenas"][0]
    assert primeira["probAcimaDoJusto"] > 0.999
    assert primeira["log10FatorBayesJusto"] < -2


# ---------------------------------------------------------------- Monte Carlo


def test_sorteios_aleatorios_tem_d_dezenas_uniformes():
    modalidade = MODALIDADES["quina"]
    matriz = sorteios_justos(modalidade, 20_000, 2)
    assert (matriz.sum(axis=1) == 5).all()
    assert matriz.mean(axis=0) == pytest.approx(np.full(80, 5 / 80), abs=0.006)


def test_teste_permutacao_calibrado():
    """Jogos fixos contra sorteios justos: o p-valor do Monte Carlo não deve rejeitar demais."""
    modalidade = MODALIDADES["lotofacil"]
    rng = np.random.default_rng(11)
    rejeicoes = 0
    for _ in range(60):
        jogos = sorteios_justos(modalidade, 50 * 3, int(rng.integers(1e9))).reshape(1, 50, 3, 25)
        reais = sorteios_justos(modalidade, 50, int(rng.integers(1e9)))
        resultado = monte_carlo.teste_permutacao_sorteios(jogos, reais, modalidade, 300, rng)
        rejeicoes += resultado["acertos"]["pValor"] < 0.05
    assert rejeicoes <= 8


def test_simulacao_financeira_bate_com_o_esperado():
    modalidade = MODALIDADES["lotofacil"]
    resultado = monte_carlo.simular_financeiro(
        modalidade, concursos=100, jogos_por_concurso=2, simulacoes=20_000, premios={14: 0, 15: 0}, rng=np.random.default_rng(4)
    )
    assert resultado["custoTotal"] == pytest.approx(100 * 2 * 3.5)
    assert resultado["liquidoMedioSimulado"] == pytest.approx(resultado["liquidoEsperado"], rel=0.03)
    assert 0 <= resultado["probLucro"] <= 1
