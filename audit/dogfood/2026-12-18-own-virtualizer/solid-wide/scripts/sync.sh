#!/bin/sh
# 同じソースを前の版用と後の版用の複製へ写す
set -e
SRC=/tmp/df-vc/solid-wide
for v in old new; do
  DST=/tmp/df-vc/solid-wide-$v
  rm -rf "$DST/src"
  cp -r "$SRC/src" "$DST/src"
  cp "$SRC/index.html" "$SRC/vite.config.ts" "$SRC/tsconfig.json" "$SRC/vitest.config.ts" "$DST/"
  rm -rf "$DST/jsdom"; cp -r "$SRC/jsdom" "$DST/jsdom"
done