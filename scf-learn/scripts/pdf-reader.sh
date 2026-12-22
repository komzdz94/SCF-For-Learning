#!/bin/sh
set -eu
# Serve PDF.js from our own origin. Only the text reader and worker are used.
workdir=$(mktemp -d)
npm install --prefix "$workdir" --no-audit --no-fund --ignore-scripts --omit=optional --no-save pdfjs-dist@5.4.624
package="$workdir/node_modules/pdfjs-dist"
mkdir -p static/pdfjs
cp "$package/legacy/build/pdf.mjs" "$package/legacy/build/pdf.worker.mjs" "$package/LICENSE" static/pdfjs/
