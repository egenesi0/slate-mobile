#!/usr/bin/env bash
# Taps through the app in the iOS Simulator (ios/UITests). Runs on macOS, with a Debug build of the app.
#
#   scripts/ios-taps.sh path/to/App.app results
set -euo pipefail

app="$1"
out="$2"
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$out"
out="$(cd "$out" && pwd)"

# XcodeGen's own release: Homebrew builds it from source on Intel Macs.
version=2.49.1
sha256=85a9fc411a8d0c1679093b9cd56f6cc4d6b360758eb8a0819cc730e10730f63b
dir="$(mktemp -d)"
curl -fsSL --retry 5 --retry-all-errors -o "$dir/xcodegen.zip" \
  "https://github.com/yonaskolb/XcodeGen/releases/download/$version/xcodegen.zip"
echo "$sha256  $dir/xcodegen.zip" | shasum -a 256 -c -
unzip -q "$dir/xcodegen.zip" -d "$dir"
(cd "$root/ios/UITests" && "$dir/xcodegen/bin/xcodegen")

udid=$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
found = [(k, d["udid"]) for k, ds in json.load(sys.stdin)["devices"].items() if "iOS-26" in k for d in ds if re.fullmatch(r"iPhone \d+ Pro", d["name"])]
print(max(found)[1])
')
# Built before the simulator starts: together they are too much for the runner.
xcodebuild build-for-testing -quiet -project "$root/ios/UITests/SlateTaps.xcodeproj" -scheme SlateTaps \
  -destination "id=$udid" -derivedDataPath "$dir/build"
xcrun simctl boot "$udid" || true
xcrun simctl bootstatus "$udid" -b >/dev/null
xcrun simctl install "$udid" "$app"

demo="$(cd "$root" && npx tsx scripts/ios-demo-data.ts)"
export TEST_RUNNER_SLATE_DATA="$demo"
# Again only if the simulator could not start the test runner. A test that fails has failed.
for try in 1 2 3; do
  status=0
  rm -rf "$dir/taps.xcresult"
  xcodebuild test-without-building -project "$root/ios/UITests/SlateTaps.xcodeproj" -scheme SlateTaps \
    -destination "id=$udid" -derivedDataPath "$dir/build" -resultBundlePath "$dir/taps.xcresult" 2>&1 | tee "$dir/log" || status=$?
  if [ "$status" = 0 ] || ! grep -q "failed to initialize for UI testing" "$dir/log"; then break; fi
  echo "The test runner did not start (try $try)."
done
xcrun xcresulttool export attachments --path "$dir/taps.xcresult" --output-path "$dir/all" || true
# The export has bare ids for names: keep the pictures and the screen's contents, under their own names.
python3 - "$dir/all" "$out" <<'PY' || true
import json, os, re, shutil, sys
src, out = sys.argv[1:]
for test in json.load(open(os.path.join(src, "manifest.json"))):
    for item in test["attachments"]:
        name = item["suggestedHumanReadableName"]
        if name.startswith(("Debug description", "Synthesized", "Screen Recording")):
            continue
        file = os.path.join(src, item["exportedFileName"])
        kind = os.path.splitext(file)[1] or ".bin"
        shutil.copy(file, os.path.join(out, re.sub(r"[^A-Za-z0-9]+", "-", os.path.splitext(name)[0])[:60] + kind))
PY
exit "$status"
