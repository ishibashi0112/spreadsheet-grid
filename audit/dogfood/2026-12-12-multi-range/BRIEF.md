# 複数の範囲の選択(1.19.0 の候補)の実アプリ点検 — 共通の手順

以下 `$D` = `/tmp/dogfood-mr`。

## 目的

まだ公開していない 1.19.0 の候補(pack した tarball)を、**実際の利用者として**使って現実的なアプリを作り、実ブラウザで操作して、不具合・ドキュメントとの食い違い・使いにくさ・型の問題を見つける。新しい機能は 1 つ:

- **複数の範囲**(`multiRangeSelection`。既定は `false`): `Ctrl`(Mac は `⌘`)を押しながらセル・行番号・列見出し・列のグループの見出しを押す(引く)と、今の範囲を残したまま範囲を足せる(Excel と同じ)。`enableRangeSelection` の表だけ・範囲は 100 まで・Mac の `Ctrl+クリック` は右クリック・タッチでは足せない。
  - 見た目: 最後の範囲は今の枠、前に足した範囲は 1px の枠(`.ssg-selection-overlay--extra`)、重なりは塗りを重ねて濃く。アクティブセルとフィルハンドルは最後の範囲。範囲のセルに `aria-selected="true"`。
  - すべての範囲に効く: `Delete`・1 つのセルをコピーした貼り付け(`pasteFillsSelection={false}` と切り取りの貼り付けは案内だけ)・`Ctrl+Enter`(`excelShortcuts`)・右クリックの「内容を消す」(元に戻す 1 回)・選択範囲の集計と下部バーの数(重なりは 1 回)・検索と置換の「選んだ範囲だけ」・右クリックの標準の項目(範囲の中で開いたとき。行の削除は範囲にかかる行、行の挿入は押せない形)・`getSelectedRows()`・AI の道具の `read_selection` / `get_view`(`ranges`)・`getExportData({ scope: 'selection', rangeIndex })`。
  - 最後の範囲だけ: フィルハンドル・`Ctrl+D` / `Ctrl+R`・`Shift` での広げ方(`Shift`+クリック / 矢印 / `Shift+Space` / `Ctrl+Space`)・ハンドルの `getSelection()`・`onStateChange` の `selection`。
  - コピー: 範囲の行がすべてそろう(または列がすべてそろう)ときだけ表の並びの順につなぐ(重なる・同じ範囲 2 つはつながない)。つなげないとき・切り取り・2 つ以上のセルの貼り付けはアクティブセルの下に案内を出して何もしない。
  - 外れ方: 普通のクリック・矢印・`Tab`・`Ctrl+A`・ページ替えで外れる。並べ替え・絞り込み・列の移動や隠し方・`rows` の差し替え(範囲の端の行が変わったとき)では最後の範囲だけ残る。`Esc` ですべて外す。元に戻す / やり直すは範囲も戻す。
  - 下部バー: 「範囲 B3:D5, F2:F8, A10 ほか 2」と和の数。自前のバーは `slotContext.selectionRanges`。
  - ハンドル: `getSelectionRanges()` / `selectRanges(ranges, options?)`。`/lite` では `multiRangeSelectionFeature`(`standardFeatures` に入っていない)。
  - 入力行(`newRow`)の手前で足した範囲を切る。ページ送りの表は今のページの中だけ。

ガイドは `$D/docs/website-docs/guides/multi-range-selection.mdx`(英語は `.en.mdx`)、ほかに `guides/keyboard.mdx` / `guides/copy-paste*.mdx`(あれば)/ `guides/find.mdx` / `guides/context-menu.mdx` / `guides/testing.mdx` / `guides/ai-agent*.mdx` / `guides/lite*.mdx`。API リファレンスは `$D/docs/API_REFERENCE.md` の「複数の範囲(`multiRangeSelection`)」と props / ハンドル / 文言 / CSS の表(英語は `API_REFERENCE.en.md`)。変更履歴は `$D/docs/CHANGELOG.md` の「## 未リリース」。

この機能は選択の状態(reducer)・ポインタ(`Ctrl` / `⌘`)・クリップボード・`Delete`・下部バー・集計・右クリック・検索に手を入れているので、**`multiRangeSelection` を書かない表が前の版(公開版 1.18.0)とまったく同じに動くこと**も大事な点検の対象(とくに MR6。`Ctrl` を押しながらのクリックやドラッグの動きも含む)。

## 入れ方

- tarball: `$D/pack/ishibashi0112-spreadsheet-grid-core-1.18.0.tgz` / `ishibashi0112-spreadsheet-grid-1.18.0.tgz`(React 版)/ `ishibashi0112-spreadsheet-grid-solid-1.18.0.tgz`(Solid 版)。**版の表記は 1.18.0 のままだが、中身は 1.19.0 の候補**(npm の公開版 1.18.0 とは別物)。
- npm を使う。`package.json` の dependencies に `"@ishibashi0112/spreadsheet-grid": "file:<React 版の tarball の絶対パス>"`(Solid は Solid 版)と `"@ishibashi0112/spreadsheet-grid-core": "file:<core の tarball の絶対パス>"` を書き、さらに
  `"overrides": { "@ishibashi0112/spreadsheet-grid-core": "$@ishibashi0112/spreadsheet-grid-core" }` を書いてから `npm install`(React 版 / Solid 版が依存する core も tarball にそろえるため)。
- 入った後に `grep -l multiRangeSelectionFeature node_modules/@ishibashi0112/spreadsheet-grid*/dist/*.d.ts` で新しい版が入ったことを確かめる。
- 比べるとき(回帰かどうかの切り分け)の公開版: `npm install @ishibashi0112/spreadsheet-grid@1.18.0`(Solid は `@ishibashi0112/spreadsheet-grid-solid@1.18.0`)を別のディレクトリに。tarball と同じ版の表記なので、npm のキャッシュで取り違えないよう、公開版のディレクトリでは `grep -l multiRangeSelectionFeature ...` が**何も出さない**ことを確かめる。

## ルール

1. 作業場所は `$D/<アプリID>/` だけ。ほかの場所に書かない。あなたはサブエージェント。さらにエージェントを起動しない。
2. **リポジトリ `/home/user/spreadsheet-grid` と `/home/user/datasheet-grid` は読まない・使わない**(packages / audit / docs / examples / website すべて)。使ってよいのは利用者が見られるものだけ:
   - `node_modules/@ishibashi0112/spreadsheet-grid*/` の `README.md` / `API_REFERENCE.md` / `skills/`、core の `README.md`(写しが `$D/docs/` にもある)
   - ドキュメントサイトの写し `$D/docs/website-docs/`(MDX。サイトはコンテナから開けない)、`$D/docs/CHANGELOG.md`、`$D/docs/SOLID_CHANGELOG.md`、GitHub のサンプル `$D/docs/examples/`
   - `dist/` の中身は、不具合を体験した後に原因を切り分けるときだけ読んでよい(利用者もできるので)
3. 現実のアプリらしく作る: 題材に合うデータ(生成でよい。日本語の名前を含める)を使い、普通の開発者が書く書き方で書く。行の取得と保存は擬似のサーバー(ブラウザ内。遅延と失敗を入れる)。まずドキュメントを読んで書き、詰まったらドキュメントのどこで迷ったかを記録する。
4. 実ブラウザで確かめる: Playwright の Chromium(`require('playwright')` はどこからでも使え、`chromium.launch()` は引数不要。`playwright install` はしない)。スクリプトはアプリのディレクトリに置く。
   - 実際の入力で操作する(`page.mouse` / `page.keyboard` / `page.touchscreen`)。`Ctrl` + クリックは `page.keyboard.down('Control')` → `page.mouse.click(x, y)` → `page.keyboard.up('Control')`(Playwright の `mouse.click` は修飾キーを取らない)。`Ctrl` + ドラッグも同じく `down` / `move` / `up` を包む。Mac(`⌘`)は `userAgent` を macOS の Chrome にし、`navigator.platform` / `navigator.userAgentData.platform` も Mac に見えるようにして `Meta` で。クリップボードは `context.grantPermissions(['clipboard-read', 'clipboard-write'])` で本物を使う。
   - **範囲の足し方を混ぜる**: セル・ドラッグ・行番号・列見出し・選んだ所の上・`Shift` で最後の範囲を広げる・スクロールの先・固定列の上・横に流した先。足した後に、**画面の枠・下部バーの番地と数・`getSelectionRanges()`・`aria-selected` が同じ範囲を指しているか**を毎回照らし合わせる。
   - 範囲を足した後の操作(`Delete`・貼り付け・コピー・`Ctrl+Enter`・右クリック・検索の「選んだ範囲だけ」・フィルハンドル・元に戻す / やり直す)のたびに、`onRowsChange` に届いた行・`getState()`・クリップボードの中身と、自分で計算した期待値を照らし合わせる(**見えている範囲と実際に書き換わったセルが同じか**が一番大事。範囲の外のセルを書き換えていないか)。
   - `page.on('console')` と `page.on('pageerror')` を必ず集め、出た警告・エラーを記録する。
   - React は `StrictMode` を有効にする。
   - dev と本番ビルド(`vite build` + `vite preview`、Next.js は `next build` + `next start`)の両方で、少なくとも主要な操作を一度は確かめる。
   - スクリーンショットは `deviceScaleFactor: 1`(見た目を細かく見るときは 2)で撮り、Read で開いて自分の目で見た目を確かめる(足した範囲の細い枠・重なりの濃さ・最後の範囲の枠・アクティブセル・固定列をまたぐ範囲・ダーク・案内の位置・狭い画面)。
5. ポートは指定のものだけ。終わったら自分が起動したサーバーとブラウザを PID で止める(`pkill -f` は使わない。ほかのエージェントも同じマシンで動いている)。長く動くサーバーは Bash の `run_in_background` で起動する。
6. 不具合と書く前に: ドキュメントでその使い方が正しいか確かめ、**最小の構成で再現し直す**(できれば 1 ファイルの最小アプリ)。自分のアプリの誤りなら所見にしない(ドキュメントが誤解を招いたならドキュメントの所見にする)。
7. 新しい機能と関係なさそうな不具合は、公開版 1.18.0 でも起きるかを確かめて「回帰」/「1.18.0 から」を書く。**`multiRangeSelection` を書かない表で 1.18.0 と違う動きを見つけたら、それは高い重要度の回帰として扱う。**
8. ライブラリの dist を書き換えない。回避策が見つかれば書く。
9. マシンは 4 CPU を 6 本の点検で分け合っている。時間の数値は参考値。重さの所見は本番ビルドで 2 回以上測ってから書く。

## 報告(最後のメッセージの本文として返す。ファイルには書かない)

日本語で、次の順に:

1. **作ったもの**: 構成(ツール・版・UI ライブラリ)、使った機能、画面の概要、複数の範囲の使い方。
2. **確かめた操作**: 実際に試した操作の一覧(**問題が無かった範囲も**書く。後で「どこまで見たか」を報告するため)。
3. **所見**: ID は `<アプリID>-NN`(例 `MR1-01`)。各所見に:
   - 重要度: **高** = データが壊れる・失われる / 範囲の外のセルを書き換える・消す / 見えている範囲と効いた範囲が違う / 例外で落ちる / よくある構成で機能が使えない(回避策なし)/ `multiRangeSelection` を書かない表の回帰。**中** = 現実的な場面で明らかに困る(回避策あり)/ ドキュメントのとおりに書いて動かない。**低** = 細かい見た目・使いにくさ・ドキュメントの不足。
   - 種類: 不具合 / ドキュメント / 使いにくさ / 型
   - 回帰か(新しい機能で新しく起きる / 1.18.0 から / 確かめていない)
   - 題名、再現手順(最小)、期待 / 実際、証拠(コンソールの文言・計測値・スクショのパス・最小再現のファイルのパス)、dev / 本番のどちらで、確度(確実 / 未確定)
4. **使ってみて**: 書きやすかったか、ドキュメントで迷った所、ほかの表(Excel の Ctrl + クリック・Google スプレッドシート・AG Grid の `enableRangeSelection` の複数の範囲・Handsontable の `selectionMode: 'multiple'`)を知っている人が期待しそうで無かった動き(無くてよいかの意見も)。
5. **要望**(あれば短く)。

---

# アプリごとの内容

各アプリは「必ず試すこと」を中心に、題材の利用者が実際にやりそうな操作を自分で考えて足すこと。機能を単独で試すより、**組み合わせ**と**普段の作業の流れ**を重視する。

## MR1. 経費の精算表(Mantine・保存と変更の追跡)(ポート 5791)

- 構成: Vite + React 19 + TypeScript + **Mantine v8**(グリッドのテーマ `themes/mantine.css`)、npm。日本語(既定)。全部入りの `SpreadsheetGrid`。
- 経費 5,000 行(申請番号(左に固定)/ 申請者 / 部署(select)/ 日付(date)/ 科目(select)/ 金額(number)/ 税区分(select)/ 承認(checkbox)/ 備考(右に固定))。`multiRangeSelection`・`trackChanges`(保存ボタンで擬似のサーバー(遅延 300〜800ms・10 回に 1 回失敗)へ送り `markChangesSaved`)・`enableContextMenu="standard"`・`fillHandle`・`excelShortcuts`・`enableColumnFilter`・`enableSorting`・`canEditCell`(承認済みの行は金額を書けない)・`validate`(金額は 0 以上)。Mantine の `Modal` の中にもう 1 つ小さな表を置き、そこでも範囲を足す。
- 必ず試すこと: 離れた範囲を足して `Delete` → 範囲の外を消していないか・書けないセルを飛ばすか・元に戻す 1 回 / やり直す、1 つのセルの値を足した範囲すべてへ貼る(`validate` の reject と `canEditCell` を混ぜる)、`Ctrl+Enter` で足した範囲へ同じ値、離れた金額の範囲の合計(下部バーの集計)と自分で足した値、コピーのつながる / つながらない場合の案内、右クリックの標準の項目(範囲の中 / 外)、並べ替え・絞り込み・保存の後の範囲、変更の追跡の印と範囲、ダイアログの中の表、ダーク(Mantine の color scheme)。

## MR2. 英語の在庫照会(Next.js + `/lite` + Mac + スマホの幅)(ポート 3792)

- 構成: **Next.js 16 App Router(Turbopack)** + React 19 + TypeScript + Tailwind v4 + グリッドのテーマ `themes/shadcn.css`、npm。**英語**(`@ishibashi0112/spreadsheet-grid/locales/en` の `localeTextEn`)。グリッドは **`@ishibashi0112/spreadsheet-grid/lite`** の `createSpreadsheetGrid`(`standardFeatures` + 必要な部品を自分で足す)。
- 在庫 8,000 行(SKU / product / warehouse(select)/ on hand(number)/ reserved(number)/ updated at(date)/ status(select))。
- 必ず試すこと: まず部品を入れずに `multiRangeSelection` を書いたときの開発時の警告の分かりやすさと代わりの動き(`Ctrl`+クリック・`selectRanges`)→ `multiRangeSelectionFeature` を足して動くこと、ビルドした JS の gzip の大きさ(部品の有無)をドキュメントの数字と比べる、英語の文言(下部バーの「+N more」・コピーできない案内)、**Mac**(`⌘`+クリックで足す・`Ctrl`+クリックは右クリック = 範囲を変えない・`⌘+C`)、狭い幅(390px)とタッチ(`hasTouch` + `isMobile`。タッチでは足せない・長押しの右クリック)で案内やバーが画面に収まるか、サーバーコンポーネントから渡す初期の props、本番ビルド。

## MR3. 大きな明細(組み合わせ・React 18・キーボードと読み上げ)(ポート 5793)

- 構成: Vite + **React 18.3.1 + @types/react 18** + TypeScript + **Tailwind CSS v4**(グリッドの CSS はドキュメントの Tailwind v4 の書き方で)、npm。日本語。全部入りの `SpreadsheetGrid`。
- 取引明細 200,000 行(日付 / 部門 / 勘定科目 / 摘要 / 金額 / 担当 / 状態)。`multiRangeSelection`。切り替えで: ページ送り(`pagination`)/ 行グループ(`rowGroup` + `aggFunc`)/ ツリーデータ / 入力行(`newRow`)/ セルの結合(`spanRows`)/ 見出しのフィルター欄(`headerFilters`)/ 列のグループ(`columnGroups`)/ 固定行と合計行 / 固定列 / `readOnly` / `loading` / ラベル行。
- 必ず試すこと: 組み合わせごとに範囲の足し方・枠・下部バーの数・`Delete`・コピーがドキュメントのとおりか(とくにグループ行を含む範囲・ツリーの閉じた親・入力行をまたぐ範囲・結合したセルにかかる範囲・ページを替えたとき・列のグループの見出しの `Ctrl`+クリック)、20 万行で列の範囲をいくつか足したときの下部バーの数と集計と `Delete` の時間(本番ビルドで 2 回以上)、100 を超えて足したとき、**キーボードだけ**で(範囲を足すキーは無いことを確かめた上で)`Shift`+矢印・`Shift+Space`・`Ctrl+A`・`Esc` の動き、読み上げ(`aria-selected` / `aria-multiselectable`)、axe-core(npm の `axe-core` をページへ入れて)、強制カラー(`page.emulateMedia({ forcedColors: 'active' })`)で足した範囲の枠が見えるか。

## MR4. serverSide の顧客台帳と AI の道具・検索と置換(ポート 5794)

- 構成: Vite + React 19 + TypeScript、npm。日本語。全部入りの `SpreadsheetGrid` + **`/ai` の `useGridAgentTools`**(読む / 書く道具を許す。AI は呼ばず、道具の関数を自分で呼ぶテストのページ)。
- 顧客 100,000 件を serverSide(`dataSource` + `updateRows`)で。ブラウザ内の擬似サーバーは遅延 300〜800ms、10 回に 1 回失敗。`serverSideRefetch` を `'keep'` と既定で切り替え。別のタブで clientSide の 3,000 行の表(`find={{ replace: true }}`・`copyFormat="rich"`・`copyHeaders`)。
- 必ず試すこと: serverSide で範囲を足して `Delete` / 貼り付け → `updateRows` に届く行とセル(範囲の外が入っていないか)・保存の失敗で戻ったときの値と範囲、未ロードの行を含む範囲、取り直しの間の範囲、AI の道具の `read_selection`(`ranges`・セルの上限と `truncated`)と `get_view` の `ranges`、`getExportData({ scope: 'selection' })` と `rangeIndex`、`getSelectedRows()`、clientSide の表で検索と置換の「選んだ範囲だけ」(範囲を足してから開く・開いた後に範囲を変える・すべて置換)、書式つきのコピー(`copyFormat="rich"` と `copyHeaders` でつないだ範囲)。

## MR5. シフトの割り当て表(Solid 版)(ポート 5795)

- 構成: Vite 8 + **Solid 2.0** + `@solidjs/vite-plugin` 3 + TypeScript、npm。日本語。全部入りの `SpreadsheetGrid`(Solid 版の README とサンプル `$D/docs/examples/solid` のとおり)。
- シフト 20,000 行(日付 / 店舗(select)/ 担当 / 時間帯(select)/ 時間(number)/ メモ)と、横に長い表(1 か月 31 日 × 担当)。`multiRangeSelection`・`createRow`・`fillHandle`。行は `createStore` で持つ版と signal の配列で持つ版の両方。
- 必ず試すこと: MR1 と同じ流れ(足す・`Delete`・貼る・コピー・元に戻す)、横に長い表で離れた日の列を `Ctrl`+列見出しで足して塗る(1 つのセルの貼り付け)、横と縦に流した先での足し方と枠、`<Show>` で表を出し入れした後、store の行と signal の行で同じ動きか(`Delete` / 貼り付けの後の `Ctrl+Z`)、ハンドルの `ref` の `getSelectionRanges` / `selectRanges`、自前の下部バー(`renderBottomBar` の `slotContext.selectionRanges`)、同じ tarball の React 版の同じ表と見た目と動きが同じか、開発時の Solid の診断(コンソール)、本番ビルド。

## MR6. 1.18.0 からの上げ(回帰)と Vitest のテスト(ポート 5796)

- 構成: Vite + React 19 + TypeScript、npm。日本語。
- まず **公開版 1.18.0** で、1.18.0 までのやり方のアプリを作る(`multiRangeSelection` を書かない): 範囲の選択(セル・ドラッグ・`Shift`・行番号・列見出し・**`Ctrl` / `⌘` を押しながらのクリックとドラッグ**)、コピー / 切り取り / 貼り付け / `Delete`、下部バー、選択範囲の集計、フィルハンドル、`enableContextMenu="standard"`、検索と置換、`trackChanges`、エクスポート、`onStateChange` / `onCellClick` / `onActiveCellChange`、行選択、ページ送り。操作の一覧を Playwright で記録(DOM・コールバックの順番・クリップボード・`getSelection()`・スクリーンショット)。
- 次に同じアプリの依存を tarball(1.19.0 の候補)に替えて、**同じ操作で同じ結果か**を比べる(違いはすべて記録する。`multiRangeSelection` を書かない表での違いは高い重要度)。
- その後、同じアプリに `multiRangeSelection` を足し、ドキュメント(ガイド `guides/testing.mdx` と複数の範囲のガイド)のとおりに Vitest(jsdom + user-event)で複数の範囲のテストを書く(`{Control>}` を押しながらのクリック・`getSelectionRanges()`・`Delete`・貼り付け・下部バーの文字・`aria-selected`)。テストが書きにくい所はドキュメントの所見にする。型(`selectRanges` の引数・`GridSelection` の配列・`slotContext.selectionRanges`)の書き心地も。本番ビルド。
