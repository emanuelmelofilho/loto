#!/bin/bash
# Configura o envio de e-mails no servidor pelo Brevo (a DigitalOcean bloqueia as portas do Gmail),
# reinicia o backend e testa o login. A chave é digitada aqui e não fica no histórico do shell.
set -euo pipefail

SERVIDOR="${SERVIDOR:-root@157.245.249.43}"
CHAVE_SSH="${CHAVE_SSH:-$HOME/.ssh/verbohub_digitalocean}"
SSH=(ssh -i "$CHAVE_SSH" -o BatchMode=yes)
HOST=smtp-relay.brevo.com
PORTA=2525

read -rp "Remetente (e-mail validado no Brevo): " remetente
read -rp "Login SMTP do Brevo (ex.: 9a1b2c001@smtp-brevo.com): " usuario
read -rsp "Chave SMTP do Brevo: " senha
echo

# Os valores vão pela entrada padrão, não pela linha de comando do servidor.
printf '%s\n%s\n%s\n' "$remetente" "$usuario" "$senha" | "${SSH[@]}" "$SERVIDOR" "
  set -e
  read -r remetente; read -r usuario; read -r senha
  cd /opt/loto
  sed -i '/^SMTP_\(USER\|PASS\|HOST\|PORT\|FROM\)=/d' .env
  printf 'SMTP_HOST=$HOST\nSMTP_PORT=$PORTA\nSMTP_FROM=%s\nSMTP_USER=%s\nSMTP_PASS=%s\n' \"\$remetente\" \"\$usuario\" \"\$senha\" >> .env
  docker compose -f docker-compose.prod.yml up -d backend >/dev/null 2>&1
  sleep 3
  docker compose -f docker-compose.prod.yml exec -T backend node -e '
    require(\"/app/node_modules/nodemailer\").createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT),
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }, connectionTimeout: 15000 })
      .verify().then(() => console.log(\"Brevo aceitou as credenciais. E-mails ativos.\"),
        (e) => { console.error(\"Brevo recusou: \" + e.message); process.exit(1); });'
"
