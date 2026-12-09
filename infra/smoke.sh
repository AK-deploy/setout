#!/usr/bin/env bash
# Check a running Setout.
#
#   infra/smoke.sh <address> [--read-only] [--commit <sha>] [--provider anthropic|gemini|none]
#
# Reads the health report, the app page and the sample plant job. Unless --read-only is given
# it also makes one unit check from the sample picture in examples/plant-building, reads it
# back and erases it, which proves the data folder can be written. That check aims at the pad,
# so no model is asked and nothing is spent.
#
#   --commit    the health report must name this commit. Another commit is asked again, up to
#               six times, five seconds apart: just after traffic has moved, an address can
#               answer from the revision before for a moment.
#   --provider  the health report must name this provider, and for a model its mode must be live
#
# The reads are tried again after a network error or a 5xx; the write is tried once. Whatever
# the write stored is erased when the script ends, also when it ends early. If the server
# refuses the write because a limit is used up (429), the script says so and passes without
# that part: a limit is not a fault of the build.
set -euo pipefail
cd "$(dirname "$0")/.."

URL="${1:?Give the address, for example https://setout-abc.a.run.app}"
URL="${URL%/}"
shift
READ_ONLY=false
COMMIT=""
PROVIDER=""
while [ $# -gt 0 ]; do
  case "$1" in
    --read-only) READ_ONLY=true ;;
    --commit) COMMIT="${2:?--commit needs a value}"; shift ;;
    --provider) PROVIDER="${2:?--provider needs a value}"; shift ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done
case "$PROVIDER" in
  ""|anthropic|gemini|none) ;;
  *) echo "--provider must be anthropic, gemini or none, got \"${PROVIDER}\"" >&2; exit 2 ;;
esac

fail() { echo "FAILED: $*" >&2; exit 1; }
# The first request after a quiet spell starts an instance, so every call may wait a minute.
# A read is tried again (three more times, five seconds apart) after an error.
get() { curl -fsS --max-time 60 --retry 3 --retry-delay 5 --retry-all-errors "$@"; }
field() { node -e 'let v=JSON.parse(process.argv[1]);for(const k of process.argv[2].split("."))v=v?.[k];process.stdout.write(v===undefined||v===null?"":String(v))' "$1" "$2"; }
note() { if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then printf '%s\n' "$*" >>"$GITHUB_STEP_SUMMARY"; fi; }

# What the write needs from this repository is looked at before the first request, so a
# reworded line or a renamed picture stops the test before anything is asked of the server.
PHOTO=examples/plant-building/table-CH-01-on-P-1.jpg
aim=""
if [ "$READ_ONLY" != true ]; then
  [ -f "$PHOTO" ] || fail "the sample picture $PHOTO is not in this folder"
  aim="$(sed -n 's/^Aim point: \([0-9.]*\), \([0-9.]*\).*/[\1,\2]/p' examples/plant-building/README.md | head -1)"
  [ -n "$aim" ] || fail "examples/plant-building/README.md gives no aim point"
fi

# The session of the write, erased when the script ends, however it ends.
session=""
answer=""
cleanup() {
  [ -z "$answer" ] || rm -f "$answer"
  [ -n "$session" ] || return 0
  curl -fsS --max-time 60 -X DELETE -H "x-session: $session" "$URL/api/session" >/dev/null 2>&1 \
    || echo "The test's own check could not be erased. It is under the session $session and is deleted with the retention." >&2
}
trap cleanup EXIT

health="$(get "$URL/api/health")" || fail "no answer from $URL/api/health"
# A change of traffic is not instantaneous: for a moment after it, a request can still be
# answered by the revision before. So a report that names another commit is asked again, up
# to six times, five seconds apart, before the test fails on it.
if [ -n "$COMMIT" ]; then
  asked=0
  while [ "$(field "$health" commit)" != "$COMMIT" ] && [ "$asked" -lt 6 ]; do
    asked=$((asked + 1))
    sleep 5
    health="$(get "$URL/api/health")" || fail "no answer from $URL/api/health"
  done
fi
[ "$(field "$health" ok)" = true ] || fail "health does not say ok: $health"
if [ -n "$COMMIT" ] && [ "$(field "$health" commit)" != "$COMMIT" ]; then
  fail "running commit is $(field "$health" commit), expected $COMMIT"
fi
if [ -n "$PROVIDER" ]; then
  [ "$(field "$health" provider)" = "$PROVIDER" ] || fail "the model provider is \"$(field "$health" provider)\", expected \"$PROVIDER\""
  if [ "$PROVIDER" != none ] && [ "$(field "$health" mode)" != live ]; then
    fail "the provider is $PROVIDER but the mode is \"$(field "$health" mode)\", not live"
  fi
fi
echo "health: commit $(field "$health" commit), model $(field "$health" provider), store $(field "$health" store)"

get "$URL/" | grep -q '<title>[^<]*Setout' || fail "the app page has no Setout title"
echo "page: served"

job="$(get "$URL/api/projects/plant-sample")" || fail "the sample plant job did not load"
[ "$(field "$job" id)" = plant-sample ] || fail "the sample plant job has the wrong id"
echo "sample job: loaded"

if [ "$READ_ONLY" = true ]; then
  echo "Passed (read only)."
  exit 0
fi

session="smoke-$(date -u +%Y%m%d%H%M%S)-$RANDOM"
answer="$(mktemp)"
status="$(curl -sS --max-time 90 -o "$answer" -w '%{http_code}' -X POST "$URL/api/unit-checks" -H "x-session: $session" \
  --form-string "meta={\"projectId\":\"plant-sample\",\"anchorId\":\"F3\",\"aim\":$aim,\"aimAt\":\"pad\",\"wait\":true}" \
  -F "photo=@${PHOTO};type=image/jpeg")" || fail "the unit check got no answer"
made="$(cat "$answer")"
if [ "$status" = 429 ]; then
  said="$(field "$made" message 2>/dev/null || true)"
  echo "write: NOT TESTED. The server refused the check because a limit is used up (429): ${said:-$made}"
  note "The write test was not made: the server refused it because a limit is used up (\`${said:-429}\`)."
  session=""
  echo "Passed, without the write test."
  exit 0
fi
[ "$status" = 201 ] || fail "the unit check was refused ($status): $made"
id="$(field "$made" id)"
[ -n "$id" ] || fail "the unit check came back with no id: $made"
[ "$(field "$made" place.status)" = placed ] || fail "the sample picture was not placed: $(field "$made" place.status)"
read_back="$(get -H "x-session: $session" "$URL/api/unit-checks/$id")" || fail "the stored check could not be read back"
[ "$(field "$read_back" id)" = "$id" ] || fail "the stored check came back with another id"
erased="$(curl -fsS --max-time 60 -X DELETE -H "x-session: $session" "$URL/api/session")" || fail "the check could not be erased"
[ "$(field "$erased" erased)" -ge 1 ] || fail "nothing was erased: $erased"
session=""
echo "write: one check saved, read back and erased"
echo "Passed."
