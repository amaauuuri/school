#!/usr/bin/env bash
#
# Procesa la cola de integración Servitotal -> AureusERP.
# Pensado para crontab local en AWS Lightsail (no Vercel).
#
# crontab -e:
#   * * * * * /var/www/servitotal/scripts/aureus-cron.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${ENV_FILE:-${SCRIPT_DIR}/../.env.local}"
BASE_URL="${AUREUS_CRON_URL:-${APP_URL:-http://127.0.0.1:3000}}"
LIMIT="${OUTBOX_BATCH_LIMIT:-50}"
LOG_FILE="${OUTBOX_LOG_FILE:-${HOME:-/tmp}/servitotal-aureus.log}"
LOCK_FILE="${OUTBOX_LOCK_FILE:-/tmp/servitotal-aureus.lock}"
RESPONSE_FILE="${OUTBOX_RESPONSE_FILE:-/tmp/servitotal-aureus-response.json}"

if [ -f "${ENV_FILE}" ]; then
  set -a
  # shellcheck disable=SC1090
  . "${ENV_FILE}"
  set +a
  BASE_URL="${AUREUS_CRON_URL:-${APP_URL:-${BASE_URL}}}"
fi

if [ "${AUREUS_SYNC_ENABLED:-false}" != "true" ]; then
  printf '%s skipped (AUREUS_SYNC_ENABLED=false)\n' "$(date -Is)" >> "${LOG_FILE}"
  exit 0
fi

BASE_URL="${BASE_URL%/}"
AUTH_HEADER=()
if [ -n "${CRON_SECRET:-}" ]; then
  AUTH_HEADER=(-H "Authorization: Bearer ${CRON_SECRET}")
fi

run() {
  local code
  code="$(
    curl -sS -m 240 -o "${RESPONSE_FILE}" -w "%{http_code}" \
      -X POST "${BASE_URL}/api/integrations/aureus/process" \
      -H "Content-Type: application/json" \
      "${AUTH_HEADER[@]}" \
      -d "{\"limit\":${LIMIT}}" || echo "000"
  )"

  local body
  body="$(head -c 800 "${RESPONSE_FILE}" 2>/dev/null || true)"
  printf '%s HTTP %s %s\n' "$(date -Is)" "${code}" "${body}" >> "${LOG_FILE}"
}

if command -v flock >/dev/null 2>&1; then
  flock -n "${LOCK_FILE}" run || true
else
  run
fi
