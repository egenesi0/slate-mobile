#!/usr/bin/env bash
# Takes screenshots of the app in the iOS Simulator. Runs on macOS (CI:
# .github/workflows/ios-screens.yml), with a Debug build of the app.
#
#   scripts/ios-screenshots.sh path/to/App.app screenshots [set]
#
# The set is light, dark or small. Without one, it takes them all.
# Each shot is "name|steps": the steps are JavaScript that AppBridgeViewController
# runs in the app (tap, wait, find and go are defined there).
set -euo pipefail

app="$1"
out="$2"
set="${3:-all}"
bundle_id="com.egenesio.slate"
here="$(cd "$(dirname "$0")" && pwd)"
scratch="$(mktemp -d)"
missing=()
mkdir -p "$out"

log() { echo "$(date -u +%H:%M:%S) $*"; }
# Runs a command, killing it after $1 seconds: simctl can hang for good on a slow Mac.
limit() { perl -e 'alarm shift; exec @ARGV or die "$!\n"' "$@"; }
patiently() {
  local try
  for try in 1 2 3; do
    if limit 180 "$@"; then return 0; fi
    log "try $try failed: ${*:1:4}"
    sleep 10
  done
  return 1
}
# Right after booting, a simulator keeps the Mac busy for minutes.
settle() {
  local try load
  for try in $(seq 30); do
    load=$(uptime | sed -E 's/.*load averages?: *([0-9]+).*/\1/')
    if [ "$load" -lt "${MAX_LOAD:-12}" ]; then break; fi
    sleep 10
  done
  log "settled (load $load)"
}
is_blank() {
  [ -s "$1" ] || return 0
  sips -s format bmp "$1" --out "$scratch/shot.bmp" >/dev/null
  python3 "$here/is_blank.py" "$scratch/shot.bmp"
}
capture() {
  rm -f "$2"
  limit 60 xcrun simctl io "$1" screenshot "$2" >/dev/null || log "screenshot timed out or failed"
}

runtime=$(xcrun simctl list runtimes available -j | python3 -c '
import json, sys
rs = [r for r in json.load(sys.stdin)["runtimes"] if r["platform"] == "iOS"]
print(max(rs, key=lambda r: tuple(int(x) for x in r["version"].split(".")))["identifier"])
')
echo "Runtime: $runtime"

# $1: device type name pattern (python regex). Prints a UDID, or nothing if no such type.
simulator() {
  xcrun simctl list -j | python3 -c '
import json, re, sys, subprocess
data = json.load(sys.stdin)
pattern, runtime = sys.argv[1], sys.argv[2]
for d in data["devices"].get(runtime, []):
    if d.get("isAvailable", True) and re.fullmatch(pattern, d["name"]):
        print(d["udid"]); sys.exit()
supported = {t["identifier"] for r in data["runtimes"] if r["identifier"] == runtime for t in r.get("supportedDeviceTypes", [])}
for t in sorted(data["devicetypes"], key=lambda t: t["name"], reverse=True):
    if re.fullmatch(pattern, t["name"]) and (not supported or t["identifier"] in supported):
        print(subprocess.check_output(["xcrun", "simctl", "create", t["name"], t["identifier"], runtime], text=True).strip()); sys.exit()
' "$1" "$runtime"
}

# $1 udid, $2 label, $3 light or dark, $4... shots
shoot() {
  local udid="$1" label="$2" appearance="$3"; shift 3
  log "== $label: $(xcrun simctl list devices | grep "$udid")"
  limit 60 xcrun simctl boot "$udid" 2>/dev/null || true
  limit 600 xcrun simctl bootstatus "$udid" -b >/dev/null
  settle
  patiently xcrun simctl status_bar "$udid" override --time "9:41" --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4
  patiently xcrun simctl ui "$udid" appearance "$appearance"
  patiently xcrun simctl install "$udid" "$app"
  export SIMCTL_CHILD_SLATE_DATA="$demo"
  patiently xcrun simctl launch "$udid" "$bundle_id" >/dev/null
  sleep 15
  settle
  for shot in "$@"; do
    local name="${shot%%|*}" file="$out/$label-${shot%%|*}.png" tries=0
    export SIMCTL_CHILD_SLATE_JS="${shot#*|}"
    if ! patiently xcrun simctl launch --terminate-running-process "$udid" "$bundle_id" >/dev/null; then
      missing+=("$file"); continue
    fi
    sleep "${SHOT_WAIT:-10}"
    capture "$udid" "$file"
    while is_blank "$file" && [ "$tries" -lt 8 ]; do
      tries=$((tries + 1)); sleep 6
      capture "$udid" "$file"
    done
    if is_blank "$file"; then
      missing+=("$file")
    elif [ "$tries" -gt 0 ]; then
      sleep 8
      capture "$udid" "$file"
    fi
    log "$file (extra waits: $tries)"
  done
  limit 60 xcrun simctl shutdown "$udid" || true
}

demo="$(npx tsx "$here/ios-demo-data.ts")"
shots=(
  "01-day|"
  "02-dayscrolled|(await find('.cal__page')).scrollTop = 260;"
  "03-week|await tap('.cal .seg button', 1);"
  "04-month|await tap('.cal .seg button', 2);"
  "05-agenda|await tap('.cal .seg button', 3);"
  "06-agendascrolled|await tap('.cal .seg button', 3); (await find('.cal__page')).scrollTop = 330;"
  "07-shifts|await go('shifts');"
  "08-summary|await go('summary');"
  "09-summaryscrolled|await go('summary'); (await find('.page')).scrollTop = 220;"
  "10-settings|await go('settings');"
  "11-settingsscrolled|await go('settings'); (await find('.page')).scrollTop = 180;"
  "12-appearance|await go('settings'); await tap('.page .irow', 0);"
  "13-notifications|await go('settings'); await tap('.page .irow', 4);"
  "14-add|await tap('.head .round', 0);"
  "15-block|await tap('.ti--block', 0);"
  "16-shiftsheet|await go('shifts'); await tap('.srow', 0);"
  "17-language|await go('settings'); await tap('.page .irow', 3);"
  "18-dialog|await go('settings'); await tap('.page .irow', 8); await tap('.warn', 0);"
)
small_shots=("${shots[0]}" "${shots[2]}" "${shots[3]}" "${shots[7]}" "${shots[9]}" "${shots[13]}")

wants() { [ "$set" = all ] || [ "$set" = "$1" ]; }
if wants light; then shoot "$(simulator 'iPhone \d+ Pro')" light light "${shots[@]}"; fi
if wants dark; then shoot "$(simulator 'iPhone \d+ Pro')" dark dark "${shots[@]}"; fi
if wants small; then
  small=$(simulator 'iPhone SE.*' || true)
  [ -n "$small" ] || small=$(simulator 'iPhone \d+e')
  shoot "$small" small dark "${small_shots[@]}"
fi

if [ "${#missing[@]}" -gt 0 ]; then
  echo "::error::Blank or not launched: ${missing[*]}"
  exit 1
fi
