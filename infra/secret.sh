#!/usr/bin/env bash
# Store the model key in Secret Manager, once. The key is typed or pasted at the prompt, or
# piped in, and is not shown, not written to a file and not kept in the shell history.
#
#   PROJECT_ID=my-project ./infra/secret.sh anthropic
#   PROJECT_ID=my-project ./infra/secret.sh gemini
#   pbpaste | PROJECT_ID=my-project ./infra/secret.sh anthropic     # from the clipboard on a Mac
#
# Afterwards deploy with MODEL_PROVIDER set to the same name (infra/deploy.sh), or set the
# repository variables MODEL_PROVIDER and MODEL_SPEND_CAP_USD and push.
set -euo pipefail
cd "$(dirname "$0")/.."
. infra/names.sh

case "${1:-}" in
  anthropic) SECRET="$ANTHROPIC_SECRET" ;;
  gemini) SECRET="$GEMINI_SECRET" ;;
  *) echo "Say which key: anthropic or gemini" >&2; exit 1 ;;
esac

# From the keyboard, or piped in (for example from the clipboard: pbpaste | ./infra/secret.sh anthropic).
if [ -t 0 ]; then
  read -r -s -p "Paste the $1 key and press Enter: " key
  echo
else
  read -r key || true
fi
key="${key//[[:space:]]/}"
[ -n "$key" ] || { echo "No key was given. Nothing was stored." >&2; exit 1; }

gcloud services enable secretmanager.googleapis.com
if gcloud secrets describe "$SECRET" >/dev/null 2>&1; then
  printf '%s' "$key" | gcloud secrets versions add "$SECRET" --data-file=- >/dev/null
else
  printf '%s' "$key" | gcloud secrets create "$SECRET" --data-file=- --replication-policy=automatic >/dev/null
fi
unset key

# The service reads the key; the account GitHub deploys as may only see that it exists.
for pair in "${RUN_SA}=roles/secretmanager.secretAccessor" "${DEPLOY_SA}=roles/secretmanager.viewer"; do
  account="${pair%%=*}"
  if gcloud iam service-accounts describe "$account" >/dev/null 2>&1; then
    gcloud secrets add-iam-policy-binding "$SECRET" --member="serviceAccount:${account}" --role="${pair#*=}" >/dev/null
  fi
done
echo "Stored as ${SECRET}."
