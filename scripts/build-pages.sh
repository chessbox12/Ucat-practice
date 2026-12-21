#!/usr/bin/env bash
# Builds the public GitHub Pages site into dist/ from an allowlist, so tests/,
# fixtures, ucat-ops/ (handovers) and scripts never reach the public build.
# Local only: this does not deploy. Preview: SITE_DIR=dist PORT=3111 node server.js
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist
cp index.html practice.html favicon.svg dist/
cp -R css js img data dist/
touch dist/.nojekyll
# Guard: nothing private may be in the build.
if find dist \( -path '*tests*' -o -path '*fixtures*' -o -path '*ucat-ops*' -o -name '*.md' -a ! -path 'dist/data/README.md' \) | grep -q .; then
  echo "build-pages: private file in dist/" >&2; exit 1
fi
if grep -rl '"/\(css\|js\|img\)/' dist/*.html >/dev/null; then echo "build-pages: absolute asset path found" >&2; exit 1; fi
echo "dist/ ready ($(find dist -type f | wc -l) files)"
