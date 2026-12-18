# 列の仮想化を自前にする(2026-12-18)

`@tanstack/virtual-core` を依存から外し、列の横の仮想化とフィルターの候補の一覧を core の自前の部品 `controllers/axisVirtualizer` で描く作業の記録です。2.0.2 の次の版(`/lazy` の入口と一緒に出す版)に入れます。

## 決めたこと

- 2026-12-17 22:55Z、カード「替える(/lazy の PR の後)」でユーザーが選んだ。`/lazy` の PR #123 には混ぜず、そのマージの後の別の PR にする。
- その前の問い(22:45Z「離れる短所と、TanStack がもっと良くなる見込み」・22:52Z「外部の依存は 0 になるか」)への答え: 使っていたのは決まった幅の列を描く範囲を出す所だけ(`getVirtualItems` / `getTotalSize` / `measure`。スクロールを書く・大きさを測る所は使っていない)。TanStack は活発(12 月に 3.20 → 3.22.1)だが、改善は逆向きの無限スクロールや 100 万項目のメモリで、このグリッドの使い方には効かない。React 版・Solid 版の部品の付け替えは 1 ファイルずつなので戻すのも易しい。外すとランタイムの依存はこのグリッドの core だけ(React / Solid は peer)。
- 写したのは virtual-core 3.20.0 の動き。ルートの devDependencies に 3.20.0 で固定して、並べて比べるテストだけで使う(上げない。上げるときはテストで差を見て、写すかを決める)。

## 作り

- core `controllers/axisVirtualizer.ts`(新規)。virtual-core の `Virtualizer` のうち、このグリッドが使う所だけを同じ計算で写した。
  - 項目の位置の表は数・`scrollMargin`・`estimateSize` が変わったか `measure()` で作り直す。描く範囲は二分探索 + `overscan`(既定 1)、末尾で切る。
  - 見える大きさは付けたときと ResizeObserver の通知のたびに `clientWidth` / `clientHeight` を読む(幅 0 は付け替える側が描かない = BR-1 と同じ)。
  - スクロールは passive の `scroll` で読み、150ms 動かなければ `isScrolling` を戻す。自分が書いた位置の読み返し(1.5px 以内)は飛ばす。描く範囲(`isScrolling` / 始まり / 終わり)が変わったときだけ知らせる。
  - 外すときは `isScrolling`・保留の書き込み・要素・時計を戻す。
- React 版 `hooks/useVirtualizerCore.ts` と Solid 版 `primitives/columnVirtualizer.ts` を付け替え(呼び出し側の型引数を外しただけで、渡す値は同じ)。
- React 版・Solid 版の package.json から依存を外し、dist の external と Solid 版の `scripts/build-source.mjs` の external も外した。

## 確かめ

| 確かめ | 結果 |
| --- | --- |
| 並べて比べるテスト `axisVirtualizer.parity.test.ts`(virtual-core 3.20.0 と自前に同じ操作 = 本体の列(横・幅は列ごと・`scrollMargin`)とフィルターの候補(縦・同じ高さ・`getTotalSize`)をまねた 3 つの場面 × 乱数の種 25 × 220 手。描く項目・全体の長さ・知らせの回数と `sync`・スクロールの書き込み) | 75 / 75 |
| ゲート: tsc(build / test)・eslint 0・`vp test` | 4,700 / 4,700(391 ファイル) |
| Solid 版: typecheck・開発の変換・本番の変換・後から読む(`SSG_LATE_FEATURES=lazy`)・SSR | 604 × 3 = 全部通過、SSR 15 / 15 |
| `build:lib` と dist | 通過。どの dist にも `virtual-core` の文字が無い |
| 大きさ(`size:check`、esbuild の gzip) | 下の表 |
| 前の版との比べ(`t-diff.mjs`、`SSG_DIFF_HTML=1` = DOM の全体・通知の順番・作った行とセルの数。前 = PR #123 の 20f6132 の作業ツリー、後 = この作業。既定の 5 シナリオ × 種 8 と、列を足して横の仮想化を通す `basic&wide=60` / `grouping&wide=40` / `label&wide=40` × 種 8) | React 版 38 / 40・列の多い表 23 / 24、Solid 版 36 / 40・列の多い表 24 / 24。差の出た 7 つを 1 つずつ回し直すと 5 つは同じ。残る 2 つは前の版どうしでも出る揺れ(Solid 版の rowdrag 種 1 の date のエディタの属性の並び = 前どうしでも 2 回に 1 回出る / React 版の `basic&wide=60` 種 2 の「作った数」= ある手の DOM の書き換えが前後の手のどちらに数えられるかで、前と後を入れ替えると向きも入れ替わり、後どうし・前どうし・後と前の順では出ない) |
| ハーネス `audit:test`(41 本、Chromium、開発のサーバー) | React 版 2,037 / 2,037・Solid 版 2,037 / 2,037(React 版は最後の `t-advanced-filter-print.mjs` の途中でコンテナが立ち直ったので、その 1 本を回し直して 68 / 68) |

### 大きさ(初期の JS、gzip、KB)

| 構成 | PR #123 | この作業 | 差 |
| --- | --- | --- | --- |
| full | 305.21 | 295.55 | -9.66 |
| lite | 140.81 | 131.29 | -9.52 |
| standard | 170.80 | 161.11 | -9.69 |
| lazy | 196.54 | 186.77 | -9.77 |
| solid-full | 330.17 | 320.67 | -9.50 |
| solid-lite | 152.01 | 142.34 | -9.67 |
| solid-standard | 187.31 | 177.63 | -9.68 |
| solid-lazy | 213.50 | 203.79 | -9.71 |

`ai` / `ai-agent` / `solid-ai` はグリッドを含まないので変わらない。

ほかのバンドラ(React 版、公開する形の tarball を入れた小さなアプリの本番のビルド。全部入り → `/lazy` の初期の JS の gzip。PR #123 の値はその記録 `docs/audits/2026-12-17-lazy-entry/` とドキュメントの数): Vite 8 約 293 → 約 204KB が 282.84 → 194.39KB、webpack 5 約 296 → 約 191KB が 285.18 → 180.88KB、Next.js 16 の Turbopack 約 307 → 約 197KB が 296.64 → 188.00KB(`/lite` 139.54・standard 166.40KB)。どれも約 9〜10KB 小さい。
上限は今の値 + 0.5KB へ詰めた(`scripts/size-budget.json` の `_note`)。

## 状況

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | 部品・付け替え・依存の削除・比べるテスト(6ec0b59) | 済み |
| 2 | ドキュメント・CHANGELOG・大きさの数字(esbuild と 3 つのバンドラ)・上限・この記録(9d34b7f) | 済み |
| 3 | ハーネスと前の版との比べ | 済み |
| 4 | PR #123 のマージ(c9ed1f9)の後に main へ載せ替えて PR を出す | 済み(マージの OK 待ち) |