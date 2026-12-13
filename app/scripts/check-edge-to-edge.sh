#!/usr/bin/env bash
# Fails if the app's code, ours or a library's, calls a window API that Android 15
# deprecated for edge-to-edge. Google Play reports those on every release ("Your app uses
# deprecated APIs or parameters for edge-to-edge"). Checks the R8-shrunk APK, so only
# code that really ships counts.
#
# Usage: check-edge-to-edge.sh <apk> [mapping.txt]
set -euo pipefail
apk=$1
mapping=${2:-}
dexdump=$(ls -d "${ANDROID_HOME:?}"/build-tools/*/dexdump | sort -V | tail -1)
work=$(mktemp -d)
unzip -q -o "$apk" 'classes*.dex' -d "$work"

# Framework methods deprecated in Android 15 (API 35) for edge-to-edge and window display.
deprecated='Landroid/view/Window;\.(set|get)(StatusBarColor|NavigationBarColor|NavigationBarDividerColor):'

found=$(for dex in "$work"/classes*.dex; do
  "$dexdump" -d "$dex" | awk -v re="$deprecated" '
    /Class descriptor/ { cls = $4; gsub(/\x27/, "", cls) }
    /^      name          :/ { m = $3; gsub(/\x27/, "", m) }
    $0 ~ re { match($0, re); print cls " " m " -> " substr($0, RSTART, RLENGTH - 1) }'
done | sort -u)

if [ -z "$found" ]; then
  echo "No deprecated edge-to-edge window APIs in $apk."
  exit 0
fi
echo "Deprecated edge-to-edge window APIs called from:"
while read -r cls method arrow api; do
  name=$cls
  if [ -n "$mapping" ] && [ -f "$mapping" ]; then
    dotted=$(echo "${cls#L}" | tr '/' '.' | sed 's/;$//')
    original=$(awk -v o="$dotted" '/^[^ ].* -> .*:$/ { sub(/:$/, "", $3); if ($3 == o) { print $1; exit } }' "$mapping")
    [ -n "$original" ] && name="$original ($cls)"
  fi
  echo "::error::$name.$method $arrow $api"
done <<< "$found"
exit 1
