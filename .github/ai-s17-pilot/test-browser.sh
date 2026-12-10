#!/usr/bin/env bash
set -euo pipefail
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
npm install --prefix "$dir" --no-save --package-lock=false --ignore-scripts playwright-core@1.51.1
NODE_PATH="$dir/node_modules" node "$(dirname "$0")/test-browser.cjs" "$1"
