import time

import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import backtesting, monte_carlo, optimizer
from app.generator import Gerador, ParametrosGerador
from app.main import app
from app.modalidades import MODALIDADES


def historico_justo(modalidade, concursos, semente=0):
    matriz = monte_carlo._sorteios_aleatorios(
        np.random.default_rng(semente), (concursos,), modalidade.total_numeros, modalidade.dezenas_por_jogo
    )
    return np.arange(1, concursos + 1), matriz


def test_gerador_nunca_ve_o_futuro(monkeypatch):
    """Cada chamada do gerador recebe só concursos anteriores ao alvo."""
    modalidade = MODALIDADES["lotofacil"]
    _, matriz = historico_justo(modalidade, 80)
    vistos = []
    original = Gerador.gerar

    def espiao(self, historico, quantidade, rng):
        vistos.append(historico.copy())
        return original(self, historico, quantidade, rng)

    monkeypatch.setattr(Gerador, "gerar", espiao)
    parametros = ParametrosGerador(candidatos=100)
    alvos = backtesting.escolher_alvos(matriz, 20, parametros)
    backtesting.rodar(modalidade, matriz, alvos, parametros, 2, [1])
    for alvo, historico in zip(alvos, vistos):
        np.testing.assert_array_equal(historico, matriz[alvo - 30 : alvo])


def test_backtest_completo_sob_sorteio_justo():
    modalidade = MODALIDADES["megasena"]
    concursos, matriz = historico_justo(modalidade, 140, 3)
    resultado = backtesting.backtest_completo(
        modalidade, matriz, concursos, concursos_avaliados=100, jogos_por_concurso=3, sementes=2,
        candidatos=200, blocos=4, simulacoes_monte_carlo=300,
    )
    assert resultado["concursosAvaliados"] == 100
    assert resultado["sementes"] == 2 and len(resultado["porSemente"]) == 2
    assert len(resultado["janelas"]) == 4
    assert len(resultado["comparacoes"]) == 4 + 4
    # Holm nunca é menor que o p bruto.
    for c in resultado["comparacoes"]:
        if c["pValor"] is not None:
            assert c["pHolm"] >= c["pValor"] - 1e-12
    financeiro = resultado["financeiro"]["gerador"]
    assert financeiro["custo"] == pytest.approx(100 * 3 * 2 * 6.0)
    assert resultado["gerador"]["mediaAcertos"] == pytest.approx(0.6, abs=0.15)


def test_divisao_cronologica_sem_sobreposicao():
    blocos = backtesting.dividir_cronologicamente(np.arange(100), (0.6, 0.2, 0.2))
    assert blocos["treino"].max() < blocos["validacao"].min() < blocos["teste"].min()
    assert sum(len(b) for b in blocos.values()) == 100


def test_otimizacao_pequena():
    modalidade = MODALIDADES["quina"]
    concursos, matriz = historico_justo(modalidade, 260, 5)
    resultado = optimizer.otimizar(
        modalidade, matriz, concursos, concursos_avaliados=150, tentativas=5, finalistas=2,
        jogos_por_concurso=2, candidatos=100, sementes_avaliacao=1,
    )
    periodos = resultado["periodos"]
    assert periodos["treino"]["ultimoConcurso"] < periodos["validacao"]["primeiroConcurso"]
    assert periodos["validacao"]["ultimoConcurso"] < periodos["teste"]["primeiroConcurso"]
    escolhido = resultado["escolhido"]
    assert escolhido["pesoFrequencia"] + escolhido["pesoTendencia"] + escolhido["pesoAtraso"] == pytest.approx(1, abs=1e-3)
    assert len(resultado["historico"]) == 5
    # A primeira tentativa é a configuração de produção.
    assert resultado["historico"][0]["excessoTreino"] == resultado["producaoNoTreino"]


def test_otimizacao_parte_da_producao_enviada():
    """A primeira tentativa e a referência do teste são os parâmetros em uso no Node, não o padrão."""
    modalidade = MODALIDADES["quina"]
    concursos, matriz = historico_justo(modalidade, 260, 6)
    base = ParametrosGerador(peso_frequencia=0.1, peso_tendencia=0.6, peso_atraso=0.3, janela_perfis=20, janela_base=8)
    resultado = optimizer.otimizar(
        modalidade, matriz, concursos, concursos_avaliados=150, tentativas=5, finalistas=2,
        jogos_por_concurso=2, candidatos=100, sementes_avaliacao=1, base=base,
    )
    producao = resultado["producao"]
    assert (producao["pesoFrequencia"], producao["pesoTendencia"], producao["pesoAtraso"]) == (0.1, 0.6, 0.3)
    assert (producao["janelaPerfis"], producao["janelaBase"]) == (20, 8)
    assert resultado["recomendacao"]["aplicar"] in (True, False)


# ---------------------------------------------------------------- API


def esperar(cliente, id_tarefa, limite=120):
    inicio = time.time()
    while time.time() - inicio < limite:
        tarefa = cliente.get(f"/tarefas/{id_tarefa}").json()
        if tarefa["status"] in ("concluida", "erro"):
            return tarefa
        time.sleep(0.2)
    raise TimeoutError


def test_api_frequencias_e_montecarlo():
    cliente = TestClient(app)
    modalidade = MODALIDADES["lotofacil"]
    concursos, matriz = historico_justo(modalidade, 300)
    resultados = [{"concurso": int(c), "dezenas": (np.flatnonzero(linha) + 1).tolist()} for c, linha in zip(concursos, matriz)]

    resposta = cliente.post("/tarefas", json={"tipo": "frequencias", "modalidade": "lotofacil", "resultados": resultados})
    assert resposta.status_code == 202
    tarefa = esperar(cliente, resposta.json()["id"])
    assert tarefa["status"] == "concluida", tarefa["erro"]
    assert len(tarefa["resultado"]["bayesiano"]["dezenas"]) == 25

    resposta = cliente.post("/tarefas", json={"tipo": "montecarlo", "modalidade": "megasena", "parametros": {"concursos": 10, "simulacoes": 1000}})
    tarefa = esperar(cliente, resposta.json()["id"])
    assert tarefa["status"] == "concluida", tarefa["erro"]
    assert tarefa["resultado"]["custoTotal"] == pytest.approx(60)


def test_api_valida_parametros():
    cliente = TestClient(app)
    assert cliente.post("/tarefas", json={"tipo": "backtest", "modalidade": "lotofacil", "parametros": {"sementes": 99}, "resultados": [{"concurso": 1, "dezenas": list(range(1, 16))}]}).status_code == 422
    assert cliente.post("/tarefas", json={"tipo": "backtest", "modalidade": "nada"}).status_code == 400
    assert cliente.post("/tarefas", json={"tipo": "montecarlo", "modalidade": "quina", "parametros": {"premios": {"5": -1}}}).status_code == 422
    dezenas_invalidas = [{"concurso": 1, "dezenas": [1, 2, 3]}]
    assert cliente.post("/tarefas", json={"tipo": "frequencias", "modalidade": "lotofacil", "resultados": dezenas_invalidas}).status_code == 400
