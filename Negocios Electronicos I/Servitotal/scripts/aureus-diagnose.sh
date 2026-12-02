#!/usr/bin/env bash
#
# Diagnóstico de la integración Servitotal -> AureusERP.
# Ejecutar en el VPS (mismo usuario que corre Node):
#   ./scripts/aureus-diagnose.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${ENV_FILE:-${SCRIPT_DIR}/../.env.local}"
BASE_URL="${AUREUS_CRON_URL:-${APP_URL:-http://127.0.0.1:3000}}"

if [ -f "${ENV_FILE}" ]; then
  set -a
  # shellcheck disable=SC1090
  . "${ENV_FILE}"
  set +a
  BASE_URL="${AUREUS_CRON_URL:-${APP_URL:-${BASE_URL}}}"
fi

BASE_URL="${BASE_URL%/}"

echo "== Variables =="
for name in AUREUS_SYNC_ENABLED AUREUS_API_URL AUREUS_API_KEY AUREUS_API_PREFIX CRON_SECRET FIREBASE_SERVICE_ACCOUNT_JSON FIREBASE_CLIENT_EMAIL FIREBASE_PRIVATE_KEY; do
  value="${!name:-}"
  if [ -n "${value}" ]; then
    echo "  ${name}=presente"
  else
    echo "  ${name}=VACÍA"
  fi
done

echo
echo "== Health de Servitotal =="
curl -sS "${BASE_URL}/api/integrations/aureus/health" || true
echo

if [ -n "${AUREUS_API_URL:-}" ] && [ -n "${AUREUS_API_KEY:-}" ]; then
  echo
  echo "== Health directo de AureusERP =="
  ERP_HEALTH="${AUREUS_API_URL%/}${AUREUS_API_PREFIX:-/api/v1}/health"
  curl -sS -o /tmp/aureus-erp-health.json -w "HTTP %{http_code}\n" \
    -H "X-API-Key: ${AUREUS_API_KEY}" "${ERP_HEALTH}" || true
  head -c 800 /tmp/aureus-erp-health.json 2>/dev/null || true
  echo
fi

if [ -n "${CRON_SECRET:-}" ]; then
  echo
  echo "== Procesando cola ahora =="
  curl -sS -X POST "${BASE_URL}/api/integrations/aureus/process" \
    -H "Authorization: Bearer ${CRON_SECRET}" \
    -H "Content-Type: application/json" \
    -d '{"limit":25}' || true
  echo
else
  echo
  echo "CRON_SECRET vacío: no se puede probar /process en producción."
fi

LOG_FILE="${OUTBOX_LOG_FILE:-${HOME:-/tmp}/servitotal-aureus.log}"
if [ -f "${LOG_FILE}" ]; then
  echo
  echo "== Últimas líneas del log (${LOG_FILE}) =="
  tail -20 "${LOG_FILE}" || true
fi
