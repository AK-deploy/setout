#!/usr/bin/env bash
# Deploy Pramaan to Google Cloud Run in Mumbai (asia-south1), with checks, pictures and
# projects kept in a Cloud Storage bucket mounted as the data directory.
#
#   PROJECT_ID=my-project GEMINI_API_KEY=... ./infra/deploy.sh
#
# Needs: the gcloud CLI signed in to an account that can create the resources below, and
# billing enabled on the project. Safe to run again: every step is create-or-update.
# This script has not been run against a live project; read it before you use it.
set -euo pipefail

: "${PROJECT_ID:?Set PROJECT_ID to your Google Cloud project}"
: "${GEMINI_API_KEY:?Set GEMINI_API_KEY to a Gemini API key}"
REGION="${REGION:-asia-south1}"
SERVICE="${SERVICE:-pramaan}"
BUCKET="${BUCKET:-${PROJECT_ID}-pramaan-data}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

gcloud config set project "$PROJECT_ID" >/dev/null
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com storage.googleapis.com

# The key lives in Secret Manager, never in the image or the service's plain settings.
if ! gcloud secrets describe pramaan-gemini-key >/dev/null 2>&1; then
  printf '%s' "$GEMINI_API_KEY" | gcloud secrets create pramaan-gemini-key --data-file=- --replication-policy=automatic
else
  printf '%s' "$GEMINI_API_KEY" | gcloud secrets versions add pramaan-gemini-key --data-file=- >/dev/null
fi

# A service account that can read the key and use the bucket, and nothing else.
SA="pramaan-run@${PROJECT_ID}.iam.gserviceaccount.com"
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || gcloud iam service-accounts create pramaan-run --display-name="Pramaan Cloud Run"
gcloud secrets add-iam-policy-binding pramaan-gemini-key --member="serviceAccount:${SA}" --role=roles/secretmanager.secretAccessor >/dev/null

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
  --add-volume "name=data,type=cloud-storage,bucket=${BUCKET}" \
  --add-volume-mount "volume=data,mount-path=/data" \
  --set-secrets "GEMINI_API_KEY=pramaan-gemini-key:latest" \
  --set-env-vars "DATA_DIR=/data,REGION=${REGION},RETENTION_DAYS=${RETENTION_DAYS}"

URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --format='value(status.url)')"
gcloud run services update "$SERVICE" --region "$REGION" --update-env-vars "PUBLIC_URL=${URL}" >/dev/null

echo "Deployed: ${URL}"
echo "Health:   $(curl -fsS "${URL}/api/health")"
echo "Print the QR sheets from ${URL}/sheets/<project> so the codes carry this address."
