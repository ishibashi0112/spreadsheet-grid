#!/bin/sh
# 同じソースを 前の版用(react-wide-old)と 後の版用(react-wide-new)へ写して、それぞれ npm install + 本番ビルドする。
# 使い方: sh setup.sh [install]   (install を付けると npm install もする)
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
for v in old new; do
  D="$HERE-$v"
  mkdir -p "$D"
  rm -rf "$D/src"
  cp -r "$HERE/src" "$HERE/index.html" "$HERE/vite.config.ts" "$HERE/tsconfig.json" "$D/"
  sed "s#__PACKS__#/tmp/vc2/packs/$v#g" "$HERE/package.json.tpl" > "$D/package.json"
  if [ "$1" = install ]; then (cd "$D" && npm install --no-audit --no-fund); fi
  (cd "$D" && npm run build)
done