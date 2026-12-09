#!/usr/bin/env bash
# Check a running Setout.
#
#   infra/smoke.sh <address> [--read-only] [--commit <sha>]
#
# Reads the health report, the app page and the sample plant job. Unless --read-only is given
# it also makes one unit check from the sample picture in examples/plant-building, reads it
# back and erases it, which proves the data folder can be written. That check aims at the pad,
# so no model is asked and nothing is spent.
set -euo pipefail
cd "$(dirname "$0")/.."

URL="${1:?Give the address, for example https://setout-abc.a.run.app}"
URL="${URL%/}"
shift
READ_ONLY=false
COMMIT=""
while [ $# -gt 0 ]; do
  case "$1" in
    --read-only) READ_ONLY=true ;;
    --commit) COMMIT="${2:?--commit needs a value}"; shift ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

fail() { echo "FAILED: $*" >&2; exit 1; }
# The first request after a quiet spell starts an instance, so every call may wait a minute.
get() { curl -fsS --max-time 60 "$@"; }
field() { node -e 'let v=JSON.parse(process.argv[1]);for(const k of process.argv[2].split("."))v=v?.[k];process.stdout.write(v===undefined||v===null?"":String(v))' "$1" "$2"; }

health="$(get "$URL/api/health")" || fail "no answer from $URL/api/health"
[ "$(field "$health" ok)" = true ] || fail "health does not say ok: $health"
if [ -n "$COMMIT" ] && [ "$(field "$health" commit)" != "$COMMIT" ]; then
  fail "running commit is $(field "$health" commit), expected $COMMIT"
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
aim="$(sed -n 's/^Aim point: \([0-9.]*\), \([0-9.]*\).*/[\1,\2]/p' examples/plant-building/README.md | head -1)"
[ -n "$aim" ] || fail "examples/plant-building/README.md gives no aim point"
made="$(curl -fsS --max-time 90 -X POST "$URL/api/unit-checks" -H "x-session: $session" \
  --form-string "meta={\"projectId\":\"plant-sample\",\"anchorId\":\"F3\",\"aim\":$aim,\"aimAt\":\"pad\",\"wait\":true}" \
  -F "photo=@examples/plant-building/table-CH-01-on-P-1.jpg;type=image/jpeg")" || fail "the unit check was refused"
id="$(field "$made" id)"
[ -n "$id" ] || fail "the unit check came back with no id: $made"
[ "$(field "$made" place.status)" = placed ] || fail "the sample picture was not placed: $(field "$made" place.status)"
read_back="$(get -H "x-session: $session" "$URL/api/unit-checks/$id")" || fail "the stored check could not be read back"
[ "$(field "$read_back" id)" = "$id" ] || fail "the stored check came back with another id"
erased="$(curl -fsS --max-time 60 -X DELETE -H "x-session: $session" "$URL/api/session")" || fail "the check could not be erased"
[ "$(field "$erased" erased)" -ge 1 ] || fail "nothing was erased: $erased"
echo "write: one check saved, read back and erased"
echo "Passed."
