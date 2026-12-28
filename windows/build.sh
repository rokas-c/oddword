#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
dest="${1:-../Oddword-Windows}"
if [[ -e "$dest" ]]; then echo "Choose a new output directory."; exit 1; fi
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
version="$(node -p "require('./windows/runtime.json').version")"
hash="$(node -p "require('./windows/runtime.json').sha256")"
file="electron-v$version-win32-x64.zip"
if [[ -n "${ELECTRON_ZIP:-}" ]]; then
  cp "$ELECTRON_ZIP" "$temp/$file"
else
  curl -fsSL "https://github.com/electron/electron/releases/download/v$version/$file" -o "$temp/$file"
fi
echo "$hash  $temp/$file" | shasum -a 256 -c -
root="$temp/Oddword"
unzip -q "$temp/$file" -d "$root" -x resources/default_app.asar
mv "$root/electron.exe" "$root/Oddword.exe"
app="$root/resources/app"
mkdir -p "$app/windows"
cp -R lib public server.cjs package.json README.md LICENSE "$app/"
cp windows/main.cjs windows/icon.png "$app/windows/"
mv "$root" "$dest"
