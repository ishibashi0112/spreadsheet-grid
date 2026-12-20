# D2 — 部品の在庫表(Solid 版)で 2.2.0 の行の追加・削除とメモの道具を確かめる

2.2.0(未公開)の Solid 版 `@ishibashi0112/spreadsheet-grid-solid` で、ハンドルの `getCellNotes` / `setCellNotes` / `insertRows` / `deleteRows` / `getCapabilities()` の 4 つの項目と、`/ai` の `createGridAgentTools` の `parts_set_notes` / `parts_add_rows` / `parts_delete_rows`(と `read_rows` のメモ)を、実際のアプリと Chromium(Playwright)で使ってみた記録です。ライブラリは直していません。

## アプリの中身

- 部品の在庫表 150 行(`src/data.ts`)。列は 品番(左に固定)・品名・分類(select)・在庫数(number、0 以上の整数)・単価・棚・仕入先(select)・原価(AI に見せない列 = `columnHints: { cost: false }`)。
- `rowKeyGetter` / `onRowsChange` / `createRow`(`N-0001` からの連番)/ `trackChanges={{ rows: true }}` / `cellNotes` + `onCellNotesChange`(signal)/ `enableContextMenu="standard"` / 列フィルター・並べ替え・全体の検索。
- `createGridAgentTools`(`name: 'parts'`)に `readRows` / `editCells` / `editNotes` / `addRows` / `deleteRows` と `confirm`(画面の確かめのダイアログ。点検のスクリプトからは「はい / いいえ / 待つ」を選べる)。`window.grid` / `window.agentTools` / `window.__app`(行・メモ・呼び出しの記録)を出しています。
- URL の引数で形を変えます:
  - `?store=reconcile` / `?store=set`: 行を `createStore` で持つ(`reconcile(next, 'id')(s.rows)` / `s.rows = next`)。無ければ signal。
  - `?group=1`: 分類で行グルーピング(足せない・消せる)。`?tree=1`: ツリーデータ(足せない・消せない)。
  - `?noconfirm=1`(`confirm` なし)/ `?readonly=1` / `?nocreate=1`(`createRow` なし)/ `?nonotes=1`(`onCellNotesChange` なし)/ `?max=3`(3 つの道具の上限)。

## 動かし方

```sh
npm install
npm run build        # tsc --noEmit && vite build
npm run dev          # http://localhost:5312/(strictPort)
node e2e/t05-add-tool.cjs              # 点検のスクリプト(dev を立てた状態で)
node e2e/t03-backtoback.cjs '?store=set'
```

`e2e/lib.cjs` が共通の部品(ブラウザを開く・道具とハンドルを呼ぶ・画面の行を読む・コンソールの警告を集める)。スクリプトは t01〜t23(t20 は消した)。

## 見つけたこと

| ID | 重さ | 何が起きたか(ドキュメントとの違い) | 再現 | 確かさ |
| --- | --- | --- | --- | --- |
| D2-01 | 低 | `insertRows` / `deleteRows` / `add_rows` / `delete_rows`(と `setCellValues` / `set_cells`)の後の `Ctrl+Z` / `Ctrl+Y` は、変更の時にいた所(ハンドル・道具を呼んだときの選択)へ戻り、足した行・消した所を選ばない。画面の編集は 2.0.0 の UR-1 のとおり元に戻す・やり直すとも変えたセルを選ぶ。CHANGELOG 2.0.0 の UR-1「やり直すの後は、やり直した変更のセルを選びます」と食い違い、行が遠いと見えない所で行が消える / 戻る | `e2e/t23-redo-select2.cjs`: P-0002 を押す → `insertRows({ after: 'P-0004' })`(選択は N-0001 へ)→ P-0003 を押す → `Ctrl+Z` → P-0002 へ / P-0006 を押す → `Ctrl+Y` → P-0002 へ。`deleteRows` / `add_rows` / `setCellValues` も同じ。画面の編集は P-0008 → P-0008 | 毎回 |
| D2-02 | 低 | 同じ同期の処理の中で、`insertRows` が返したキーを次の呼び出しの `before` / `after`・`deleteRows`・`setCellNotes` に渡すと `'notShown'`。マイクロタスクを 1 つ待てば通る。ドキュメントの「続けて呼ぶと(描き直す前でも)前の変更に重ねる」からは、返したキーもすぐ使えるように読める(行の中身は重なる = 最後へ 2 回足すのは 2 行になる) | `e2e/t03-backtoback.cjs` / `t04-timing.cjs`: `const a = grid.insertRows({}); grid.insertRows({ after: a.rowKeys[0] })` → `reason: 'notShown'`。`await Promise.resolve()` を挟むと通る。signal・`?store=reconcile`・`?store=set` で同じ | 毎回 |
| D2-03 | 文書 | `confirm` のある `add_rows` で `createRow` が足す行ごとに 1 回多く呼ばれる(2 行 → 4 回、キーは N-0001 / N-0002 が飛んで N-0003 / N-0004)。断られた呼び出しでも `createRow` は呼ばれる。API リファレンス(両方)の「`createRow` が 1 回多く呼ばれる(番号が 1 つ飛ぶ)」は 1 行のときだけ正しい | `e2e/t05-add-tool.cjs`: 2 行の `parts_add_rows`(`confirm` は「はい」)→ `createdCount` 4、`rowKeys` は N-0003 / N-0004。`confirm` が「いいえ」でも数が増える。`?noconfirm=1` では 1 行 1 回 | 毎回 |
| D2-04 | 文書 | `delete_rows` は閉じたグループの中の行を(グループを開いて)消す。道具の説明(AI が読む英語)は "Rows inside collapsed groups are opened first" と書くが、API リファレンスとガイドは「消すのは今の表示にあるデータの行だけで、無い行は `notFound`」と書き、ハンドルの `deleteRows` は同じ行を `'notShown'` で返す。どちらが意図かを決めてドキュメントをそろえる | `?group=1`、`e2e/t10-group-delete.cjs`: `parts_open_rows` でセンサーのグループを閉じる → `deleteRows(['P-0006', 'P-0045'], { dryRun: true })` は `notShown` 2 件 → `parts_delete_rows` の同じキーは `deleted: 2` | 毎回 |
| D2-05 | 低 | `insertRows({ count: 0 })` / `count: -1` / `values: []` は `inserted: 0` で `reason` が無い。型の説明は「1 行も足さなかったときは `reason` に理由」。`count: 1.5` は黙って 1 行 | `e2e/t02-insert-handle.cjs` | 毎回 |
| D2-06 | 低 | 足した最初の行が今の絞り込みで隠れると、アクティブセルは動かない(前の所のまま。前に無ければ null のまま)。2 行目以降の見える行も選ばず、そこへスクロールもしない。道具の結果は `hidden` / `hiddenNote` で知らせる。ドキュメントは「足した最初の行のセルを選ぶ」「隠れることもある(行は足す)」だけ | `e2e/t21-filter-active.cjs`: 分類を「ボルト」で絞り P-0003 の在庫数を押す → `parts_add_rows`(1 行目は分類ナット、2 行目はボルト、`after: 'P-0003'`)→ 選択は P-0003 のまま。ハンドルの `insertRows` も同じ | 毎回 |
| D2-07 | 低 | 行グルーピングの表でアクティブセルが無いときに `deleteRows` / `delete_rows` で消すと、次の行の 0 列目 = 自動グループ列(合成列)を選ぶ。`insertRows` は「無ければ最初のデータの列」と書いてあり、`deleteRows` の列は書いていない | `?group=1`、`e2e/t10-group-delete.cjs`(何も押さずに消す)→ `getActiveCell().col === 0` | 毎回 |
| D2-08 | 文書(2.2.0 ではない) | `?store=set`(`setState((s) => { s.rows = next })`)で何度足し・消し・元に戻しても `IMMUTABLE_UPDATE_IN_STORE` は出なかった。solid-js の `diagnostics.json` ではこの知らせの条件が "attribution enabled" なので、Solid の README / サイトの「開発時に Solid が出します」は既定の開発時には当たらない(確かでない) | `?store=set` で `e2e/t02-insert-handle.cjs` / `t03-backtoback.cjs` | 毎回(出ない) |

### 確かめて問題の無かったこと

- `getCapabilities()`: 普通・store(2 通り)は 4 つとも true、行グルーピングは `insertRows` だけ false、ツリーは両方 false、`createRow` なしは `insertRows` false、`onCellNotesChange` なしは `editNotes` false(`cellNotes` は true)、`readOnly` は `readOnly` true(ほかはそのまま)。`get_view` の `features` も同じ。
- `insertRows`: 最後・`before` / `after`・`count`・`values`(全角の数・3 桁区切り・候補に無い値は `notOption`・無い列は `noColumn`・範囲外は `marked`)、足した最初の行の選択とスクロール、追加の印、`onRowsChange` 1 回、`getChanges().addedCount`、`notShown` / `tooMany` / `unavailable` / `readOnly`、`dryRun`(足さない・`createRow` は呼ぶ・`rowKeys` は空)、本物の `Ctrl+Z` 1 回で 1 回分戻る(signal・store 2 通り)。
- `add_rows`: `confirm` の `summary` / `rows`、`skipped`(原価は `noColumn`)、`marked`、`hidden` / `hiddenNote`、`before` と `after` の両方・重なる列・101 行・上限超え・断られた・表示に無い行はどれも何も足さずに断る、`get_view` の `editableColumns` に原価が無い。
- `deleteRows` / `delete_rows`: 消した行の文字(見せる列だけ)、絞り込みで外れた行・無いキーは `notFound`、原価に値がある行は `hiddenColumns` で消さない、`confirm` の `rowKeys` / `rows`、消した最初の位置の選択、`getChanges()` の削除、`Ctrl+Z` で戻る、行グルーピングの表で消せる。
- `setCellNotes` / `getCellNotes` / `set_notes`: 足す・直す・消す、読み取り専用のメモ、`unchanged`、`notShown`、AI に見せない列は道具では `noColumn`(ハンドルは書ける)、`onCellNotesChange` は 1 件ごと、`dryRun`、`undoable: false`、`confirm` の `notes`(前の文)、長いメモの読み戻し、`read_rows` の `notes` に原価のメモが出ない、読み取り専用の表・グループ・ツリーでも書ける。
- `confirm` の間の変化: 人が同じメモを書いた・消す行を直した・位置の行が消えた / 絞り込みで外れた・`readOnly` にした、のどれも何もせずに断る。関係の無い行が消えただけなら進む。
- 右クリックの「上に / 下に N 行を挿入」「N 行を削除」とハンドルの比べ(`onRowsChange` 1 回・選択・`createRow` の回数・元に戻す)、`readOnly` の切り替え、`?max=3`、`?noconfirm=1`(`createRow` は 1 行 1 回)。
- `add_rows` / `insertRows` に文字でない値(オブジェクト・配列)を渡したときの書き方は `set_cells` / `setCellValues` と同じ(そのまま書いて `marked`)。
- どの点検でもコンソールのエラー・警告・Solid の開発時の知らせ(`STRICT_READ_UNTRACKED` / `EFFECT_WRITES_OWN_SOURCE` など)は出なかった。