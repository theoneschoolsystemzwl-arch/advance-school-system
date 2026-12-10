#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
target="$(realpath "$1")"
deps="$(mktemp -d)"
trap 'rm -rf "$deps"' EXIT
npm install --prefix "$deps" --no-save --package-lock=false --ignore-scripts cld3-asm@4.0.0 esbuild@0.25.12
cp "$here/advance-ai-language-entry.mjs" "$deps/entry.mjs"
"$deps/node_modules/.bin/esbuild" "$deps/entry.mjs" --bundle --platform=browser --format=esm --minify --legal-comments=inline --outfile="$target/advance-ai-language.mjs"
cp "$deps/node_modules/cld3-asm/LICENSE" "$target/advance-ai-language-license.txt"
