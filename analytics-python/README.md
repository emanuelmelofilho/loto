# analytics-python

Laboratório estatístico do SimuLab: motores em Python para experimentação, otimização e validação do gerador. Só o administrador usa (tela **Laboratório**, em `/admin/laboratorio`). O gerador que os usuários usam continua no Node.

## Como se encaixa

```
navegador ──> backend Node (/api/admin/laboratorio/*, somenteAdmin)
                 │  anexa os resultados do produto pedido e os parâmetros do gerador em uso
                 └──> analytics (FastAPI, porta 8000, só na rede interna do Docker)
```

### Node e Python em conjunto

O gerador dos usuários roda no Node (`backend/src/services/SimuladorService.ts`). Os pesos (frequência, tendência e atraso) e as janelas dele ficam em `parametros-gerador.json`, por produto. Sem esse arquivo, vale o padrão do código (`backend/src/parametrosGerador.ts`: 45/35/20, janelas 30 e 10).

1. A cada tarefa, o Node manda ao Python os parâmetros em uso. O backtest testa exatamente eles, e a otimização os usa como primeira tentativa e como referência no teste final.
2. A otimização devolve uma `recomendacao`. Ela só recomenda aplicar se os pesos otimizados superarem os de produção no conjunto de teste, com a correção de Holm.
3. Na tela, **Aplicar no gerador** chama `POST /api/admin/laboratorio/parametros/:produto/aplicar`. O Node busca os números na própria tarefa do Python, não no navegador, e grava a evidência junto. Ele recusa a troca nestes casos:
   - a otimização comparou com uma configuração que não é mais a atual;
   - a otimização não teve significância e o administrador não confirmou.
4. A próxima geração do site já usa os pesos novos. **Restaurar padrão** volta ao do código.

As análises rodam numa fila em memória, **uma por vez** e com prioridade baixa (`nice 10`, uma thread por biblioteca numérica). Em produção, o container tem limite de 450 MB e 0,85 CPU, porque o droplet tem 1 CPU e ~1 GB. O histórico de execuções fica só na memória e se perde quando o serviço reinicia.

## Módulos (`app/`)

| Arquivo | O que faz |
|---|---|
| `generator.py` | Port fiel do `SimuladorService.ts`, vetorizado com numpy e com semente. Os pesos (45/35/20) e as janelas viram parâmetros. |
| `probability.py` | Hipergeométrica exata, probabilidade de prêmio e valor esperado da aposta. |
| `statistical_tests.py` | Teste t pareado, Wilcoxon, IC por bootstrap, correções de Holm e Benjamini-Hochberg, qui-quadrado de uniformidade corrigido para sorteio sem reposição (X²·(n−1)/(n−d) ~ χ²ₙ₋₁) e repetições entre concursos. |
| `bayesian.py` | Beta-binomial por dezena: posteriori, IC de credibilidade, P(acima do justo), fator de Bayes contra o sorteio justo e P(ser a mais frequente). |
| `monte_carlo.py` | Teste de permutação dos sorteios (mantém os jogos gerados e troca o sorteio real) e simulação do resultado financeiro. |
| `backtesting.py` | Walk-forward com várias sementes, janelas de tempo, divisão treino/validação/teste, retorno financeiro e família de comparações corrigida. |
| `optimizer.py` | Optuna (TPE) sobre os pesos e as janelas no treino, seleção na validação e avaliação única no teste. A configuração de produção entra como primeira tentativa. |
| `jobs.py` / `main.py` | Fila de tarefas e API (`POST /tarefas`, `GET /tarefas[/{id}]`, `GET /modalidades`, `GET /saude`). |

As regras dos produtos ficam em `app/modalidades.py`. Mantenha esse arquivo em sincronia com `backend/src/modalidades.ts`. Ele também guarda o preço da aposta e os prêmios de referência: os fixos da Lotofácil (11 a 13 acertos) são os oficiais, e as faixas por rateio são estimativas que podem ser trocadas na tela.

## Testes

```bash
docker build -t loto-analytics .
docker run --rm -v "$PWD":/src -w /src --user root loto-analytics \
  sh -c "pip install -q -r requirements-dev.txt && python -m pytest -q"
```

`tests/test_generator.py` confere o port contra o TypeScript de produção. Os perfis precisam bater com tolerância de 1e-12 e o score com 1e-9, nos três produtos. Se o `SimuladorService.ts` mudar, regenere a referência com o comando no topo de `tests/fixtures/gerar_paridade.ts` e ajuste o Python até os testes passarem de novo.
