#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
dest="${1:-../Oddword-Windows}"
if [[ -e "$dest" ]]; then echo "Choose a new output directory."; exit 1; fi
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT
file=electron-v45.8.2-win32-x64.zip
if [[ -n "${ELECTRON_ZIP:-}" ]]; then
  cp "$ELECTRON_ZIP" "$temp/$file"
else
  curl -fsSL "https://github.com/electron/electron/releases/download/v45.8.2/$file" -o "$temp/$file"
fi
echo "995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3  $temp/$file" | shasum -a 256 -c -
root="$temp/Oddword"
unzip -q "$temp/$file" -d "$root" -x resources/default_app.asar
mv "$root/electron.exe" "$root/Oddword.exe"
app="$root/resources/app"
mkdir -p "$app/windows"
cp -R lib public server.cjs package.json README.md "$app/"
cp windows/main.cjs windows/icon.png "$app/windows/"
mv "$root" "$dest"
