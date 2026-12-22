"""Fila de tarefas em memória: uma por vez, para não disputar a única CPU do servidor com o site."""
from __future__ import annotations

import threading
import time
import traceback
import uuid
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Any, Callable

MAXIMO_NA_FILA = 3
HISTORICO = 20


class FilaCheia(Exception):
    pass


@dataclass
class Tarefa:
    id: str
    tipo: str
    modalidade: str
    parametros: dict
    status: str = "na-fila"  # na-fila, executando, concluida, erro
    progresso: float = 0.0
    mensagem: str = "Aguardando"
    criadaEm: float = field(default_factory=time.time)
    iniciadaEm: float | None = None
    concluidaEm: float | None = None
    resultado: Any = None
    erro: str | None = None

    def resumo(self) -> dict:
        return {
            "id": self.id,
            "tipo": self.tipo,
            "modalidade": self.modalidade,
            "parametros": self.parametros,
            "status": self.status,
            "progresso": round(self.progresso, 4),
            "mensagem": self.mensagem,
            "criadaEm": self.criadaEm,
            "iniciadaEm": self.iniciadaEm,
            "concluidaEm": self.concluidaEm,
            "erro": self.erro,
        }

    def completa(self) -> dict:
        return {**self.resumo(), "resultado": self.resultado}


class Fila:
    def __init__(self) -> None:
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="analise")
        self._tarefas: OrderedDict[str, Tarefa] = OrderedDict()
        self._trava = threading.Lock()

    def enviar(self, tipo: str, modalidade: str, parametros: dict, funcao: Callable[[Callable[[float, str], None]], Any]) -> Tarefa:
        with self._trava:
            pendentes = sum(t.status in ("na-fila", "executando") for t in self._tarefas.values())
            if pendentes >= MAXIMO_NA_FILA:
                raise FilaCheia()
            tarefa = Tarefa(id=uuid.uuid4().hex, tipo=tipo, modalidade=modalidade, parametros=parametros)
            self._tarefas[tarefa.id] = tarefa
            self._limpar()
        self._executor.submit(self._executar, tarefa, funcao)
        return tarefa

    def _executar(self, tarefa: Tarefa, funcao) -> None:
        tarefa.status, tarefa.iniciadaEm, tarefa.mensagem = "executando", time.time(), "Iniciando"

        def progresso(fracao: float, mensagem: str) -> None:
            tarefa.progresso = max(tarefa.progresso, min(1.0, fracao))
            tarefa.mensagem = mensagem

        try:
            tarefa.resultado = funcao(progresso)
            tarefa.status, tarefa.progresso, tarefa.mensagem = "concluida", 1.0, "Concluída"
        except ValueError as erro:
            tarefa.status, tarefa.erro = "erro", str(erro)
        except Exception as erro:  # noqa: BLE001 - qualquer falha vira erro da tarefa, sem derrubar a fila
            traceback.print_exc()
            tarefa.status, tarefa.erro = "erro", f"Falha inesperada: {erro}"
        finally:
            tarefa.concluidaEm = time.time()

    def _limpar(self) -> None:
        terminadas = [t for t in self._tarefas.values() if t.status in ("concluida", "erro")]
        for tarefa in terminadas[: max(0, len(self._tarefas) - HISTORICO)]:
            del self._tarefas[tarefa.id]

    def obter(self, id_tarefa: str) -> Tarefa | None:
        return self._tarefas.get(id_tarefa)

    def listar(self) -> list[Tarefa]:
        return list(reversed(self._tarefas.values()))
