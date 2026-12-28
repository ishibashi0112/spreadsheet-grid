# `/lazy` の最初の JS を小さくしたときの確かめ(2026-12-28)

書かなくても効く 9 つの機能を後から読む形にした `/lazy` を、公開する dist を本番の形で束ねたアプリで確かめる台本です。記録は `docs/audits/2026-12-28-lazy-smaller/README.md`。

```bash
vp run build:lib   # ルートで
node audit/dogfood/2026-12-28-lazy-smaller/build.mjs react /tmp/dog-react
node audit/dogfood/2026-12-28-lazy-smaller/check.mjs /tmp/dog-react
```

Solid 版は `react` を `solid` に替えます。`check.mjs` は、後から読むファイルの応答を止めたまま操作し(`first.json` に無い JS)、届く前・届いた瞬間・届いた後・読めなかったときの動きを見ます(Playwright の Chromium)。