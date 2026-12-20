# D4 — 2.2.0 の AI の道具とハンドル(React 18.3 + Vite 7)

2026-12-20 の点検(まだ公開していない 2.2.0 = 版の番号は 2.1.0 のまま pack したもの)。新しい人がガイドと API リファレンスだけを読んで作った、という形で、本物の Chromium(Playwright)で使った。ライブラリは直していない。

## このアプリで見ること

- `/`(`src/main-lazy.tsx`): 入口 `/lazy` の表 500 行(`?rows=N`)。`cellNotes` / `onCellNotesChange`・`rowKeyGetter`・`onRowsChange`・`createRow`・`trackChanges={{ rows: true }}`・`enableContextMenu="standard"`。原価(`cost`)は `columnHints: false` で AI に見せない列。初めのメモは 品名(行 1)・原価(行 2、見せない列)・数量(行 3、`readOnly: true`)・メモ(行 4、空白だけ)。
- `/full.html`(`src/main-full.tsx`): 同じ表を全部入りの入口 `.` で(比べる用)。
- `/?table=server`: serverSide の表(ブラウザの中の擬似サーバー 100,000 行。`src/fakeServer.ts`)。行の追加と削除が使えないこと・読み込んだ行のメモ・`read_rows` のメモ。
- `useGridAgentTools` は `readRows` / `readSelection` / `editCells` / `editNotes` / `addRows` / `deleteRows` と `confirm`(`AbortSignal` で閉じる手作りの確かめの画面。`src/harness.tsx`)。`window.grid`(ハンドル)・`window.agentTools`・`window.__app`(記録と切り替え)を出す。
- React 18 のこと: StrictMode(既定で包む。`?strict=0` で外す)・`?wrap=forward`(`forwardRef` で包む)/ `?wrap=plain`(包まない)・`?fakeWebmcp=1`(偽の `document.modelContext` で登録と外しを記録)・オプションを変えたときの登録し直し。
- URL のほか: `?notesLater=1`(メモを後から足す)・`?pagination=1`(50 行のページ送り)・`?noConfirm=1`。読み込み中・読み取り専用・`addRows.maxRows` は `window.__app` の関数で切り替える。

## 動かし方

1. リポジトリで `pnpm -r --filter ./packages/* run build:lib` の後、`packages/core` と `packages/react` を `pnpm pack --pack-destination /tmp/packs3`(`package.json` はその tarball を読む。版の番号は 2.1.0)。
2. このフォルダで `npm install` → `npm run dev`(http://localhost:5314)。本番のビルドは `npm run build` → `npm run preview`(同じポート)。
3. `node scripts/s1-lazy.mjs` など(`scripts/lib.mjs` の `D4_BASE` で別の URL)。`scripts/` の中身:
   - s1 `/lazy` と全部入りの早い呼び出し・`ref` が付くまで・能力 / s2 メモを後から足す / s3 メモを使わない `/lazy` の表のハンドル
   - s4 `add_rows`(位置・値の規則・`dryRun`・元に戻す・絞り込みで隠れる)/ s5 元に戻すのアクティブセル / s6 `delete_rows` と `set_notes`
   - s7 確かめの間の取り消し・人の変更・続けて呼ぶ / s8 読み込み中・読み取り専用・上限 / s9・s9b ページ送り
   - s10 serverSide / s11 StrictMode と登録し直し / s12 `forwardRef` / s13 `/lazy` と全部入りの答えを並べる / s14 見るだけのメモ・見せない列の 0 / s15 本物の WebMCP(`--enable-features=WebMCP`)

## 見つけたこと

| ID | 重さ | 何が起きたか | 再現 | 確かさ |
| --- | --- | --- | --- | --- |
| D4-01 | 文書 | `confirm` のある `add_rows` は `createRow` を足す行の数だけ多く呼ぶ(2 行で 4 回、キーは 2 つ飛ぶ)。API リファレンスの `add_rows` とガイドは「1 回多く呼ばれる(番号が 1 つ飛ぶ)」 | `/` で `items_add_rows` に 2 行 → `__app.createRowCalls()` が 4、`rowKeys` が [503, 504](表は 500 行) | 毎回 |
| D4-02 | 低 | ページ送りの表で、ほかのページの行を `deleteRows` / `delete_rows` で消すと、アクティブセルもページも動かない(「消した後は消した最初の行の位置のセルを選ぶ」にならない)。同じページの行・ページ送りの無い表では選んでスクロールし、`insertRows` はページを替えて選ぶ | `/?pagination=1`、1 ページ目のセル(行 10)を押す → `items_delete_rows` に `[230]`(5 ページ目)→ `page` 0・アクティブセル {row:10} のまま。`grid.deleteRows([300])` も同じ | 毎回 |
| D4-03 | 低 / 要望 | `add_rows` で足した最初の行が今の絞り込みで隠れ、2 つ目の行は見えるとき、どの新しい行も選ばずスクロールもしない(見える 2 つ目の行を選んでほしい)。`hidden: 1` と `hiddenNote` は正しい | `/` で品名に「りんご」を含む列フィルター → `items_add_rows` に品名「ばなな」「りんご新」の 2 行 → アクティブセルは前のまま | 毎回 |
| D4-04 | 低 | `/lazy` でメモ(`cellNotes`)を使わない表のハンドル `getCellNotes()` / `setCellNotes()` が、開発時に「機能 cellNotes をまだ読み込んでいない…props に足した直後に呼ぶときは preloadGridFeatures」と警告する(各 1 回)。メモを使わない表では `[]` / 何もしないのが正しい答えなので、案内が合わない。全部入りでは何も出ない。本番のビルドでは出ない。道具からの呼び出しでは出ない | `/?notesLater=1`(メモを一度も足さない)で `grid.getCellNotes()` と `grid.setCellNotes([{ rowKey: 1, columnKey: 'name', text: 'x' }])` → コンソールに警告 | 毎回(開発時) |
| D4-05 | 低 | `insertRows({ values, dryRun: true })` の `marked` に、`createRow` が作った(表には入らない)行のキーが入る(`rowKeys` は空)。AI の道具は本番の呼び出しの `marked` を返すので AI には出ない | `/` で `grid.insertRows({ values: [{ name: 'x', status: '無い' }, { qty: 'abc' }], after: 3, dryRun: true })` → `rowKeys: []`、`marked: [{ rowKey: 513, columnKey: 'qty', … }]`(513 の行は無い。s4 の 4) | 毎回 |
| D4-06 | 低 / 要望 | serverSide の表で `add_rows` / `delete_rows` は道具の一覧に残り、断りの文が「Rows cannot be added in this table (adding rows is off for it).」だけで、サーバーから読む表だから(アプリで足す・消す)という理由が AI に分からない。`getCapabilities()` は `insertRows` / `deleteRows` が `false` で正しい | `/?table=server` で `orders_add_rows` / `orders_delete_rows` | 毎回 |
| D4-07 | 要望 | AI に見せない列(原価)にメモがある行を AI が `delete_rows` で消せる(見せない列の「値」だけを見ている)。メモは `cellNotes` に残る(ドキュメントどおり)ので失われはしないが、確かめの画面にもメモのことは出ない | `/` で `items_delete_rows` に `[2]`(行 2 は原価にメモ、原価の値は空)→ 消える | 毎回 |

## 問題の無かったこと

- `/lazy`: `ref` は機能を読み終えるまで null(約 0.75 秒)、その間の道具はドキュメントどおりの断り。読み終えた後の能力・`read_rows` のメモ・`add_rows` / `delete_rows` / `set_notes` の答えは全部入りと同じ(s13 の差は、全部入りだけ最初の呼び出しが通る分だけ)。メモを後から足すと約 50ms で `cellNotes` / `editNotes` が true になり書ける(両方の入口)。
- `set_notes`: 見せない列・無い列は `noColumn`、見るだけのメモは `readOnly`(道具とハンドル、`dryRun` も)、`editable: false` の列には書ける、空白だけで消す、同じセルを 2 回はエラー、`readOnly` の表でも書ける、`loading` の間も書ける。`read_rows` は見せない列のメモを出さない。印 `.ssg-body-cell--has-note` と `aria-description`。
- `add_rows`: 位置(`before` / `after`、文字のキー、両方はエラー、無いキーは断る)、値の規則(`noColumn` / `readOnly` / `notOption` / 検査の `marked`、全角の数字)、1 回の `onRowsChange` と `Ctrl+Z` / `Ctrl+Y`、`.ssg-body-row--added`、`getChanges().addedCount`、既定 100 行・`maxRows` 2,000 でも 1,000 行まで(1,000 行は 78ms)、ハンドルの `count`。
- `delete_rows`: `notFound`・重なったキー・見せない列に値(0 も)がある行は `hiddenColumns`、上限 50、`dryRun`、`removedCount`、消した行のメモは残る、元に戻すとアクティブセルも戻る(標準の右クリックの「行を挿入」と同じ)。
- `confirm`: 取り消し(`AbortSignal`)で 24ms ほどで閉じて何もしない、「いいえ」、聞いている間に人が値・メモを直した / 基準の行が消えたら断る、続けて 3 回呼ぶと 1 つずつ聞いて順に動く、待っている呼び出しの取り消し。
- 読み込み中(`loading`)・読み取り専用は断る(ハンドルは `'busy'` / `'readOnly'`)。
- ページ送り: 表の最後・ほかのページの行の後ろへ足すとそのページへ移って選ぶ、`read_rows` はページをまたいで読む。
- serverSide: 能力、断り、読み込んだ行のメモ、読んでいない行は `notShown` とサーバーの案内、`read_rows` のメモ、見せない列のメモは出ない。
- React 18: StrictMode で登録は最後に 14 個・重なりなし、1 回の呼び出しで確かめは 1 回、オプション(`maxRows` / 説明)を変えると外して登録し直し新しい上限で動く、同じオプションの再描画では作り直さない、`forwardRef` で包めば動き、包まないと React の警告と道具の断り(ガイドどおり)。
- 本物の WebMCP(Chromium `--enable-features=WebMCP`、本番のビルド): 14 個が登録され、`executeTool` で `set_notes` / `add_rows` / `delete_rows` が表に入る。
- 開発・本番のビルドとも、上の D4-04 のほかにコンソールの警告・エラーなし。`npm run build`(tsc + vite build)が通る。