#!/bin/bash
# Atualiza os resultados do servidor de produção. A API da Caixa recusa IPs de fora do Brasil,
# então a consulta é feita desta máquina: baixa os db*.json do servidor, sincroniza e devolve.
# Agendado de hora em hora pelo launchd (scripts/br.com.simulab.sincronizar.plist).
set -euo pipefail

SERVIDOR="${SERVIDOR:-root@157.245.249.43}"
CHAVE_SSH="${CHAVE_SSH:-$HOME/.ssh/verbohub_digitalocean}"
REMOTO=/opt/loto
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
SSH=(ssh -i "$CHAVE_SSH" -o BatchMode=yes -o ConnectTimeout=15)
SCP=(scp -q -i "$CHAVE_SSH" -o BatchMode=yes -o ConnectTimeout=15)
ARQUIVOS=(db.json db-megasena.json db-quina.json)

TEMP="$(mktemp -d)"
trap 'rm -rf "$TEMP"' EXIT

echo "== $(date '+%Y-%m-%d %H:%M:%S')"
for arquivo in "${ARQUIVOS[@]}"; do
  "${SCP[@]}" "$SERVIDOR:$REMOTO/data/$arquivo" "$TEMP/"
done

# Mesmo se uma modalidade falhar, as outras podem ter sido atualizadas.
saida="$(cd "$RAIZ/backend" && node -r ts-node/register/transpile-only utils/sincronizarArquivos.ts "$TEMP")" || status=$?
echo "$saida"

if grep -q '^ATUALIZADO$' <<<"$saida"; then
  for arquivo in "${ARQUIVOS[@]}"; do
    "${SCP[@]}" "$TEMP/$arquivo" "$SERVIDOR:$REMOTO/data/$arquivo.novo"
  done
  "${SSH[@]}" "$SERVIDOR" "cd $REMOTO/data && for a in ${ARQUIVOS[*]}; do mv \$a.novo \$a; done && cd $REMOTO && docker compose -f docker-compose.prod.yml restart backend >/dev/null 2>&1"
  echo "Servidor atualizado e backend reiniciado."
fi

exit "${status:-0}"
