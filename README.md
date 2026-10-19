# loto
Sistema de geração de numero para a lotofacil

## Atualização dos resultados

O backend consulta automaticamente a API oficial da Caixa ao iniciar e a cada 6 horas. Os concursos novos são mesclados ao `backend/db.json`, sem duplicação.

Também é possível solicitar uma atualização manual. Todas as rotas da API, exceto cadastro e login, exigem autenticação:

```bash
TOKEN=$(curl -s -H "Content-Type: application/json" \
  -d '{"email":"seu@email.com","senha":"sua-senha"}' \
  http://localhost:5001/api/auth/login | sed -E 's/.*"token":"([^"]+)".*/\1/')

curl -X POST -H "Authorization: Bearer $TOKEN" http://localhost:5001/sincronizar-resultados
```

Se a Caixa limitar temporariamente as requisições (`HTTP 429`), a aplicação continua disponível e tentará novamente no próximo ciclo.
