#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
node_modules/.bin/esbuild scripts/check-scroll-macos.js --bundle --platform=browser --outfile="$tmp/check.js"
swift scripts/check-scroll-macos.swift "$tmp/check.js"
node_modules/.bin/esbuild src/lib/stitch.ts --bundle --global-name=Engine --outfile="$tmp/lib.js"
swift scripts/check-scroll-page.swift "$PWD/docs/prueba-scroll.html" "$tmp/lib.js"
