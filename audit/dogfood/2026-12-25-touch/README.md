# タッチ操作 `touch` の点検で使ったアプリと台本(2026-12-25)

記録は `docs/audits/2026-12-25-touch/README.md` の「実アプリでの点検」。リポジトリの版を `pnpm pack` した tarball を入れて動かした。node_modules・ビルドの出力・画面の写しは入れていない。台本の中のパスは `/tmp/dog210/` と `/tmp/pack210/` のまま(回すときは置き場所を合わせる)。

- `TA1`: 倉庫の棚卸し(React の全部入りと `/lazy`、Mantine 9)。サーバーは 7111(ビルドしたもの)と 7110(開発)
- `TA2`: 見積の明細と受注(React 18.3・Tailwind v4・`/lite`)。7120 と 7121
- `TA3`: 勤務表と売上(Solid 2.0.6・`/lazy`)。7130 と 7131
- `checks/lib.mjs`: 共通の道具。本物の指(Chromium の CDP の `Input.dispatchTouchEvent`)で押す・長押しする・引く・払う
- `checks/*.mjs`: 1 本が 1 つの場面。`PASS` / `FAIL` を出すものと、値を並べて読むだけのもの(比べる相手 = マウスや `touch` なしの動き)がある
- `dogrun.sh <TA1|TA2|TA3> [台本...]`: まとめて回す
- `BRIEF.md`: 担当へ渡した説明
