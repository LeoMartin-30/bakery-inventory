#!/usr/bin/env bash
# Copies the production variables from .env.local to Vercel, as sensitive values. Run it yourself:
#   bash scripts/vercel-env.sh
# Nothing is printed but the variable names.
set -euo pipefail
cd "$(dirname "$0")/.."

get() { grep -E "^$1=" .env.local | tail -1 | cut -d= -f2- || true; }
put() { printf '%s' "$2" | npx vercel env add "$1" production --sensitive --force >/dev/null && echo "✓ $1"; }

for name in SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY APP_PASSWORD MISTRAL_API_KEY; do
  v=$(get "$name")
  if [ -z "$v" ]; then echo "✗ $name vide dans .env.local"; exit 1; fi
  put "$name" "$v"
done
# Cron secret for /api/cron/captures: generated once, kept in .env.local.
if [ -z "$(get CRON_SECRET)" ]; then printf 'CRON_SECRET=%s\n' "$(openssl rand -hex 32)" >> .env.local; fi
put CRON_SECRET "$(get CRON_SECRET)"
# Optional ones: only when set.
for name in APP_EMAIL AUTH_SECRET GOOGLE_GENERATIVE_AI_API_KEY BAKERY_ID MISTRAL_VISION_MODEL MISTRAL_FALLBACK_MODEL GEMINI_MODEL AI_TIMEOUT_MS; do
  v=$(get "$name")
  if [ -n "$v" ]; then put "$name" "$v"; fi
done
echo "Fini. Dis à Claude de déployer."
