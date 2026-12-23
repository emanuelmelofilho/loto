# loto
Sistema de análise, geração e acompanhamento de jogos da Lotofácil, Mega-Sena e Quina.

## Produtos

Depois do login o usuário escolhe o produto; cada um fica em `/<produto>/...` no frontend (`lotofacil`, `megasena`, `quina`) e usa a cor oficial da Caixa. As regras de cada produto (dezenas, faixas de prêmio, limites do fechamento, referências do raio-x) estão em `backend/src/modalidades.ts` e `frontend/src/modalidades.ts`, que devem ser mantidos em sincronia.

Os resultados ficam em arquivos separados: `backend/db.json` (Lotofácil), `backend/db-megasena.json` e `backend/db-quina.json`. Os jogos acompanhados ficam todos em `backend/jogos-acompanhados.json`, com o campo `modalidade` (ausente = Lotofácil).

## Contas, confirmação e assinatura

- No cadastro a pessoa escolhe os produtos. Um link de confirmação é enviado por e-mail e vale **5 minutos**; depois disso o cadastro e os dados dela são apagados (o backend verifica a cada 30 segundos).
- Cada produto custa R$ 3/mês; na promoção, quem leva os três paga só dois (R$ 6) (`PRECO_POR_PRODUTO`, `PRECO_COMBO`). O pagamento é por Pix manual: a pessoa vê o valor e a chave em **Assinatura** e coloca o e-mail na mensagem do Pix.
- O administrador (`ADMIN_EMAIL`) vê em **Administração** quem pagou, registra os pagamentos (cada um libera 30 dias, somando ao que ainda restar) e pode revogar acessos. A API recusa (`403 SEM_ACESSO`) as rotas de um produto sem acesso ativo.
- Login, cadastro e confirmação têm limite de tentativas por IP.

Configuração: copie `.env.example` para `.env` na raiz e preencha (SMTP do Gmail com senha de app, chave Pix, URL pública).

## Laboratório estatístico (Python)

O administrador tem a tela **Laboratório** (`/admin/laboratorio`). Nela rodam os motores do serviço `analytics-python`: frequências com inferência bayesiana, backtest robusto com várias sementes e teste de Monte Carlo, otimização dos pesos com Optuna (treino, validação e teste) e simulação financeira. O backend Node só repassa as chamadas, pelas rotas `/api/admin/laboratorio/*`, que são restritas ao administrador. O serviço Python não tem porta publicada.

Os dois trabalham em conjunto: o Node gera os jogos com os pesos guardados em `parametros-gerador.json` (por produto; sem o arquivo, vale o padrão do código). O Python testa e otimiza a partir desses pesos, e o administrador pode aplicar no gerador do site uma otimização que tenha superado a produção no teste. Detalhes em [analytics-python/README.md](analytics-python/README.md).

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

## Produção

Roda num droplet da DigitalOcean (`simulab-prod`, em `/opt/loto`) com `docker-compose.prod.yml`: o backend compilado e o Caddy servindo o frontend estático, repassando as rotas da API e emitindo o certificado HTTPS. Os arquivos de dados ficam em `/opt/loto/data` no servidor (fora do git). Enquanto não há domínio próprio, o endereço é `https://157-245-249-43.sslip.io`.

O `.env` do servidor precisa, além do que está no `.env.example`, de `SITE_ADDRESS` (o domínio sem `https://`), e `APP_URL` deve apontar para o mesmo endereço. Para publicar uma nova versão:

```bash
rsync -az --exclude node_modules --exclude dist --exclude .git --exclude 'backend/db*.json' --exclude backend/usuarios.json --exclude backend/jogos-acompanhados.json --exclude .env ./ root@157.245.249.43:/opt/loto/
ssh root@157.245.249.43 'cd /opt/loto && docker compose -f docker-compose.prod.yml up -d --build'
```

A API da Caixa recusa o servidor (fica nos EUA). Por isso o próprio backend, de hora em hora, cai para o espelho comunitário `loteriascaixa-api.herokuapp.com` quando a Caixa falha. Como reforço, os resultados também são atualizados a partir de uma máquina no Brasil: `scripts/sincronizar-producao.sh` baixa os `db*.json` do servidor, sincroniza, devolve e reinicia o backend se houver concurso novo. No Mac ele roda de hora em hora pelo launchd, enquanto o computador estiver ligado (log em `~/Library/Logs/simulab-sincronizar.log`):

```bash
cp scripts/br.com.simulab.sincronizar.plist ~/Library/LaunchAgents/
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/br.com.simulab.sincronizar.plist
```

O plist tem caminhos absolutos (projeto e Node do nvm); ajuste-os se mudarem. O envio de e-mails em produção é pelo Brevo na porta 2525, porque a DigitalOcean bloqueia as portas de SMTP do Gmail; para configurar, rode `scripts/configurar-smtp.sh` com o remetente, o login e a chave SMTP do Brevo.
