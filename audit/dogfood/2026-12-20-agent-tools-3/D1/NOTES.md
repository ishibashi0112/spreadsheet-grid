# D1 発注の入力表(AI エージェントの道具 3 の点検)

2.2.0(tarball の版は 2.1.0)で足した AI エージェントの道具の点検に使うアプリです。新しく足したものは次のとおりです。

- ハンドル: `getCellNotes` / `setCellNotes` / `insertRows` / `deleteRows`
- `getCapabilities` の項目: `insertRows` / `deleteRows` / `cellNotes` / `editNotes`
- 道具: `po_set_notes` / `po_add_rows` / `po_delete_rows`
- `read_rows` が返すメモ

新しく使う人のつもりで、本物のブラウザ(Chromium)から道具とハンドルを呼び、画面での操作と比べました。

## アプリの中身

- React 19 + Vite。全部入りの入口(`@ishibashi0112/spreadsheet-grid`)を使います。依存は `/tmp/packs3/*.tgz` を指します。
- 表: 発注の明細が 200 行あります(`src/data.ts`)。
  - 列は id(読み取り専用)・仕入先・品名・分類(select)・数量・単価・金額(計算列)・納期(date)・状態(select)・備考・社内原価です。
  - 数量は `integer` と `min: 1` で、`validate` で 500 を超えると印を付けます(`validationMode: 'mark'`)。
- 主な props: `rowKeyGetter` / `onRowsChange` / `createRow`(PO-0201 からの連番)/ `trackChanges={{ rows: true }}` / `cellNotes` と `onCellNotesChange`(React の state)/ `enableContextMenu="standard"` / ページ送り(50 行)/ 並べ替え・絞り込み。
- 道具: `useGridAgentTools` に `name: 'po'` を渡します。
  - 許した道具: readRows / readSelection / editCells / editNotes / addRows(`maxRows: 5`)/ deleteRows(`maxRows: 5`)
  - `columnHints` で社内原価を AI から隠します(`false`)。
  - `registerGridAgentTools` で WebMCP にも登録します。
  - `confirm` は自前の画面で、上のバーで次の 4 つから選べます: 画面で聞く / いつも OK / いつも断る / confirm なし
- 上のバーで切り替えられるもの: `readOnly`・`loading`・メモを書けるか(`onCellNotesChange` の有無)・confirm の形・ページ送りの有無。
- `window` に出すもの:
  - `grid`(ハンドル)と `agentTools`
  - `getRows()` / `getNotes()`
  - `app.*`(上の切り替えと、外から行やメモを変える関数)
  - `appEvents`(`onRowsChange` / `createRow` / `onCellNotesChange` / `onChangesChange` / `onPageChange` / `onActiveCellChange` の記録)と `confirmLog`

## 動かし方

```sh
npm install
npm run build        # tsc --noEmit と vite build
npm run dev          # http://localhost:5311
# 別の端末で(Playwright はグローバルに入っているものを使う)
NODE_PATH=$(npm root -g) node scripts/driver.cjs   # http://localhost:5411 で受ける。Chromium を --enable-features=WebMCP で起動
echo | scripts/q.sh reload                         # ページを読み直す
scripts/q.sh eval < scripts/lib.js                 # 道具を呼ぶ小さな関数(X / sv / f / rowOf ほか)をページへ入れる
echo 'return await X("get_view", {})' | scripts/q.sh eval
echo | scripts/q.sh console                        # コンソールの記録
echo | scripts/q.sh quit                           # ブラウザとドライバーを止める
```

- `scripts/q.sh pw` には Playwright の `page` を使う本文を送れます(実際のクリックとキーの入力)。
- 社内原価は `i % 3 === 0` の行(PO-0001・PO-0004・PO-0007…)だけが空です。AI が消せるのはこれらの行だけです(隠した列に値のある行は `hiddenColumns` で飛ばす)。

## 見つけたこと

| ID | 重さ | 何が起きるか | 確かさ |
| --- | --- | --- | --- |
| D1-01 | 中 | 人がセルに打っている間に `add_rows`(または `insertRows`)の行が別のページに入ると、ページが替わってエディタが閉じ、打った文字が消える(書かれず、知らせも無い)。`setPage()` で替えたときは打った文字を書く。`revealRow()` で別のページの行へ移したときも同じく消えるので、元は前からの動きかもしれない | 毎回(4 回以上) |
| D1-02 | 低 | 同じ場面でページが替わらないとき(ページ送りなし、または同じページに足す)、アクティブセルは足した行へ移るが、エディタは元の行で開いたまま。ページ送りなしではエディタが画面の外でフォーカスを持ち続け、続けて打つとそこへ入る。`Enter` で元の行に書き、その次の行へ移る | 毎回 |
| D1-03 | 低 | 絞り込みの間に `insertRows` で数行を足し、最初の行が絞り込みで隠れ後の行は見えるとき、見えている足した行を選ばない。アクティブセルは見た目の番号のままなので、関係のない別の行を指す(PO-0027 → PO-0025 など) | 2 回の別の組み合わせで同じ |
| D1-04 | 低 / 文書 | `deleteRows` の「消した後は消した最初の行の位置のセルを選ぶ」は、消した行が別のページのとき成り立たない。ページは替わらず、アクティブセルは見た目の番号のまま隣の行へずれる(3 ページ目の PO-0123 を選んで 1 ページ目の PO-0022 を消すと、PO-0124 を指す) | 毎回 |
| D1-05 | 文書 | API リファレンスの `add_rows` に「`confirm` があると `createRow` が 1 回多く呼ばれる(番号が 1 つ飛ぶ)」とあるが、実際は足す行ごとに 1 回多い。N 行で 2N 回呼ばれ、番号は N 飛ぶ(3 行で 6 回)。断ったときも確かめの N 回は呼ばれる | 毎回 |
| D1-06 | 低 / 文書 | ハンドルの「続けて呼ぶと(描き直す前でも)前の変更に重ねる」。`insertRows` が返したキーへ、描き直す前に `setCellNotes` / `deleteRows` / `insertRows({ after })` を呼ぶと `'notShown'` になる。描いた後なら通る。道具は順に待つので道具では起きない | 毎回 |

### 要望・小さな気づき

- 並べ替えの間の `add_rows` は、`before` / `after` に関係なく並びの位置へ入る(数量 1 の行が最後のページへ)。結果にそのことの一言が無い。
- `delete_rows` の `maxRows` は、同じキーを重ねた分も数えて断る(6 つ渡して 1 つが重複でも「Too many rows (6)」)。
- `add_rows` に `rows: []` を渡すと、`ok: true`・0 行で返る。
- `skipped` の並びが行の順ではない。
- `read_rows` のメモには、そのメモが読み取り専用か(`readOnly: true`)が出ない。AI は書けるかを試すまで分からない。
- `set_notes` の確認の文は、足すときも消すときも「件のメモを書き換えます」。
- 人が打っている行を `delete_rows` で消すと(confirm なし)、エディタが閉じて打ちかけは何も言わずに捨てられる(行は消えるので自然とも言える。`Ctrl+Z` で戻る行には打ちかけは無い)。
- メモの画面(`Shift+F2`)を開いている同じセルへ AI が `set_notes` で書くと、書けたと返る。しかし画面は人の文のままで、人が保存すると AI のメモを黙って上書きする。
- 隠した列(社内原価)のメモは `delete_rows` を止めない。値の判定では 0 を値として、`''` / `null` を空として扱う。
- `delete_rows` の説明には「閉じたグループの中の行は先に開く」とあり、ハンドルの説明は `notShown` とある。このアプリにはグループが無いので確かめていない。
- `add_rows` の納期に `'来週'` と書くと、文字のまま入る(読めない日付)。貼り付けと同じ規則なら正しいが、`set_cells` とは比べていない。

## 問題が無かったこと

- ビルドが通る。道具が 14 出る。
- `getCapabilities` は、最初・`readOnly`・`loading`・メモなしでそれぞれ正しい。`get_view` の `allowed` の文も合っている。
- `read_rows` のメモ:
  - 見せる列のメモだけを返し、隠した列のメモは出さない。`columns` の指定にも従う。
  - 500 字で切る。
- `set_notes`:
  - メモを足す・直す・消す(空や空白だけの文で消す)。それぞれ `onCellNotesChange` が正しい `type` と重ねた `next` で 1 回ずつ呼ばれる。
  - 飛ばす理由が正しい: 読み取り専用のメモは `readOnly`、隠した列と無い列は `noColumn`、無いキーは `notShown`、同じ文は `unchanged`。
  - 別のページの行・読み取り専用の列・計算列にも書ける。改行と 5,000 字の文も書ける。
  - 同じセルを 2 回書くと全体を断る。100 件を超えると断る。
  - `readOnly` prop の間も `loading` の間も書ける。メモなしの表では断る。
  - confirm で断ると書かない。聞いている間に人が同じメモを変えると断り、別のセルを変えたときは書く。
  - `request.notes` に `previous` がある。ハンドルの `dryRun` は書かない。
- `add_rows`:
  - 位置: 最後(最後のページへ移り、足した行を選ぶ)/ `before` / `after`。両方を渡すと断る。無い行や隠れた行を位置にすると断る。
  - `maxRows` を超えると断る。
  - 値: 全角の数、select の名前、候補に無い値、読み取り専用の列、隠した列、`validate` の印、読めない数、`2027/5/1` の日付。confirm の `rows` は入れない値を除く。
  - 絞り込みで隠れると `hidden` / `hiddenNote` を返す。
  - `readOnly` / `loading` の間は断る(ハンドルは `readOnly` / `busy`、1,001 行は `tooMany`)。
  - 本物の `Ctrl+Z` 1 回で戻る。未保存の数も合う。
  - 続けて呼ぶと順に積む。聞いている間に位置の行が消えると断る。`signal` で止めると画面を閉じて「Stopped」。
- `delete_rows`:
  - 別のページの行も消し、`rows` に消した行の文字を返す。無いキーと絞り込みで外れた行は `notFound`、隠した列に値のある行は `hiddenColumns` で飛ばす。同じキーは 1 回にまとめる。
  - アクティブな行を消すと同じ位置の次の行を選ぶ。`Ctrl+Z` / `Ctrl+Y` で戻る・やり直す。
  - 聞いている間に人が値を直したり行を消したりすると断る。confirm で断ると消さない。`readOnly` / `loading` の間は断る。
  - 開いたエディタより上の行を消しても、エディタは開いたままで正しい行へ書く。
- `read_changes` に足した行と消した行が出る。
- 本物の WebMCP(`document.modelContext.executeTool`)から 3 つの道具が動く。`annotations` も合っている。
- 右クリックの「下に行を挿入」の後の `Ctrl+Z` は、元のアクティブセルへ戻る。
- コンソールにエラーや警告は出ていない。