#!/usr/bin/env bash
set -euo pipefail
target="$(realpath "$1")"
deps="$(mktemp -d)"
trap 'rm -rf "$deps"' EXIT
npm install --prefix "$deps" --no-save --package-lock=false --ignore-scripts tesseract.js@5.1.1 pdfjs-dist@4.10.38
ocr="$target/ocr"; mkdir -p "$ocr/core" "$ocr/lang"
cp "$deps/node_modules/tesseract.js/dist/"{tesseract.min.js,worker.min.js} "$ocr/"
find "$deps/node_modules/tesseract.js-core" -maxdepth 1 -type f \( -name '*.wasm' -o -name '*.wasm.js' \) -exec cp {} "$ocr/core/" \;
for file in tesseract-core.wasm.js tesseract-core-simd.wasm.js tesseract-core-lstm.wasm.js tesseract-core-simd-lstm.wasm.js; do test -s "$ocr/core/$file"; done
cp "$deps/node_modules/pdfjs-dist/legacy/build/"{pdf.min.mjs,pdf.worker.min.mjs} "$ocr/"
cp -R "$deps/node_modules/pdfjs-dist/"{standard_fonts,cmaps} "$ocr/"
for lang in eng urd ara; do
  dataset=fast; if [[ "$lang" == urd ]]; then dataset=best; fi
  curl -fsSL --retry 3 --max-time 90 "https://raw.githubusercontent.com/tesseract-ocr/tessdata_$dataset/4.1.0/$lang.traineddata" -o "$deps/$lang.traineddata"
  test "$(wc -c < "$deps/$lang.traineddata")" -gt 100000
  gzip -n -c "$deps/$lang.traineddata" > "$ocr/lang/$lang.traineddata.gz"
done
cp "$deps/node_modules/tesseract.js/LICENSE.md" "$ocr/tesseract-license.txt" 2>/dev/null || cp "$deps/node_modules/tesseract.js/LICENSE" "$ocr/tesseract-license.txt"
cp "$deps/node_modules/tesseract.js-core/LICENSE" "$ocr/tesseract-core-license.txt"
cp "$deps/node_modules/pdfjs-dist/LICENSE" "$ocr/pdfjs-license.txt"
curl -fsSL --retry 3 --max-time 90 "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/LICENSE" -o "$ocr/lang/LICENSE"
