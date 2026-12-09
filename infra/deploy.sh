#!/usr/bin/env bash
# Deploy Setout to Google Cloud Run in Mumbai (asia-south1), with checks, pictures and
# projects kept in a Cloud Storage bucket mounted as the data directory.
#
#   PROJECT_ID=my-project MODEL_PROVIDER=anthropic MODEL_SPEND_CAP_USD=<cap> ANTHROPIC_API_KEY=... ./infra/deploy.sh
#   PROJECT_ID=my-project MODEL_PROVIDER=gemini MODEL_SPEND_CAP_USD=<cap> GEMINI_API_KEY=... ./infra/deploy.sh
#   PROJECT_ID=my-project MODEL_PROVIDER=none ./infra/deploy.sh
#
# MODEL_PROVIDER has no default: anthropic, gemini or none. Unless it is none, MODEL_SPEND_CAP_USD
# is required too, and the key of the chosen provider.
#
# Needs: the gcloud CLI signed in to an account that can create the resources below, and
# billing enabled on the project. Safe to run again: every step is create-or-update.
# This script has not been run against a live project; read it before you use it.
set -euo pipefail

: "${PROJECT_ID:?Set PROJECT_ID to your Google Cloud project}"
: "${MODEL_PROVIDER:?Set MODEL_PROVIDER to anthropic, gemini or none}"
case "$MODEL_PROVIDER" in
  anthropic|gemini|none) ;;
  *) echo "MODEL_PROVIDER must be anthropic, gemini or none, got \"${MODEL_PROVIDER}\"" >&2; exit 1 ;;
esac
if [ "$MODEL_PROVIDER" != none ]; then
  : "${MODEL_SPEND_CAP_USD:?Set MODEL_SPEND_CAP_USD to the most, in US dollars, the model may cost}"
fi
case "$MODEL_PROVIDER" in
  anthropic) : "${ANTHROPIC_API_KEY:?Set ANTHROPIC_API_KEY to an Anthropic API key}" ;;
  gemini) : "${GEMINI_API_KEY:?Set GEMINI_API_KEY to a Gemini API key}" ;;
esac
REGION="${REGION:-asia-south1}"
SERVICE="${SERVICE:-pramaan}"
BUCKET="${BUCKET:-${PROJECT_ID}-pramaan-data}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

gcloud config set project "$PROJECT_ID" >/dev/null
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com storage.googleapis.com

# The key lives in Secret Manager, never in the image or the service's plain settings. Only the
# chosen provider's key is stored and passed on.
put_secret() {
  local name="$1" value="$2"
  if ! gcloud secrets describe "$name" >/dev/null 2>&1; then
    printf '%s' "$value" | gcloud secrets create "$name" --data-file=- --replication-policy=automatic
  else
    printf '%s' "$value" | gcloud secrets versions add "$name" --data-file=- >/dev/null
  fi
}
SECRET_NAME=""
SECRETS_FLAG=()
ENV_VARS="DATA_DIR=/data,REGION=${REGION},RETENTION_DAYS=${RETENTION_DAYS},MODEL_PROVIDER=${MODEL_PROVIDER}"
if [ "$MODEL_PROVIDER" = gemini ]; then
  SECRET_NAME="pramaan-gemini-key"
  put_secret "$SECRET_NAME" "$GEMINI_API_KEY"
  SECRETS_FLAG=(--set-secrets "GEMINI_API_KEY=${SECRET_NAME}:latest")
elif [ "$MODEL_PROVIDER" = anthropic ]; then
  SECRET_NAME="setout-anthropic-key"
  put_secret "$SECRET_NAME" "$ANTHROPIC_API_KEY"
  SECRETS_FLAG=(--set-secrets "ANTHROPIC_API_KEY=${SECRET_NAME}:latest")
fi
if [ "$MODEL_PROVIDER" = none ]; then
  SECRETS_FLAG=(--clear-secrets)
else
  ENV_VARS="${ENV_VARS},MODEL_SPEND_CAP_USD=${MODEL_SPEND_CAP_USD}"
fi

# A service account that can read the key and use the bucket, and nothing else.
SA="pramaan-run@${PROJECT_ID}.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || gcloud iam service-accounts create pramaan-run --display-name="Setout Cloud Run"
if [ -n "$SECRET_NAME" ]; then
  gcloud secrets add-iam-policy-binding "$SECRET_NAME" --member="serviceAccount:${SA}" --role=roles/secretmanager.secretAccessor >/dev/null
fi

# The data bucket, in the same region, private.
gcloud storage buckets describe "gs://${BUCKET}" >/dev/null 2>&1 || gcloud storage buckets create "gs://${BUCKET}" --location="$REGION" --uniform-bucket-level-access --public-access-prevention
gcloud storage buckets add-iam-policy-binding "gs://${BUCKET}" --member="serviceAccount:${SA}" --role=roles/storage.objectUser >/dev/null

# One instance at most: the hourly limits and the file store both assume a single writer.
gcloud run deploy "$SERVICE" \
  --source . \
  --region "$REGION" \
  --service-account "$SA" \
  --allow-unauthenticated \
  --memory 1Gi --cpu 1 --max-instances 1 --concurrency 20 --timeout 180 \
  --execution-environment gen2 \
  --add-volume "name=data,type=cloud-storage,bucket=${BUCKET},mount-options=uid=1000;gid=1000" \
  --add-volume-mount "volume=data,mount-path=/data" \
  ${SECRETS_FLAG[@]+"${SECRETS_FLAG[@]}"} \
  --set-env-vars "$ENV_VARS"

URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --format='value(status.url)')"
gcloud run services update "$SERVICE" --region "$REGION" --update-env-vars "PUBLIC_URL=${URL}" >/dev/null

echo "Deployed: ${URL}"
echo "Health:   $(curl -fsS "${URL}/api/health")"
echo "Print the QR sheets from ${URL}/sheets/<project> so the codes carry this address."
