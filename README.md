# loto
Sistema de análise, geração e acompanhamento de jogos da Lotofácil, Mega-Sena e Quina.

## Produtos

Depois do login o usuário escolhe o produto; cada um fica em `/<produto>/...` no frontend (`lotofacil`, `megasena`, `quina`) e usa a cor oficial da Caixa. As regras de cada produto (dezenas, faixas de prêmio, limites do fechamento, referências do raio-x) estão em `backend/src/modalidades.ts` e `frontend/src/modalidades.ts`, que devem ser mantidos em sincronia.

Os resultados ficam em arquivos separados: `backend/db.json` (Lotofácil), `backend/db-megasena.json` e `backend/db-quina.json`. Os jogos acompanhados ficam todos em `backend/jogos-acompanhados.json`, com o campo `modalidade` (ausente = Lotofácil).

## Contas, confirmação e assinatura

- No cadastro a pessoa escolhe os produtos. Um link de confirmação é enviado por e-mail e vale **5 minutos**; depois disso o cadastro e os dados dela são apagados (o backend verifica a cada 30 segundos).
- Cada produto custa R$ 5/mês e os três juntos R$ 12 (`PRECO_POR_PRODUTO`, `PRECO_COMBO`). O pagamento é por Pix manual: a pessoa vê o valor e a chave em **Assinatura** e coloca o e-mail na mensagem do Pix.
- O administrador (`ADMIN_EMAIL`) vê em **Administração** quem pagou, registra os pagamentos (cada um libera 30 dias, somando ao que ainda restar) e pode revogar acessos. A API recusa (`403 SEM_ACESSO`) as rotas de um produto sem acesso ativo.
- Login, cadastro e confirmação têm limite de tentativas por IP.

Configuração: copie `.env.example` para `.env` na raiz e preencha (SMTP do Gmail com senha de app, chave Pix, URL pública).

## Atualização dos resultados

O backend consulta automaticamente a API oficial da Caixa ao iniciar e a cada hora, um produto de cada vez. Os concursos novos são mesclados ao arquivo do produto, sem duplicação; numa base vazia o progresso é salvo a cada 100 concursos.

A API escolhe o produto pelo cabeçalho `X-Modalidade` (o frontend envia automaticamente). Sem o cabeçalho, vale a Lotofácil.

Também é possível solicitar uma atualização manual. Todas as rotas da API, exceto cadastro e login, exigem autenticação:

```bash
TOKEN=$(curl -s -H "Content-Type: application/json" \
  -d '{"email":"seu@email.com","senha":"sua-senha"}' \
  http://localhost:5001/api/auth/login | sed -E 's/.*"token":"([^"]+)".*/\1/')

curl -X POST -H "Authorization: Bearer $TOKEN" -H "X-Modalidade: megasena" http://localhost:5001/sincronizar-resultados
```

Se a Caixa limitar temporariamente as requisições (`HTTP 429`), a aplicação continua disponível e tentará novamente no próximo ciclo.
