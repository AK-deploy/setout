# The names every deploy script uses. Sourced, never run.
: "${PROJECT_ID:?Set PROJECT_ID to your Google Cloud project}"
REGION="${REGION:-asia-south1}"
SERVICE="${SERVICE:-setout}"
BUCKET="${BUCKET:-${PROJECT_ID}-setout-data}"
AR_REPO="${AR_REPO:-setout}"
STAGING="${STAGING:-${PROJECT_ID}-setout-build}"
RUN_SA="setout-run@${PROJECT_ID}.iam.gserviceaccount.com"
BUILD_SA="setout-build@${PROJECT_ID}.iam.gserviceaccount.com"
DEPLOY_SA="setout-deploy@${PROJECT_ID}.iam.gserviceaccount.com"
ANTHROPIC_SECRET="setout-anthropic-key"
GEMINI_SECRET="setout-gemini-key"
# Every gcloud call below names the project this way, so your own gcloud settings are not changed.
export CLOUDSDK_CORE_PROJECT="$PROJECT_ID" CLOUDSDK_CORE_DISABLE_PROMPTS=1
