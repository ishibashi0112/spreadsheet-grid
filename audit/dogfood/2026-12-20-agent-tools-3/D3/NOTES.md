# D3 — 2.2.0 のメモ・行の追加と削除の道具を実アプリで(Next.js 16 App Router)

2.2.0(未公開)の新しいハンドル(`getCellNotes` / `setCellNotes` / `insertRows` / `deleteRows`、`getCapabilities()` の `insertRows` / `deleteRows` / `cellNotes` / `editNotes`)と、`/ai` の `useGridAgentTools` の新しい道具(`<name>_set_notes` / `<name>_add_rows` / `<name>_delete_rows`、`<name>_read_rows` のメモ)を、Next.js 16.5.3 + React 19.3.1 のアプリで Chromium(Playwright)から確かめた。ライブラリは直していない。

## 入れたもの

- `/tmp/packs3/ishibashi0112-spreadsheet-grid-2.1.0.tgz` と `…-core-2.1.0.tgz`(2.2.0 の中身を pack したもの。`overrides` で core もこの tarball に)
- 表のデータは `lib/data.ts`(前の D3 と同じ。id 8 の備考に AI への指示めいた文が入っている)、列は `lib/columns.ts`(原価 `cost` は `columnHints` で AI に見せない・店舗は読み取り専用・数量は 0〜999 の整数で `reject`)

## ページ

| ページ | 中身 |
| --- | --- |
| `/lite` | `/lite` の `createSpreadsheetGrid`。`cellNotesFeature` / `contextMenuFeature` を入れずに `cellNotes` / `onCellNotesChange` / `enableContextMenu="standard"` を渡す。`?export=0` は `exportFeature` なし、`?ro=1` は `readOnly` |
| `/lite-notes` | `cellNotesFeature` + `standardContextMenuFeature` + `contextMenuFeature` + `changeTrackingFeature`(`trackChanges={{ rows: true }}`)。`?ro=1` は `readOnly`、`?nohandler=1` は `onCellNotesChange` なし、`?delay=600` は `onRowsChange` の後 600ms してから行を入れる(保存してから入れるアプリ) |
| `/unkeyed` | 全部入りで `rowKeyGetter` なし(行のキー = 位置)。`?delay=600` は上と同じ |
| `/grouped` | `rowGroup`(地域でまとめる)の表と、`detailRow` の表の 2 つ |

どのページも `window.agentTools`(道具)と `window.grid`(ハンドル)を出す(`/grouped` の展開行の表は `window.tables.detail`)。`confirm` は `window.confirmMode`(`'yes'` / `'no'` / `'manual'`)で答え方を変え、`'manual'` は画面の確かめのパネルで答える。

## 動かし方

```sh
npm install
npm run dev            # http://localhost:5313
node scripts/t1-lite.cjs   # ほかの scripts/t*.cjs も同じ(BASE で URL を変えられる)
npx next build && npx next start -p 5313   # 本番のビルドで同じ scripts を回す
```

| スクリプト | 確かめること |
| --- | --- |
| `t1-lite` / `t2-lite-variants` | `/lite` の機能なしのメモ・足す・消す・元に戻す、`exportFeature` なし、`readOnly` |
| `t3-notes` / `t4-notes-rows` | `set_notes` のいろいろな形・確かめ・聞いている間の変化・止める、メモと行の追加・削除・変更の追跡・遅れて入る行 |
| `t5-unkeyed` / `t6-unkeyed-seq` | キーの無い表の続けた呼び出し・`'busy'`・位置のずれ |
| `t7-grouped` / `t8-grouped2` | 行グルーピングの表(足せない・閉じたグループの中を消す・グループを空にする)と展開行の表 |
| `t9-gap` | 消した後の行の隙間(`animateRows` の動き。不具合ではない) |
| `t10-editing` / `t11-editing-shot` / `t12-editing-applyrows` | 人がセルを打っている間に行が足される・消される |

## 所見

| ID | 重さ | 何が起きたか | 再現 | 再現性 |
| --- | --- | --- | --- | --- |
| D3-01 | 中 | `rowKeyGetter` の無い表では行のキーが位置で、行を足す・消すとずれるのに、道具の説明・結果・AI 向けのドキュメント(API_REFERENCE の AI の節・`guides/ai-agent`)のどこにも書いていない。AI は `read_rows` で読んだキーを使い続けるので、2 回目からは別の行を消す・書く。ハンドルの `insertRows` / `deleteRows` の説明には「行のキーが位置なので」とある | `/unkeyed`: `read_rows`(キー 0〜9 = 伝票 1〜10)→ `delete_rows {rowKeys:[3]}`(伝票 4 を消す)→ `delete_rows {rowKeys:[7]}`(伝票 8 のつもりが伝票 9 を消す)→ `set_cells` キー 8(伝票 9 のつもりが伝票 11 に書く)。1 つの返事で `delete_rows [0]`・`delete_rows [1]` を並べても 2 つ目はずれた位置の行を消す(`t6-unkeyed-seq` / `t5-unkeyed`) | 毎回 |
| D3-02 | 中 | `rowKeyGetter` の無い表で、人がセルを打っている間に上の行が消える・足されると、エディタは同じ位置に残り、確定した文字が別の行に入る。ドキュメント(「編集中に行が動いた・消えたとき」・`activeCellFollows` の「編集中のセルはどちらでも行に付いていく」)は付いていくと書き、キーの無い表の断り書きは無い。2.2.0 の前からある `applyRows` でも同じ(前からの動き)だが、AI の `add_rows` / `delete_rows` で人の入力中に起きやすくなった。キーのある表は正しく付いていく | `/unkeyed` で伝票 3 の備考を押して `human` と打つ → `unkeyed_delete_rows {rowKeys:[0]}`(または `add_rows` で先頭に足す、`grid.applyRows(p => p.slice(1))`)→ `-more` と打って `Enter` → `human-more` が伝票 4(足したときは伝票 2)に入る。画面でもエディタは同じ高さに残り、アクティブセルの枠だけが動く(`t10-editing` / `t11-editing-shot` / `t12-editing-applyrows`) | 毎回 |
| D3-03 | 低 | キーの無い表で、アプリが行を後から入れる(`onRowsChange` の後に保存してから `setRows`)と、続けて呼んだ 2 つ目・3 つ目の道具が「The table cannot be edited now (it is read-only, or rows are loading)」で断られる。本当の理由は前の変更がまだ描かれていないこと(ハンドルの `reason` は `'busy'`)で、AI には読み取り専用・読み込み中と読める | `/unkeyed?delay=600` で 1 つの返事として `add_rows`(after 1)・`delete_rows [5]`・`add_rows`(before 2)を並べて呼ぶ → 1 つ目だけ `pendingNote` つきで成功、ほかの 2 つは上の文で失敗(`t6-unkeyed-seq` の `[delay]`) | 毎回 |
| D3-04 | 低 | キーの無い表で、描き直す前の `deleteRows([0], { dryRun: true })` / `insertRows({ after: 1, dryRun: true })` が成功の結果(`deleted: 1` で、直前の `deleteRows([0])` が消した行を返す / `inserted: 1`)を返す。同じ時点の本番の呼び出しは `'busy'` になるので、ドキュメントの「dryRun は足さずに(消さずに)同じ結果を返す」と違う | `/unkeyed` で 1 つのタスクの中で `grid.deleteRows([0])` → `grid.deleteRows([0], {dryRun:true})` → `grid.insertRows({after:1, dryRun:true})`(`t5-unkeyed` の `handle delete then dryRun`) | 毎回 |
| D3-05 | 文書 | ドキュメントは「`confirm` があると `createRow` が 1 回多く呼ばれる(番号が 1 つ飛ぶ)」だが、足す行ごとに 1 回多い。2 行足すと `createRow` は 4 回、キーは 201・202 を飛ばして 203・204 | `/lite` で `confirm` つきの `lite_add_rows` に 2 行 → `window.createRowCount` が 4、`rowKeys: [203, 204]`(`t1-lite`) | 毎回 |
| D3-06 | 要望 | AI に見せない列(`columnHints: { cost: false }`)があり、`createRow` がその列に既定値(0)を入れる表では、AI は自分が足したばかりの行も消せない(`hiddenColumns`。0 も値として数える)。ドキュメントどおりだが、AI は「人に消してもらって」としか言えない | `/lite` で `lite_add_rows` で 1 行足す → その `rowKeys` を `lite_delete_rows` → `skipped: [{ reason: 'hiddenColumns' }]`(`t1-lite` の `delete added`) | 毎回 |
| D3-07 | 低 | 行グルーピングの表で、`delete_rows` の結果の `columns` / `rows` にまとめた列(地域)が入らない。`read_rows` はまとめた列を先頭に入れて返すので、ドキュメントの「`rows` は消した行の文字で `read_rows` と同じ形」と違い、AI は消した行の地域を答えられない | `/grouped` で `grouped_read_rows` → `columns: ["region","id",…]`。`grouped_delete_rows {rowKeys:[1]}` → `columns: ["id","prefecture",…]`(地域なし)(`t7-grouped`) | 毎回 |
| D3-08 | 文書 | `delete_rows` と `set_notes` は閉じたグループの中の行を、聞く前に開いてから消す・書く(断っても開いたまま)。ハンドルの `deleteRows` / `setCellNotes` は同じ行を `'notShown'` で断る。`set_cells` には「閉じたグループの中の行は開く」と書いてあるが、`delete_rows` / `set_notes` の説明には無い(`delete_rows` は「今の表示にあるデータの行だけ」) | `/grouped` で関西を閉じる → `grouped_delete_rows {rowKeys:[1]}` は関西を開いて消す、`grouped_set_notes` も開いて書く。`grid.deleteRows([1], {dryRun:true})` は `notShown`(`t7-grouped` / `t8-grouped2`) | 毎回 |
| D3-09 | 要望 | 行グルーピングの表の `add_rows` の断りが「Rows cannot be added in this table (adding rows is off for it).」だけで、行グルーピングのためと分からない(AI は人に理由を言えない。`get_view` の `features.insertRows: false` も理由を持たない) | `/grouped` で `grouped_add_rows`(`t7-grouped`) | 毎回 |
| D3-10 | 要望(自信なし) | 展開行を開いた行を消して `Ctrl+Z` で戻すと、行は戻るが展開行は閉じたまま | `/grouped` の展開行の表で `detail_open_rows`(`target: "detailRows"`, `keys: [7]`)→ `detail_delete_rows {rowKeys:[7]}` → その表のセルを押して `Ctrl+Z` → 伝票 7 は戻るが `getExpandedDetailRowKeys()` は空(`t8-grouped2`) | 毎回 |
| D3-11 | 低 | キーのある表でも、人がセルを打っている間に `add_rows` / `insertRows` で行を足すと、アクティブセルが足した行へ移り、エディタは元の行に残る(アクティブセルとエディタが別の行)。確定した文字は正しい行に入る。消すときはアクティブセルもエディタの行に付いていくので、足すときだけ食い違う(ドキュメントは「編集中のセルは…アクティブセルと選択も一緒に」) | `/lite-notes` で伝票 3 の備考で `human` と打つ → `notes_add_rows`(before 1)→ `getActiveCell()` が `{row: 0}`(足した行)、エディタは伝票 3(4 行目)(`t10-editing` の `[add]`) | 毎回 |
| D3-12 | 要望 | `set_notes` の確かめの `summary` は足す・消すときも「4 件のメモを書き換えます」 | `/lite-notes` で足す・直す・消すを混ぜた `notes_set_notes`(`t3-notes`) | 毎回 |

## 問題の無かったこと

- `/lite` の機能なし: `getCapabilities()` の `cellNotes` / `editNotes` は `false`・`insertRows` / `deleteRows` は `true`、`set_notes` は断る、`getCellNotes()` は空・`setCellNotes()` は `notShown`、開発時に足すべき機能を名指しする警告(本番では出ない)
- `add_rows`: 読み取り専用の列・見せない列・候補に無い値・検査で断られた値は `skipped` で行は足す、確かめの `rows` は入れない値を除く、`onRowsChange` 1 回、`Ctrl+Z` で戻る、`before` / `after` の位置、全角の数字、`strict` の日付の印、`trackChanges` の追加の印と `read_changes`
- `exportFeature` なしの `read_rows` の断り、`readOnly` の表の足す・消すの断りとハンドルの `'readOnly'`、`readOnly` の表でもメモは書ける
- `set_notes`: 足す・直す・消す(空・空白だけ)・読み取り専用のメモ・同じ文・無い列・表示に無い行・文字のキー・同じセル 2 回・形の誤り、`onCellNotesChange` は変更ごと、`dryRun`、断ったとき、聞いている間に人がメモを直したとき・`signal` で止めたとき、メモは `Ctrl+Z` に入らない(`undoable: false`)、`onCellNotesChange` が無い表の断り、`read_rows` のメモ(読んだ列だけ)
- `delete_rows`: 消した行の文字、無いキーは `notFound`、同じキーは 1 回、消した行のメモは残り `Ctrl+Z` で行と一緒に戻る、キーのある表で保存してから行を入れるアプリでも続けた呼び出しが重なる(`pendingNote`)
- 行グルーピング: 足すは `unavailable`(`createRow` を呼ばない)、グループの全部の行を消すとグループが消え `Ctrl+Z` で戻る、グループのキーや名前は `notFound`、聞いている間に人がグループを閉じたら断る
- 展開行: 開いた行の後ろに足すと展開行の後ろに入る、開いた行を消すと展開行と開いた印も消える
- キーのある表で人の入力中に上の行が消える・足されると、エディタは行に付いていき正しい行に書く
- `next build` が通り、本番のビルド(`next start`)でも同じ結果、どのページもハイドレーションの警告・本番のコンソールの出力なし(開発時はキーの無い表の `cellNotes には rowKeyGetter が要ります` と `/lite` の機能の警告だけ)