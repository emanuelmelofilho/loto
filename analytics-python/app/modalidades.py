"""Regras de cada produto. Mantenha em sincronia com backend/src/modalidades.ts."""
from __future__ import annotations

import math
from dataclasses import dataclass, field

Faixa = tuple[int, int]


@dataclass(frozen=True)
class Modalidade:
    id: str
    nome: str
    total_numeros: int
    dezenas_por_jogo: int
    # Pontuações premiadas, da menor para a maior.
    faixas_premio: tuple[int, ...]
    colunas_volante: int
    referencias: dict[str, Faixa]
    # Preço da aposta mínima e prêmio por faixa, em reais, usados na avaliação financeira.
    # As faixas por rateio variam a cada concurso: os valores abaixo são estimativas e podem
    # ser substituídos em cada execução.
    preco_aposta: float
    premios_referencia: dict[int, float] = field(default_factory=dict)
    premios_fixos: tuple[int, ...] = ()

    @property
    def universo(self) -> list[int]:
        return list(range(1, self.total_numeros + 1))

    @property
    def linhas_volante(self) -> int:
        return math.ceil(self.total_numeros / self.colunas_volante)

    def moldura(self) -> set[int]:
        """Dezenas na borda do volante (primeira/última linha ou coluna)."""
        colunas, linhas = self.colunas_volante, self.linhas_volante
        return {
            n
            for n in self.universo
            if (n - 1) // colunas in (0, linhas - 1) or (n - 1) % colunas in (0, colunas - 1)
        }


MODALIDADES: dict[str, Modalidade] = {
    "lotofacil": Modalidade(
        id="lotofacil",
        nome="Lotofácil",
        total_numeros=25,
        dezenas_por_jogo=15,
        faixas_premio=(11, 12, 13, 14, 15),
        colunas_volante=5,
        referencias={"soma": (180, 220), "pares": (6, 9), "primos": (4, 6), "moldura": (9, 11), "repetidos": (8, 10)},
        preco_aposta=3.50,
        premios_referencia={11: 7.0, 12: 14.0, 13: 35.0, 14: 1_800.0, 15: 1_500_000.0},
        premios_fixos=(11, 12, 13),
    ),
    "megasena": Modalidade(
        id="megasena",
        nome="Mega-Sena",
        total_numeros=60,
        dezenas_por_jogo=6,
        faixas_premio=(4, 5, 6),
        colunas_volante=10,
        referencias={"soma": (140, 225), "pares": (2, 4), "primos": (1, 3), "moldura": (2, 4), "repetidos": (0, 1)},
        preco_aposta=6.00,
        premios_referencia={4: 1_000.0, 5: 45_000.0, 6: 50_000_000.0},
    ),
    "quina": Modalidade(
        id="quina",
        nome="Quina",
        total_numeros=80,
        dezenas_por_jogo=5,
        faixas_premio=(2, 3, 4, 5),
        colunas_volante=10,
        referencias={"soma": (150, 255), "pares": (2, 3), "primos": (1, 2), "moldura": (1, 3), "repetidos": (0, 1)},
        preco_aposta=3.00,
        premios_referencia={2: 4.0, 3: 60.0, 4: 6_000.0, 5: 10_000_000.0},
    ),
}


def obter(id_modalidade: str) -> Modalidade:
    try:
        return MODALIDADES[id_modalidade]
    except KeyError as erro:
        raise ValueError(f"Modalidade inválida: {id_modalidade}.") from erro
