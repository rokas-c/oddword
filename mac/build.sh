#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
dest="${1:-../Oddword App.app}"
if [[ -e "$dest" ]]; then echo "Choose a new output path. $dest already exists."; exit 1; fi
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
base="$temp/Oddword.app/Contents"
game="$base/Resources/game"
mkdir -p "$game" "$base/MacOS" "$base/Helpers" "$temp/Oddword.iconset"
cp -R lib public package.json server.cjs README.md LICENSE "$game/"
cp mac/Info.plist "$base/"
cp mac/Node-LICENSE.txt "$base/Resources/"
swiftc -parse-as-library -target arm64-apple-macosx13.0 -O mac/Oddword.swift -o "$base/MacOS/Oddword"
runtime="$(command -v node)"
if [[ "$(lipo -archs "$runtime")" == "arm64" ]]; then
  cp "$runtime" "$base/Helpers/node"
else
  lipo "$runtime" -thin arm64 -output "$base/Helpers/node"
fi
chmod +x "$base/Helpers/node"
for n in 16 32 128 256 512; do
  for scale in 1 2; do
    suffix=''; if [[ "$scale" == 2 ]]; then suffix='@2x'; fi
    size=$((scale*n))
    sips -s format png -z "$size" "$size" public/icon.svg --out "$temp/Oddword.iconset/icon_${n}x${n}${suffix}.png" >/dev/null
  done
done
iconutil -c icns "$temp/Oddword.iconset" -o "$base/Resources/Oddword.icns"
codesign --verify "$base/Helpers/node"
codesign --force --sign - "$temp/Oddword.app"
codesign --verify --deep --strict "$temp/Oddword.app"
mv "$temp/Oddword.app" "$dest"
echo "$dest"
