#!/bin/sh
cd "$(dirname "$0")" || exit 1

# Finder may start Terminal without Homebrew's Node.js on PATH.
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)'; then
  echo "Oddword needs Node.js 20 or newer."
  echo "Install the LTS version from https://nodejs.org/ and reopen this file."
  printf 'Press Return to close. '
  read -r reply
  exit 1
fi

node server.cjs --open || {
  printf 'Press Return to close. '
  read -r reply
  exit 1
}
