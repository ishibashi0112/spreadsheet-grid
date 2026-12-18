# 列の仮想化を自前にした後の実アプリでの点検(2026-12-18)

PR #124(`@tanstack/virtual-core` を外して core の `controllers/axisVirtualizer` で列を描く)のマージの前に、列の多い表を実際に作って、前の版(virtual-core の c9ed1f9)と後の版(この作業)で同じ操作を流して比べたアプリのソースです。記録は `docs/audits/2026-12-18-own-virtualizer/README.md` の「追加の確かめ」。

| アプリ | 中身 | 確かめたこと |
| --- | --- | --- |
| `react-wide/` | React 19 + Vite。約 200 列(左と右の固定列・列のグループ・幅の違う列)と 2 万行、サイドバーの開閉、タブで隠す表、`<dialog>` の中の小さな表(候補 3,000 件の選択エディタ)、列を範囲で隠す・グループ化 | `test/run.cjs` で同じ操作(横のスクロール・列の幅・固定・隠す・並べ替え・グループ・フィルターの候補の一覧・ダイアログ)を流し、手ごとに描いた列・見出しの欠け・行の欠け・アクティブセル・フォーカスを `test/compare.cjs` で比べる(deviceScaleFactor 1 / 1.5 / 2)。`fastscroll.cjs` はフレームごとのスクロールの直後の欠け、`editor.cjs` は選択エディタの一覧、`repro-*.cjs` は DF-1(隠した表を出し直すと中央の列が空)の再現 |
| `solid-wide/` | Solid 2.0 + Vite。約 200 列と 2 万行、列の多い / 少ないの切り替え、外す / 付け直す、タブ、枠の幅の切り替え | `tests/run.cjs` + `tests/compare.cjs`(同じ形)、`t-perf.cjs`(本番のビルドの横のスクロールの JS)、`t-follow.cjs` / `t-livedrag.cjs` / `t-midscroll.cjs` / `t-shrink.cjs`、`jsdom/grid.test.tsx`(`installJsdomLayoutStubs` の下で描く列が前後で同じか) |

前後の版は `pnpm pack` した tarball(`/tmp/vc2/packs/old`・`new`・`fix`)を入れて本番のビルドで動かした(`react-wide/setup.sh`、`solid-wide/scripts/sync.sh`)。node_modules・ビルドの出力・結果の JSON は残していない。