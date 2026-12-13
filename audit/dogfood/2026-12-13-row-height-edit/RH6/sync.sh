#!/bin/sh
# app-src を両方の版のディレクトリへ写す
cd /tmp/dogfood-rh/RH6
for d in v119 v120; do
  mkdir -p $d/src
  cp app-src/src/*.ts app-src/src/*.tsx app-src/src/*.css $d/src/
  cp app-src/index.html app-src/vite.config.ts app-src/tsconfig.json $d/
done
