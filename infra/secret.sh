#!/usr/bin/env bash
# Store the model key in Secret Manager, once. The key is typed or pasted at the prompt, or
# piped in, and is not shown, not written to a file and not kept in the shell history.
#
#   PROJECT_ID=my-project ./infra/secret.sh anthropic
#   PROJECT_ID=my-project ./infra/secret.sh gemini
#   pbpaste | PROJECT_ID=my-project ./infra/secret.sh anthropic     # from the clipboard on a Mac
#
# Before anything is stored the key is tried with one call that lists the provider's models,
# which costs nothing. A key the provider refuses, or one that could not be tried, is not stored.
#
# Afterwards the model is chosen in one place:
#   - when GitHub deploys are set up (infra/github-setup.sh): the repository variables
#     MODEL_PROVIDER and MODEL_SPEND_CAP_USD, then run the Deploy workflow. Every push deploys
#     with those two values, so a model switched on by hand is switched off by the next push.
#   - before that: a deploy by hand with MODEL_PROVIDER set to the same name (infra/deploy.sh).
set -euo pipefail
cd "$(dirname "$0")/.."
. infra/names.sh

case "${1:-}" in
  anthropic) SECRET="$ANTHROPIC_SECRET"; LIST_URL="${KEY_CHECK_URL:-https://api.anthropic.com/v1/models}" ;;
  gemini) SECRET="$GEMINI_SECRET"; LIST_URL="${KEY_CHECK_URL:-https://generativelanguage.googleapis.com/v1beta/models}" ;;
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

# One free call with the key: list the models. The key travels in a header that curl reads from
# standard input, through a pipe: it is not in the list of running programs (printf is part of
# the shell) and not in a temporary file (a here-string would write one in older versions of
# bash). KEY_CHECK_URL is for testing this script.
case "$1" in
  anthropic) status="$(printf 'x-api-key: %s\n' "$key" | curl -sS --max-time 30 -o /dev/null -w '%{http_code}' "$LIST_URL" -H 'anthropic-version: 2023-06-01' -H @-)" || status=000 ;;
  gemini) status="$(printf 'x-goog-api-key: %s\n' "$key" | curl -sS --max-time 30 -o /dev/null -w '%{http_code}' "$LIST_URL" -H @-)" || status=000 ;;
esac
case "$status" in
  200) echo "The key works: the $1 API listed its models." ;;
  400|401|403) echo "The $1 API refused this key (HTTP $status). Nothing was stored." >&2; exit 1 ;;
  000) echo "The key could not be tried: no answer from ${LIST_URL}. Nothing was stored." >&2; exit 1 ;;
  *) echo "The key could not be tried: the $1 API answered HTTP $status. Nothing was stored." >&2; exit 1 ;;
esac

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
echo "Next: set the repository variables MODEL_PROVIDER=$1 and MODEL_SPEND_CAP_USD=<cap>, then run the Deploy workflow."
echo "With no GitHub deploys set up: MODEL_PROVIDER=$1 MODEL_SPEND_CAP_USD=<cap> ./infra/deploy.sh"
