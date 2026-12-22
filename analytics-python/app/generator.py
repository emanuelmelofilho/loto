"""Port do gerador de produção (backend/src/services/SimuladorService.ts).

Mesma lógica, passo a passo: perfis de frequência/tendência/atraso, amostragem ponderada sem
reposição em cinco estratégias, score heurístico com ruído e seleção de carteira anticorrelacionada.
A diferença é só de execução: os candidatos são gerados em lote com numpy, e o gerador de números
aleatórios é semeável, para que os experimentos sejam reproduzíveis.

Os pesos do perfil (45%, 35%, 20%) e as janelas viram parâmetros, que o otimizador pode variar.
Com `ParametrosGerador()` (padrão) o comportamento é o de produção.
"""
from __future__ import annotations

import math
from dataclasses import asdict, dataclass

import numpy as np

from .modalidades import Modalidade

ESTRATEGIAS = ("equilibrada", "quentes", "contraria", "ciclica", "caotica")

# Candidatos do gerador da tela e do backtest em produção.
CANDIDATOS_PRODUCAO = 8000
CANDIDATOS_BACKTEST = 1500


def _arredondar(valor: float) -> int:
    """Math.round do JavaScript (meio arredonda para cima), não o arredondamento bancário do Python."""
    return math.floor(valor + 0.5)


@dataclass(frozen=True)
class ParametrosGerador:
    peso_frequencia: float = 0.45
    peso_tendencia: float = 0.35
    peso_atraso: float = 0.20
    # Concursos usados nos perfis das dezenas e no score (repetidos do último).
    janela_perfis: int = 30
    janela_base: int = 10
    candidatos: int = CANDIDATOS_BACKTEST

    def como_dict(self) -> dict:
        return asdict(self)


@dataclass
class Perfis:
    score: np.ndarray
    frequencia: np.ndarray
    atraso: np.ndarray


@dataclass
class Carteira:
    jogos: np.ndarray  # (quantidade, dezenas_por_jogo), dezenas ordenadas
    scores: np.ndarray
    estrategias: list[str]


class Gerador:
    def __init__(self, modalidade: Modalidade, parametros: ParametrosGerador | None = None):
        self.modalidade = modalidade
        self.parametros = parametros or ParametrosGerador()
        n, k = modalidade.total_numeros, modalidade.dezenas_por_jogo
        self.n, self.k = n, k
        self.numeros = np.arange(1, n + 1)
        self.eh_moldura = np.array([numero in modalidade.moldura() for numero in self.numeros])
        self.eh_par = self.numeros % 2 == 0
        colunas = modalidade.colunas_volante
        self.linha = (self.numeros - 1) // colunas
        self.coluna = (self.numeros - 1) % colunas
        self.linhas_volante = modalidade.linhas_volante
        # Média e desvio-padrão da soma de k dezenas sorteadas sem reposição entre 1 e n.
        self.soma_media = k * (n + 1) / 2
        self.soma_desvio = math.sqrt((k * (n * n - 1) / 12) * ((n - k) / (n - 1)))
        # Limites de sobreposição entre jogos, proporcionais ao tamanho (10, 11 e 9 de 15 na Lotofácil).
        self.limite_inicial = _arredondar(k * 10 / 15)
        self.limite_final = _arredondar(k * 11 / 15)
        self.sobreposicao_tolerada = _arredondar(k * 9 / 15)

    # ------------------------------------------------------------------ perfis e score

    def calcular_perfis(self, recentes: np.ndarray) -> Perfis:
        """`recentes`: matriz booleana (concursos, n), do mais recente (linha 0) para o mais antigo."""
        total = recentes.shape[0]
        frequencia = recentes.sum(axis=0)
        pesos_tendencia = (total - np.arange(total))[:, None]
        tendencia = (recentes * pesos_tendencia).sum(axis=0)
        # Índice do concurso mais recente em que a dezena saiu (total se não saiu na janela).
        saiu = recentes.any(axis=0)
        atraso = np.where(saiu, recentes.argmax(axis=0), total)

        frequencia_norm = frequencia / total
        tendencia_norm = tendencia / (total * (total + 1) / 2)
        atraso_norm = atraso / total
        p = self.parametros
        score = frequencia_norm * p.peso_frequencia + tendencia_norm * p.peso_tendencia + atraso_norm * p.peso_atraso
        return Perfis(score=score, frequencia=frequencia_norm, atraso=atraso_norm)

    def pontuar(self, jogos: np.ndarray, perfis: Perfis, ultimo: np.ndarray) -> np.ndarray:
        """Score heurístico de cada jogo. `jogos`: matriz booleana (m, n); `ultimo`: booleana (n,)."""
        ref = self.modalidade.referencias
        meio = lambda faixa: (faixa[0] + faixa[1]) / 2  # noqa: E731
        dentro = lambda valor, faixa: (valor >= faixa[0]) & (valor <= faixa[1])  # noqa: E731
        espalhamento_minimo = lambda dimensao: math.floor(min(dimensao, self.k) * 0.8)  # noqa: E731

        jogos_f = jogos.astype(np.float64)
        soma = jogos_f @ self.numeros
        pares = jogos_f @ self.eh_par
        moldura = jogos_f @ self.eh_moldura
        repetidos = jogos_f @ ultimo
        linhas = (jogos_f @ np.eye(self.linhas_volante)[self.linha] > 0).sum(axis=1)
        colunas = (jogos_f @ np.eye(self.modalidade.colunas_volante)[self.coluna] > 0).sum(axis=1)
        qualidade = jogos_f @ perfis.score

        # Pesos calibrados na Lotofácil (15 dezenas); qualidade e soma normalizadas para valer igual nas outras.
        score = qualidade * (1500 / self.k)
        score -= np.abs(soma - self.soma_media) / self.soma_desvio * 2.2
        score += np.where(dentro(pares, ref["pares"]), 8, -np.abs(pares - meio(ref["pares"])) * 2)
        score += np.where(dentro(moldura, ref["moldura"]), 5, -np.abs(moldura - meio(ref["moldura"])))
        espalhado = (linhas >= espalhamento_minimo(self.linhas_volante)) & (
            colunas >= espalhamento_minimo(self.modalidade.colunas_volante)
        )
        score += np.where(espalhado, 4, -3)
        score += np.where(dentro(repetidos, ref["repetidos"]), 3, -1)
        return np.round(score, 4)

    # ------------------------------------------------------------------ amostragem

    def _pesos(self, estrategia: str, perfis: Perfis, linhas: int, rng: np.random.Generator) -> np.ndarray:
        """Pesos de escolha de cada dezena (linhas, n). As estratégias com ruído sorteiam a cada passo."""
        forma = (linhas, self.n)
        if estrategia == "quentes":
            return np.broadcast_to(0.1 + perfis.score**2, forma)
        if estrategia == "contraria":
            return np.broadcast_to(0.1 + (1 - perfis.frequencia) * 0.7 + perfis.atraso * 0.3, forma)
        if estrategia == "ciclica":
            return 0.1 + np.abs(0.45 - perfis.atraso) + rng.random(forma) * 0.25
        if estrategia == "caotica":
            return 0.2 + rng.random(forma)
        return 0.2 + perfis.score * 0.55 + rng.random(forma) * 0.35

    def amostrar(self, estrategia: str, perfis: Perfis, quantidade: int, rng: np.random.Generator) -> np.ndarray:
        """Amostragem ponderada sem reposição, uma dezena por vez, como no TypeScript. Retorna (quantidade, n) bool."""
        escolhidos = np.zeros((quantidade, self.n), dtype=bool)
        linhas = np.arange(quantidade)
        for _ in range(self.k):
            pesos = np.where(escolhidos, 0.0, self._pesos(estrategia, perfis, quantidade, rng))
            acumulado = np.cumsum(pesos, axis=1)
            alvo = rng.random(quantidade) * acumulado[:, -1]
            indice = (acumulado < alvo[:, None]).sum(axis=1)
            escolhidos[linhas, np.minimum(indice, self.n - 1)] = True
        return escolhidos

    # ------------------------------------------------------------------ carteira

    def selecionar_carteira(
        self, jogos: np.ndarray, scores: np.ndarray, estrategias: np.ndarray, quantidade: int, rng: np.random.Generator
    ) -> list[int]:
        ordem = np.argsort(-scores, kind="stable")
        jogos, scores, estrategias = jogos[ordem], scores[ordem], estrategias[ordem]
        jogos_f = jogos.astype(np.float64)
        total = len(scores)

        disponivel = np.ones(total, dtype=bool)
        maior_intersecao = np.zeros(total)
        soma_intersecoes = np.zeros(total)
        estrategia_usada: set[int] = set()
        selecionados: list[int] = []

        while len(selecionados) < quantidade and disponivel.any():
            s = len(selecionados)
            limite = self.limite_inicial if s < 5 else self.limite_final
            permitido = disponivel & ((maior_intersecao <= limite) if s > 0 else True)
            repeticao_media = soma_intersecoes / s if s else np.zeros(total)
            estrategia_nova = np.where(np.isin(estrategias, list(estrategia_usada)), 0, 40)
            excesso = np.maximum(0, maior_intersecao - self.sobreposicao_tolerada)
            valor = (
                scores
                + estrategia_nova
                - repeticao_media * 2.5
                - excesso**2 * 5
                - soma_intersecoes * 0.45
                + rng.random(total) * 5
            )
            if permitido.any():
                escolhido = int(np.argmax(np.where(permitido, valor, -np.inf)))
            else:
                # Como no TypeScript: sem candidato dentro do limite, fica o primeiro que restou.
                escolhido = int(np.flatnonzero(disponivel)[0])

            selecionados.append(escolhido)
            disponivel[escolhido] = False
            estrategia_usada.add(int(estrategias[escolhido]))
            intersecao = jogos_f @ jogos_f[escolhido]
            maior_intersecao = np.maximum(maior_intersecao, intersecao)
            soma_intersecoes += intersecao

        return [int(ordem[i]) for i in selecionados]

    # ------------------------------------------------------------------ geração

    def gerar(self, historico: np.ndarray, quantidade: int, rng: np.random.Generator) -> Carteira:
        """`historico`: matriz booleana (concursos, n) em ordem cronológica (o último é o mais recente)."""
        if historico.shape[0] == 0:
            raise ValueError("Nenhum resultado carregado.")
        recentes = historico[::-1]
        perfis = self.calcular_perfis(recentes[: self.parametros.janela_perfis])
        base = recentes[: self.parametros.janela_base]

        total = self.parametros.candidatos
        # O TypeScript alterna as estratégias candidato a candidato; aqui cada uma recebe a mesma fatia.
        por_estrategia = [len(range(i, total, len(ESTRATEGIAS))) for i in range(len(ESTRATEGIAS))]
        blocos, rotulos = [], []
        for indice, (estrategia, quantos) in enumerate(zip(ESTRATEGIAS, por_estrategia)):
            if quantos:
                blocos.append(self.amostrar(estrategia, perfis, quantos, rng))
                rotulos.append(np.full(quantos, indice))
        jogos = np.vstack(blocos)
        estrategias = np.concatenate(rotulos)
        scores = self.pontuar(jogos, perfis, base[0]) + rng.random(len(jogos)) * 12

        # Candidatos repetidos: fica o de maior score.
        chaves = np.packbits(jogos, axis=1)
        ordem = np.argsort(-scores, kind="stable")
        _, primeiros = np.unique(chaves[ordem], axis=0, return_index=True)
        unicos = ordem[np.sort(primeiros)]
        jogos, scores, estrategias = jogos[unicos], scores[unicos], estrategias[unicos]

        escolhidos = self.selecionar_carteira(jogos, scores, estrategias, quantidade, rng)
        dezenas = np.array([self.numeros[jogos[i]] for i in escolhidos])
        return Carteira(
            jogos=dezenas,
            scores=scores[escolhidos],
            estrategias=[ESTRATEGIAS[estrategias[i]] for i in escolhidos],
        )


def matriz_resultados(resultados: list[dict], modalidade: Modalidade) -> tuple[np.ndarray, np.ndarray]:
    """Converte a lista do backend em (concursos ordenados, matriz booleana (concursos, n))."""
    ordenados = sorted(resultados, key=lambda r: r["concurso"])
    concursos = np.array([r["concurso"] for r in ordenados], dtype=int)
    matriz = np.zeros((len(ordenados), modalidade.total_numeros), dtype=bool)
    for linha, resultado in enumerate(ordenados):
        dezenas = np.asarray(resultado["dezenas"], dtype=int)
        if len(dezenas) != modalidade.dezenas_por_jogo or dezenas.min() < 1 or dezenas.max() > modalidade.total_numeros:
            raise ValueError(f"Concurso {resultado['concurso']} com dezenas inválidas.")
        matriz[linha, dezenas - 1] = True
    return concursos, matriz
