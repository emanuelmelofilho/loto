"""API do laboratório estatístico. Só é acessível pela rede interna do Docker: quem chama é o
backend Node, que exige o administrador e repassa os resultados do produto."""
from __future__ import annotations

from typing import Literal

import numpy as np
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, ValidationError, field_validator

from . import backtesting, bayesian, monte_carlo, optimizer, probability, statistical_tests
from .generator import CANDIDATOS_BACKTEST, CANDIDATOS_PRODUCAO, ParametrosGerador, matriz_resultados
from .jobs import Fila, FilaCheia
from .modalidades import MODALIDADES, obter
from .optimizer import LIMITES

app = FastAPI(title="SimuLab Analytics", version="1.0.0")
fila = Fila()


class Resultado(BaseModel):
    concurso: int
    dezenas: list[int]


Premios = dict[int, float] | None


def _validar_premios(premios: Premios) -> Premios:
    if premios is not None and any(v < 0 for v in premios.values()):
        raise ValueError("Prêmios não podem ser negativos.")
    return premios


class ParamsFrequencias(BaseModel):
    janela: int | None = Field(default=None, ge=30)
    forcaPriori: float = Field(default=100.0, gt=0, le=100_000)


class ParamsBacktest(BaseModel):
    concursosAvaliados: int = Field(default=200, ge=20, le=1000)
    jogosPorConcurso: int = Field(default=10, ge=1, le=20)
    sementes: int = Field(default=5, ge=1, le=10)
    # Mesma quantidade de candidatos do gerador da tela (8.000) ou a do backtest do Node (1.500).
    configuracaoProducao: bool = False
    blocos: int = Field(default=4, ge=1, le=8)
    simulacoesMonteCarlo: int = Field(default=2000, ge=200, le=10_000)
    premios: Premios = None

    @field_validator("premios")
    @classmethod
    def _premios_positivos(cls, premios: Premios) -> Premios:
        return _validar_premios(premios)


class ParamsOtimizacao(BaseModel):
    concursosAvaliados: int = Field(default=400, ge=150, le=1500)
    tentativas: int = Field(default=30, ge=5, le=100)
    finalistas: int = Field(default=5, ge=1, le=10)
    jogosPorConcurso: int = Field(default=5, ge=1, le=10)
    candidatos: int = Field(default=600, ge=100, le=2000)
    sementesAvaliacao: int = Field(default=3, ge=1, le=5)


class ParamsMonteCarlo(BaseModel):
    concursos: int = Field(default=156, ge=1, le=3000)
    jogosPorConcurso: int = Field(default=1, ge=1, le=100)
    simulacoes: int = Field(default=10_000, ge=1000, le=50_000)
    premios: Premios = None

    @field_validator("premios")
    @classmethod
    def _premios_positivos(cls, premios: Premios) -> Premios:
        return _validar_premios(premios)


class ParamsProducao(BaseModel):
    """Pesos e janelas em uso no gerador do Node, enviados pelo backend a cada tarefa."""

    pesoFrequencia: float = Field(ge=0)
    pesoTendencia: float = Field(ge=0)
    pesoAtraso: float = Field(ge=0)
    janelaPerfis: int = Field(ge=LIMITES["janela_perfis"][0], le=LIMITES["janela_perfis"][1])
    janelaBase: int = Field(ge=LIMITES["janela_base"][0], le=LIMITES["janela_base"][1])

    def como_gerador(self) -> ParametrosGerador:
        total = self.pesoFrequencia + self.pesoTendencia + self.pesoAtraso
        if total <= 0:
            raise ValueError("Ao menos um peso de produção precisa ser maior que zero.")
        return ParametrosGerador(
            peso_frequencia=self.pesoFrequencia / total,
            peso_tendencia=self.pesoTendencia / total,
            peso_atraso=self.pesoAtraso / total,
            janela_perfis=self.janelaPerfis,
            janela_base=self.janelaBase,
        )


class PedidoTarefa(BaseModel):
    tipo: Literal["frequencias", "backtest", "otimizacao", "montecarlo"]
    modalidade: str
    resultados: list[Resultado] = Field(default_factory=list)
    parametros: dict = Field(default_factory=dict)
    producao: ParamsProducao | None = None


@app.get("/saude")
def saude() -> dict:
    return {"ok": True}


@app.get("/modalidades")
def modalidades() -> dict:
    return {
        id_: {
            "nome": m.nome,
            "precoAposta": m.preco_aposta,
            "faixasPremio": list(m.faixas_premio),
            "premiosReferencia": m.premios_referencia,
            "premiosFixos": list(m.premios_fixos),
            "probabilidade": probability.resumo(m),
            "retornoEsperado": probability.retorno_esperado(m),
        }
        for id_, m in MODALIDADES.items()
    }


@app.post("/tarefas", status_code=202)
def criar_tarefa(pedido: PedidoTarefa) -> dict:
    try:
        modalidade = obter(pedido.modalidade)
    except ValueError as erro:
        raise HTTPException(400, str(erro)) from erro

    try:
        if pedido.tipo == "frequencias":
            params = ParamsFrequencias(**pedido.parametros)
        elif pedido.tipo == "backtest":
            params = ParamsBacktest(**pedido.parametros)
        elif pedido.tipo == "otimizacao":
            params = ParamsOtimizacao(**pedido.parametros)
        else:
            params = ParamsMonteCarlo(**pedido.parametros)
    except ValidationError as erro:
        detalhes = []
        for item in erro.errors():
            campo = ".".join(str(parte) for parte in item["loc"])
            limite = item.get("ctx", {})
            if item["type"] == "less_than_equal":
                detalhes.append(f"{campo} deve ser no máximo {limite['le']}")
            elif item["type"] == "greater_than_equal":
                detalhes.append(f"{campo} deve ser no mínimo {limite['ge']}")
            else:
                detalhes.append(f"{campo}: {item['msg']}")
        raise HTTPException(422, "Parâmetros inválidos: " + "; ".join(detalhes) + ".") from erro

    try:
        base = pedido.producao.como_gerador() if pedido.producao else ParametrosGerador()
    except ValueError as erro:
        raise HTTPException(400, str(erro)) from erro

    if pedido.tipo != "montecarlo":
        if not pedido.resultados:
            raise HTTPException(400, "Nenhum resultado enviado.")
        try:
            concursos, matriz = matriz_resultados([r.model_dump() for r in pedido.resultados], modalidade)
        except ValueError as erro:
            raise HTTPException(400, str(erro)) from erro

    def executar(progresso):
        if pedido.tipo == "frequencias":
            progresso(0.1, "Testes de frequência")
            uniformidade = statistical_tests.uniformidade_dezenas(matriz[-params.janela :] if params.janela else matriz)
            progresso(0.4, "Repetições entre concursos")
            consecutivos = statistical_tests.independencia_consecutivos(matriz[-params.janela :] if params.janela else matriz)
            progresso(0.6, "Inferência bayesiana")
            bayes = bayesian.analisar_dezenas(matriz, forca_priori=params.forcaPriori, janela=params.janela)
            return {
                "modalidade": modalidade.id,
                "primeiroConcurso": int(concursos[-params.janela if params.janela else 0]),
                "ultimoConcurso": int(concursos[-1]),
                "uniformidade": uniformidade,
                "consecutivos": consecutivos,
                "bayesiano": bayes,
                "probabilidade": probability.resumo(modalidade),
            }
        if pedido.tipo == "backtest":
            return backtesting.backtest_completo(
                modalidade,
                matriz,
                concursos,
                concursos_avaliados=params.concursosAvaliados,
                jogos_por_concurso=params.jogosPorConcurso,
                sementes=params.sementes,
                candidatos=CANDIDATOS_PRODUCAO if params.configuracaoProducao else CANDIDATOS_BACKTEST,
                base=base,
                blocos=params.blocos,
                simulacoes_monte_carlo=params.simulacoesMonteCarlo,
                premios=params.premios,
                progresso=progresso,
            )
        if pedido.tipo == "otimizacao":
            return optimizer.otimizar(
                modalidade,
                matriz,
                concursos,
                concursos_avaliados=params.concursosAvaliados,
                tentativas=params.tentativas,
                finalistas=params.finalistas,
                jogos_por_concurso=params.jogosPorConcurso,
                candidatos=params.candidatos,
                sementes_avaliacao=params.sementesAvaliacao,
                base=base,
                progresso=progresso,
            )
        progresso(0.1, "Simulando")
        resultado = monte_carlo.simular_financeiro(
            modalidade,
            concursos=params.concursos,
            jogos_por_concurso=params.jogosPorConcurso,
            simulacoes=params.simulacoes,
            premios=params.premios,
            rng=np.random.default_rng(),
        )
        return {"modalidade": modalidade.id, **resultado}

    try:
        tarefa = fila.enviar(pedido.tipo, modalidade.id, params.model_dump(), executar)
    except FilaCheia as erro:
        raise HTTPException(429, "Já há tarefas demais na fila. Espere uma terminar.") from erro
    return tarefa.resumo()


@app.get("/tarefas")
def listar_tarefas() -> dict:
    return {"tarefas": [t.resumo() for t in fila.listar()]}


@app.get("/tarefas/{id_tarefa}")
def obter_tarefa(id_tarefa: str) -> dict:
    tarefa = fila.obter(id_tarefa)
    if not tarefa:
        raise HTTPException(404, "Tarefa não encontrada.")
    return tarefa.completa()
