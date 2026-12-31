# 今のソースから 3 つのパッケージを pack して、アプリを入れ直してビルドする(先に pnpm exec vp run build:lib)。
# 使い方: bash audit/dogfood/2026-12-31-accessibility/repack.sh <アプリを写した場所>
set -e
REPO=$(cd "$(dirname "$0")/../../.." && pwd)
APPS=${1:?アプリを写した場所を渡します}
mkdir -p /tmp/pack2120
for p in core react solid; do (cd "$REPO/packages/$p" && pnpm pack --pack-destination /tmp/pack2120 > /dev/null); done
for a in AA1 AA2 AA3; do (cd "$APPS/$a" && rm -rf node_modules/@ishibashi0112 package-lock.json && npm install --no-audit --no-fund && npm run build); done