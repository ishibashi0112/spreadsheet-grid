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

## 追加の確かめ(2026-12-18。マージの前に)

マージの OK を伺った後、ユーザーの問い(03:23Z「いちおうこの部分はかなり重要で不具合が起こりやすいと思っています。本当に問題なさそうですか？」)を受けてカードを下げ、次を足した。

| 確かめ | 結果 |
| --- | --- |
| 別の目での見直し(部品と 2 つの付け替えを、前の議論を渡さずに読む + 見直す側でも比べる) | 高・中なし。低 2 つ: 写したのは 3.20.0 で 3.21〜3.22.1 の変更は写していない(比べるテストのコメントに書いた。実ブラウザでは 3.22.1 とも描く列に差がない)/ 縦のスクロールで毎回大きさを読む(前と同じなので変えない)。見直す側の 400 の種 × 300 手でも 3.20.0 と差 0、Chromium(倍率 1・1.25・1.5・2)と WebKitGTK で 3.20.0 と 3.22.1 の描く列と差 0 |
| ハーネスを Firefox 162 と WebKitGTK で(41 本、直す前の 181859c) | React 版 Firefox 1,923 / 1,929・WebKit 1,926 / 1,929、Solid 版 Firefox 1,922 / 1,929・WebKit 1,922 / 1,929。落ちたのは前からの既知の差(Firefox の 8M の上限で 100 万行の末尾が 2px 重なる `t-total` big × 3・`t-pinned` × 1、WebKitGTK の BR-4 = フィルハンドルを押せる点が無い `t-fill` × 2、BR-3 `t-priority` × 1)と、負荷の高い中で落ちたもの。後者(Solid 版の Firefox の `t-aggregates` × 1、WebKit の `t-dogfood` × 1・`t-range-diff` × 1・`t-fill` の上へ引く × 2)は、前の版(c9ed1f9 = virtual-core)と直した版を 2 回ずつ並べて回し直すと、前の版と同じ結果か通った。WebKit の Solid 版の `t-fill` は、フィルハンドルを引く・ダブルクリックする手が回によって落ちる(上へ引く・ダブルクリック・`validate` の reject のどれか。ハンドルの押す点が取れずに止まる回もある)。5 回ずつ並べると、前の版は 5 回とも BR-4 のほかに 1〜2 個落ち、直した版は 4 回落ちて 1 回は BR-4 だけ = 前からの揺れ |
| 実アプリ 2 本(`audit/dogfood/2026-12-18-own-virtualizer/`。約 200 列・2 万行の React 19 + Vite と Solid 2.0 + Vite を、前の版と後の版の pack で本番のビルド) | 同じ操作(横のスクロール・列の幅・固定・隠す・並べ替え・グループ・フィルターの候補の一覧・ダイアログの中の表と候補 3,000 件の選択エディタ・外して付け直す・枠の幅)を流して、手ごとに描いた列・見出しと行の欠け・アクティブセル・フォーカスを比べた(倍率 1 / 1.5 / 2、jsdom の `installJsdomLayoutStubs` も)。前と後で差なし。前からの DF-1(下)を見つけた。Solid 版で右固定の列にアクティブセルがあるときにツールパネルで列を隠すとアクティブセルが動く・開発時の `EFFECT_RELAY_TEAR` / `EFFECT_WRITES_OWN_SOURCE`(S-1 / S-2)は前の版でも同じ(記録だけ)。Solid 版の本番のビルドの横のスクロール(遠くへ 150 回 前 2,945〜3,260ms / 後 2,884〜3,205ms、少しずつ 300 フレーム 前 358〜407 / 後 317〜374ms)も落ちていない |
| 本番のビルドの速さ(`perf-versions.mjs`、`PERF_ONLY=scrolls`、約 200 列 × 2 万行) | 直した版(2304da7)と前の版(c9ed1f9 = virtual-core)を交互に。中央値で、React 版(3 回ずつ): 横に飛ぶ 60 回の JS 前 906 / 後 822ms・スタイルの計算 580 / 537ms、縦に飛ぶ 120 回の JS 1,631 / 1,548ms、少しずつ 120 回 412 / 402ms。Solid 版(9 回ずつ): 横 1,370 / 1,333ms・スタイルの計算 610 / 590ms、縦 1,090 / 1,088ms、少しずつ 444 / 445ms。どれも前と同じか少し速い(回ごとの揺れの幅の中)。メモリ(`memory`、3 回ずつ): スクロールした後のヒープ React 版 16.0 / 15.9MB・Solid 版 21.6 / 21.4MB、DOM のノードは同じで、行き来してもたまらない |
| 直した版(2304da7)のゲート | tsc(build / test)・eslint 0・`vp test` 4,705 / 4,705(392 ファイル)、Solid 版 typecheck・604(開発の変換)・604(本番の変換)・SSR 15 / 15、`build:lib` |
| 直した版のハーネス(Chromium、`t-hide-reshow.mjs` を足した 42 本) | React 版 2,043 / 2,043・Solid 版(開発の変換)2,043 / 2,043。GitHub の CI(ci・solid-prod・solid-latest・後から読む 2 つ)も通過 |

### DF-1 隠した表を出し直すと中央の列が空になる(前から。直した)

- 起きる形: 横にスクロールした直後(スクロールが止まったと見なす 150ms の時計が終わる前)に、タブ・`<dialog>` を閉じる・`display: none` で表を隠し、また出す。時計が隠れた要素の `scrollLeft`(0)を読んで描く範囲を左端へ戻し、出し直したときにブラウザは前の `scrollLeft` を scroll イベントなしで戻すので、次にスクロールするまで中央の列が空のまま。virtual-core 3.20.0 の頃から同じ(3.22.1 も同じ形)で、React 版・Solid 版、Chromium・Firefox・WebKit のどれでも起きる。実アプリ(react-wide)では前の版でタブで 13 / 27 回・ダイアログで約半分。
- 直し(core `controllers/axisVirtualizer`): 時計の時点で要素が隠れている(つながっていない・幅 0)ときは位置を読まない。隠れていた要素が見えたら(ResizeObserver で幅が戻ったとき)位置を読み直し、違えば描き直す(自分の書き込みの読み返しと同じ位置なら何もしない = 知らせ方は virtual-core と同じ)。比べるテストは 75 / 75 のまま(まねの要素は隠しても `scrollLeft` を 0 にしないので差が出ない。わざと変えた所としてコメントに書いた)。
- 確かめ: テスト `axisVirtualizer.test.ts` 5 つ(直す前は 4 つ落ちる)。ハーネス `t-hide-reshow.mjs`(隠す・出すの時機の違う 4 つの形 × 3 回 + 出し直した後のスクロール + エラー無し)は、前の版(virtual-core の c9ed1f9)と直す前の 181859c が 4 / 6(2 つの形で中央が全部空)、直した版が 6 / 6。Chromium・Firefox・WebKit × React 版・Solid 版(Solid 版は開発と本番の変換)のどれも同じ。実アプリ(react-wide、直した版の pack)の再現は 0 / 27(タブ)・0 / 9(ダイアログ)。

## 状況

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | 部品・付け替え・依存の削除・比べるテスト(6ec0b59) | 済み |
| 2 | ドキュメント・CHANGELOG・大きさの数字(esbuild と 3 つのバンドラ)・上限・この記録(9d34b7f) | 済み |
| 3 | ハーネスと前の版との比べ | 済み |
| 4 | PR #123 のマージ(c9ed1f9)の後に main へ載せ替えて PR を出す(PR #124) | 済み |
| 5 | 追加の確かめ(見直し・Firefox と WebKit・本番のビルドの速さ・実アプリ)と DF-1 の直し(2304da7)・記録 | 済み(マージの OK 待ち) |