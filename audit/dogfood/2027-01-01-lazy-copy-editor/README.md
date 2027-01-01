# `/lazy` のコピーとエディタの画面を後から読む形の確かめ(2027-01-01)

受注の登録の画面(数・選ぶ欄・日付・チェック・表の外の入力欄)を、公開する dist を本番の形で束ねて操作する台本です。後から読むファイルの応答を止めたまま操作し、届いた後の値を見ます。記録は `docs/audits/2027-01-01-lazy-copy-editor/README.md`。

```bash
pnpm run build:lib   # ルートで
node audit/dogfood/2026-12-28-lazy-smaller/build.mjs react /tmp/dog-react audit/dogfood/2027-01-01-lazy-copy-editor
node audit/dogfood/2027-01-01-lazy-copy-editor/check.mjs /tmp/dog-react
```

Solid 版は `react` を `solid` に替えます。