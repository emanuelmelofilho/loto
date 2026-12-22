FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    # Uma thread por biblioteca numérica: o servidor tem uma CPU e a fila já roda uma tarefa por vez.
    OMP_NUM_THREADS=1 \
    OPENBLAS_NUM_THREADS=1 \
    MKL_NUM_THREADS=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

# Sem root dentro do container.
RUN useradd --create-home --uid 10001 analise
USER analise

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/saude', timeout=3)"

# Prioridade baixa (nice 10): quando o site e uma análise disputam a CPU, o site ganha.
CMD ["nice", "-n", "10", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
