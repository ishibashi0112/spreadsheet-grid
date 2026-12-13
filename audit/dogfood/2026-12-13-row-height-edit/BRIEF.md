# 行ごとの高さと行単位の編集(1.20.0 の候補)の実アプリ点検 — 共通の手順

以下 `$D` = `/tmp/dogfood-rh`。

## 目的

まだ公開していない 1.20.0 の候補(pack した tarball)を、**実際の利用者として**使って現実的なアプリを作り、実ブラウザで操作して、不具合・ドキュメントとの食い違い・使いにくさ・型の問題を見つける。新しい機能は 2 つ:

- **行ごとの高さ**(`getRowHeight={(row, ctx) => number | undefined}`。`ctx` は `{ rowIndex, rowKey, pinned? }`。`undefined` / `null` / 0 以下は `rowHeight`)。
  - **行の数に上限が無い**のが一番の売り: 高さの合計がブラウザの要素の高さの上限(15,000,000px。Firefox は 8,000,000px)を超える表も、高さのそろった 100 万行の表と同じように「縮めて写す」(見えている行の位置・キー操作・`scrollToRow` / `revealRow` / 検索の移動はずれない)。画面より上の行の高さが変わっても見ている行は動かない。
  - 高さは `rows` か関数が変わったときに引き直す(同じ行のオブジェクトは呼び直さない)。グループ行・ラベル行・合計行・入力行は今の高さ。固定行(`pinnedTopRows` / `pinnedBottomRows`)にも使う(`ctx.pinned` が `'top'` / `'bottom'`)。`autoHeight` の列と一緒なら関数の値を下限に伸びる。背の高い行の縦の揃えは `verticalAlign`。
  - 列の `wrapText: true` でその列の文字を改行と幅で折り返し、セルの高さで切る(入りきらない最後の行は「…」。行の高さは測らない)。公開の CSS `.ssg-body-cell--wrap`。
  - 変わったこと: 展開行(`detailRow`)は全高が上限を超える表でも帯を描きトグルも出す(1.19.0 までは出さず開発時に警告)。ラベル行の `labelRow.height` も上限を超える表で指定の高さのまま。
  - 型 `GridRowHeightContext`、`/lite` の `rowHeightsFeature`(`standardFeatures` には入っていない。`wrapText` は本体)。
- **行単位の編集**(`editMode="row"`。既定は `'cell'` = 今までどおり)。1 つの行の欄をまとめて直し、保存か取消でまとめて決める。
  - 始め方はセル単位と同じ(ダブルクリック・`F2`・打ち始め)。`Tab` / `Shift+Tab` で欄を移る(編集できない欄は飛ばす)。`Enter` か行の下に浮かぶ帯の「保存」で保存、`Esc`(**エディタの中でも行の直しをすべて捨てる**)か「取消」で取消。最後の欄の `Tab` は「保存」→「取消」→ 最初の欄。ほかの行・表の外を押したときも保存し、通らなければ行に留まる(最初のエラーの欄が開く)。
  - 帯は行の下・右寄せ(表の下の方では行の上)、`role="group"`、スクロールで行に付いていき、行が見えなくなると隠れる。
  - 保存するまで `rows` は変えない。保存は `onRowsChange` 1 回・元に戻す 1 回(serverSide は `updateRows` 1 回)。値が変わっていなければ書かない。直した欄だけを重ねるので、編集の間に外から変わった欄は外の値のまま。
  - `validateRow(row)` が「列のキー → 文」か文字(行の全体のエラー)を返すと保存せず、帯にメッセージ(押すとその欄へ)、欄に赤い枠(`.ssg-body-cell--row-edit-error`・`aria-invalid`・ツールチップ)。列の `validate`(`validationMode: 'reject'`)も保存のときに見る。保存できなかった後は打っている途中の値で見直す(直ればすぐ消える)。
  - `validateRow` は**セル単位の表でも**、貼り付け・`Delete`・フィルハンドル・置換・Excel のキー・`setCellValues`・セルの確定で見る。書いて新しくエラーが出る行は書かず、セルの近くに案内(`setCellValues` は `skipped` の `'invalid'`、セルの確定はエディタを開いたまま)。
  - エディタの中で Excel の 1 行(タブ区切り)を貼ると右の欄へ分けて入れる。編集中の行への貼り付け・`Delete`・`setCellValues` はその行の下書きへ。編集中の `Ctrl+Z` は行の編集を取り消し、保存した後の `Ctrl+Z` は行ごと戻す。
  - 編集中の行が並べ替え・絞り込み・`rows` の差し替えで見えなくなったら、保存していない直しを取り消して案内(`onRowEditStop` は `'cancel'`)。`rowKeyGetter` の無い表では行のオブジェクトで行を追う。
  - props `onRowEditStart` / `onRowEditStop`(`reason` は `'save'` / `'cancel'`、`changed`)、ハンドルの `stopRowEdit({ cancel? })`(自前の保存のボタンの前に呼ぶ)、型 `GridEditMode` / `GridRowValidationResult` / `GridRowEditParams` / `GridRowEditStopParams` / `GridStopRowEditOptions`、公開の CSS `.ssg-body-row--row-editing` / `.ssg-row-edit-strip` / `[data-ssg-row-edit-strip]` / `[data-ssg-row-edit-button]`、文言 `rowEditSave` ほか、`/lite` の `rowEditFeature`(`standardFeatures` には入っていない。無い構成で `editMode="row"` を渡すとセル単位のままで開発時に 1 回警告)。

ガイドは `$D/docs/website-docs/guides/row-height.mdx` と `guides/row-editing.mdx`(英語は `.en.mdx`)。ほかに `guides/editing.mdx` / `guides/keyboard.mdx` / `guides/large-data.mdx` / `guides/detail-row.mdx` / `guides/label-rows.mdx` / `guides/change-tracking.mdx` / `guides/ssrm*.mdx` / `guides/testing.mdx` / `guides/lite.mdx` / `guides/ai-agent.mdx`。API リファレンスは `$D/docs/API_REFERENCE.md`(英語は `API_REFERENCE.en.md`)の props / 列 / ハンドル / 文言 / CSS の表と「行ごとの高さ」「行単位の編集」の節。変更履歴は `$D/docs/CHANGELOG.md` の「## 未リリース」。

この 2 つは縦の位置の計算(スクロール・行の配置・キー操作・展開行・ラベル行)と編集(確定・貼り付け・`Delete`・元に戻す・保存)の土台に手を入れているので、**`getRowHeight` / `editMode` / `validateRow` を書かない表が前の版(公開版 1.19.0)とまったく同じに動くこと**も大事な点検の対象(とくに RH6)。

## 入れ方

- tarball: `$D/pack/ishibashi0112-spreadsheet-grid-core-1.19.0.tgz` / `ishibashi0112-spreadsheet-grid-1.19.0.tgz`(React 版)/ `ishibashi0112-spreadsheet-grid-solid-1.19.0.tgz`(Solid 版)。**版の表記は 1.19.0 のままだが、中身は 1.20.0 の候補**(npm の公開版 1.19.0 とは別物)。
- npm を使う。`package.json` の dependencies に `"@ishibashi0112/spreadsheet-grid": "file:<React 版の tarball の絶対パス>"`(Solid は Solid 版)と `"@ishibashi0112/spreadsheet-grid-core": "file:<core の tarball の絶対パス>"` を書き、さらに
  `"overrides": { "@ishibashi0112/spreadsheet-grid-core": "$@ishibashi0112/spreadsheet-grid-core" }` を書いてから `npm install`(React 版 / Solid 版が依存する core も tarball にそろえるため)。
- 入った後に `grep -l rowEditFeature node_modules/@ishibashi0112/spreadsheet-grid*/dist/*.d.ts` で新しい版が入ったことを確かめる。
- 比べるとき(回帰かどうかの切り分け)の公開版: `npm install @ishibashi0112/spreadsheet-grid@1.19.0`(Solid は `@ishibashi0112/spreadsheet-grid-solid@1.19.0`)を別のディレクトリに。tarball と同じ版の表記なので、npm のキャッシュで取り違えないよう、公開版のディレクトリでは `grep -l rowEditFeature ...` が**何も出さない**ことを確かめる。

## ルール

1. 作業場所は `$D/<アプリID>/` だけ。ほかの場所に書かない。あなたはサブエージェント。さらにエージェントを起動しない。
2. **リポジトリ `/home/user/spreadsheet-grid` と `/home/user/datasheet-grid` は読まない・使わない**(packages / audit / docs / examples / website すべて)。使ってよいのは利用者が見られるものだけ:
   - `node_modules/@ishibashi0112/spreadsheet-grid*/` の `README.md` / `API_REFERENCE.md` / `skills/`、core の `README.md`(写しが `$D/docs/` にもある)
   - ドキュメントサイトの写し `$D/docs/website-docs/`(MDX。サイトはコンテナから開けない)、`$D/docs/CHANGELOG.md`、`$D/docs/SOLID_CHANGELOG.md`、GitHub のサンプル `$D/docs/examples/`
   - `dist/` の中身は、不具合を体験した後に原因を切り分けるときだけ読んでよい(利用者もできるので)
3. 現実のアプリらしく作る: 題材に合うデータ(生成でよい。日本語の名前を含める)を使い、普通の開発者が書く書き方で書く。行の取得と保存は擬似のサーバー(ブラウザ内。遅延と失敗を入れる)。まずドキュメントを読んで書き、詰まったらドキュメントのどこで迷ったかを記録する。
4. 実ブラウザで確かめる: Playwright の Chromium(`require('playwright')` はどこからでも使え、`chromium.launch()` は引数不要。`playwright install` はしない)。スクリプトはアプリのディレクトリに置く。
   - 実際の入力で操作する(`page.mouse` / `page.keyboard` / `page.touchscreen`)。`locator.fill()` だけに頼らず、`page.keyboard.type()` で 1 文字ずつ打つ場面も入れる(打った文字が欄に残るか)。日本語の入力は CDP の `Input.imeSetComposition` / `Input.insertText` で変換中を作る(変換中の `Enter` で保存しないか)。クリップボードは `context.grantPermissions(['clipboard-read', 'clipboard-write'])` で本物を使う。
   - **行ごとの高さ**: 行の矩形(`.ssg-body-row[data-row-index]` の `getBoundingClientRect()`)を毎回読み、関数の値どおりの高さか・隣の行と隙間も重なりも無いか・見出しや固定行と重ならないかを照らし合わせる。スクロール(ホイール・スクロールバーのつまみを引く・`PageDown` を続けて押す・`Ctrl+End` / `Ctrl+Home`・`scrollToRow` / `revealRow`・検索の次へ)の後に、アクティブセルの行が画面の中に全部見えているか・見えている行の番号(`aria-rowindex`)が連続しているかを確かめる。
   - **行単位の編集**: 操作のたびに `onRowsChange` / `onRowEditStart` / `onRowEditStop` に届いた引数と回数、`rows`(自分の state)、画面のセル、帯の位置と文字、`document.activeElement` を記録し、自分で計算した期待値と照らし合わせる(**保存するまで rows が変わらないか・保存で 1 回だけ・ほかの行や範囲の外を書き換えていないか**が一番大事)。
   - `page.on('console')` と `page.on('pageerror')` を必ず集め、出た警告・エラーを記録する。
   - React は `StrictMode` を有効にする。
   - dev と本番ビルド(`vite build` + `vite preview`、Next.js は `next build` + `next start`)の両方で、少なくとも主要な操作を一度は確かめる。
   - スクリーンショットは `deviceScaleFactor: 1`(見た目を細かく見るときは 2)で撮り、Read で開いて自分の目で見た目を確かめる(背の高い行の文字の揃え・折り返し・帯の位置と重なり・エラーの赤い枠・ダーク・狭い画面・固定列をまたぐ帯)。
5. ポートは指定のものだけ。終わったら自分が起動したサーバーとブラウザを PID で止める(`pkill -f` は使わない。ほかのエージェントも同じマシンで動いている)。長く動くサーバーは Bash の `run_in_background` で起動する。
6. 不具合と書く前に: ドキュメントでその使い方が正しいか確かめ、**最小の構成で再現し直す**(できれば 1 ファイルの最小アプリ)。自分のアプリの誤りなら所見にしない(ドキュメントが誤解を招いたならドキュメントの所見にする)。
7. 新しい機能と関係なさそうな不具合は、公開版 1.19.0 でも起きるかを確かめて「回帰」/「1.19.0 から」を書く。**`getRowHeight` / `editMode` / `validateRow` を書かない表で 1.19.0 と違う動きを見つけたら、それは高い重要度の回帰として扱う。**
8. ライブラリの dist を書き換えない。回避策が見つかれば書く。
9. マシンは 4 CPU を 6 本の点検で分け合っている。時間の数値は参考値。重さの所見は本番ビルドで 2 回以上測ってから書く。

## 報告(最後のメッセージの本文として返す。ファイルには書かない)

日本語で、次の順に:

1. **作ったもの**: 構成(ツール・版・UI ライブラリ)、使った機能、画面の概要、行ごとの高さと行単位の編集の使い方。
2. **確かめた操作**: 実際に試した操作の一覧(**問題が無かった範囲も**書く。後で「どこまで見たか」を報告するため)。
3. **所見**: ID は `<アプリID>-NN`(例 `RH1-01`)。各所見に:
   - 重要度: **高** = データが壊れる・失われる / 保存していない直しが rows に入る・保存した直しが消える / ほかの行を書き換える / 見えている行と操作の効く行が違う(スクロールの位置のずれを含む)/ 例外で落ちる / よくある構成で機能が使えない(回避策なし)/ 新しい props を書かない表の回帰。**中** = 現実的な場面で明らかに困る(回避策あり)/ ドキュメントのとおりに書いて動かない。**低** = 細かい見た目・使いにくさ・ドキュメントの不足。
   - 種類: 不具合 / ドキュメント / 使いにくさ / 型
   - 回帰か(新しい機能で新しく起きる / 1.19.0 から / 確かめていない)
   - 題名、再現手順(最小)、期待 / 実際、証拠(コンソールの文言・計測値・スクショのパス・最小再現のファイルのパス)、dev / 本番のどちらで、確度(確実 / 未確定)
4. **使ってみて**: 書きやすかったか、ドキュメントで迷った所、ほかの表(AG Grid の `getRowHeight` / `editType: 'fullRow'`・MUI X の `getRowHeight` / `editMode="row"`・Handsontable)を知っている人が期待しそうで無かった動き(無くてよいかの意見も)。
5. **要望**(あれば短く)。

---

# アプリごとの内容

各アプリは「必ず試すこと」を中心に、題材の利用者が実際にやりそうな操作を自分で考えて足すこと。機能を単独で試すより、**組み合わせ**と**普段の作業の流れ**を重視する。

## RH1. 受注の入力表(Mantine・行の編集・保存と変更の追跡)(ポート 5801)

- 構成: Vite + React 19 + TypeScript + **Mantine v8**(グリッドのテーマ `themes/mantine.css`)、npm。日本語(既定)。全部入りの `SpreadsheetGrid`。
- 受注 3,000 行(受注番号(左に固定)/ 顧客 / 担当(select・検索つき)/ 受注日(date)/ 納期(date)/ 数量(number)/ 単価(number)/ 金額(計算列)/ 状態(select)/ 確定(checkbox)/ 備考(複数行・`wrapText`・右に固定))。`editMode="row"`・`validateRow`(顧客は必須・納期は受注日より後・数量 × 単価の上限・行の全体のエラー「確定済みの行は数量を 0 にできません」のような文字)・`onRowEditStart` / `onRowEditStop`・`trackChanges`(保存ボタンで擬似のサーバー(遅延 300〜800ms・10 回に 1 回失敗)へ送り `markChangesSaved`。**保存ボタンの前に `stopRowEdit()`**)・`getRowHeight`(備考が長い行は 72px、確定の行は 44px)・`enableContextMenu="standard"`・`fillHandle`・`excelShortcuts`・`canEditCell`(確定の行は数量と単価を書けない)・列の `validate`(数量は 0 以上・`validationMode: 'reject'`)。Mantine の `Modal` の中にもう 1 つ小さな表(行の編集)を置く。
- 必ず試すこと: 行の編集の流れ一式(打ち始め / `F2` / ダブルクリックで始める → `Tab` で欄を移る(書けない欄を飛ばす)→ `Enter` / 帯の「保存」/ ほかの行を押す / 表の外(Mantine のボタン・入力欄)を押して保存 → `onRowsChange` 1 回 → `Ctrl+Z` で行ごと戻る / `Ctrl+Y`)、`Esc` と「取消」、検査のエラー(帯のメッセージを押すとその欄・赤い枠・直すとすぐ消える・通らないままほかの行や外を押す)、保存できない行で自前の保存ボタンを押したとき(`stopRowEdit()` の戻り値)、編集中の並べ替え・絞り込み(案内と `'cancel'`)、セル単位の表(切り替え)での `validateRow` とまとめて書く操作(貼り付け・`Delete`・フィルハンドル・`Ctrl+D`・右クリックの「内容を消す」)の案内、変更の追跡の印(保存したときだけ付くか)、背の高い行の帯とエディタの位置、ダイアログの中の表の帯(`Esc` でダイアログが閉じないか)、ダーク(Mantine の color scheme)。

## RH2. 英語の作業日報(Next.js + `/lite` + Mac + スマホの幅)(ポート 3802)

- 構成: **Next.js 16 App Router(Turbopack)** + React 19 + TypeScript + Tailwind v4 + グリッドのテーマ `themes/shadcn.css`、npm。**英語**(`@ishibashi0112/spreadsheet-grid/locales/en` の `localeTextEn`)。グリッドは **`@ishibashi0112/spreadsheet-grid/lite`** の `createSpreadsheetGrid`(`standardFeatures` + 必要な部品を自分で足す)。
- 作業日報 5,000 行(date / member / project(select)/ hours(number)/ summary(長い文。`wrapText`)/ status(select))。`getRowHeight`(summary の長さで 36 / 56 / 80px)。`editMode="row"` + `validateRow`。
- 必ず試すこと: まず部品を入れずに `getRowHeight` / `editMode="row"` / `validateRow` を書いたときの開発時の警告の分かりやすさと代わりの動き → `rowHeightsFeature` / `rowEditFeature` を足して動くこと(`validateRow` だけのときにどの部品が要るかもドキュメントと照らす)、ビルドした JS の gzip の大きさ(部品の有無)をドキュメントの数字と比べる、英語の文言(帯の Save / Cancel・エラー・案内)、**Mac**(`userAgent` を macOS の Chrome にし `navigator.platform` も Mac に。`⌘+Z` / `⌘+Enter` など)、狭い幅(390px)とタッチ(`hasTouch` + `isMobile`。帯が画面に収まるか・ボタンが押せるか・タッチで行の編集を始めて保存)、サーバーコンポーネントから渡す初期の props(関数の `getRowHeight` / `validateRow` は渡せない = どう書くとよいかドキュメントで迷わないか)、本番ビルド。

## RH3. 大きな明細(行ごとの高さ × 組み合わせ・React 18・キーボードと読み上げ)(ポート 5803)

- 構成: Vite + **React 18.3.1 + @types/react 18** + TypeScript + **Tailwind CSS v4**(グリッドの CSS はドキュメントの Tailwind v4 の書き方で)、npm。日本語。全部入りの `SpreadsheetGrid`。
- 取引明細 **1,000,000 行**(日付 / 部門 / 勘定科目 / 摘要(`wrapText`)/ 金額 / 担当 / 状態)。`getRowHeight` で 36〜120px の混ざった高さ(全高は 15,000,000px を大きく超える)。切り替えで: ページ送り(`pagination`)/ 行グループ(`rowGroup` + `aggFunc`)/ ツリーデータ / 入力行(`newRow`)/ セルの結合(`spanRows`)/ 見出しのフィルター欄(`headerFilters`)/ 列のグループ(`columnGroups`)/ 固定行(`ctx.pinned` で高さ)と合計行 / 固定列 / 展開行(`detailRow`。100 万行で開く)/ ラベル行(`labelRow.height`)/ `autoHeight` の列 / 行ドラッグ / `animateRows`。
- 必ず試すこと: 100 万行の上から下まで(ホイール・スクロールバーのつまみを端まで引く・`Ctrl+End` / `Ctrl+Home`・`PageDown` を続けて・`scrollToRow(n)` を 0 / 1 / 中ほど / 999,999 で)行の高さと位置が関数どおりで隙間も重なりも無いか、アクティブセルが画面に見えるか、`aria-rowindex` が連続しているか、高さの関数を切り替えた(密 / 疎)ときに見ている行が動かないか、組み合わせごとに行の位置・キー操作・展開行の帯・ラベル行の高さがドキュメントのとおりか、初めの描画と高さを替えたときの時間(本番ビルドで 2 回以上。`getRowHeight` が何回呼ばれるか数える)、**キーボードだけ**で行の編集(`editMode="row"` に切り替え)、読み上げ(`aria-rowindex` / 帯の `role="group"` と名前 / `aria-invalid`)、axe-core(npm の `axe-core` をページへ入れて)、強制カラー(`page.emulateMedia({ forcedColors: 'active' })`)で編集中の行と帯が見えるか。

## RH4. serverSide の顧客台帳(行の編集と保存の失敗・AI の道具・検索と置換)(ポート 5804)

- 構成: Vite + React 19 + TypeScript、npm。日本語。全部入りの `SpreadsheetGrid` + **`/ai` の `useGridAgentTools`**(読む / 書く道具を許す。AI は呼ばず、道具の関数を自分で呼ぶテストのページ)。
- 顧客 100,000 件を serverSide(`dataSource` + `updateRows`)で。ブラウザ内の擬似サーバーは遅延 300〜800ms、10 回に 1 回失敗。`serverSideRefetch` を `'keep'` と既定で切り替え。`pagination` の有り無しも切り替え。`editMode="row"` + `validateRow`。別のタブで clientSide の 3,000 行の表(`editMode="row"`・`find={{ replace: true }}`・`multiRangeSelection`・`getRowHeight`)。
- 必ず試すこと: serverSide で行の編集を保存 → `updateRows` に届く行(1 回・直した欄だけが変わっているか・ほかの行が入っていないか)・保存の失敗で戻ったときの値と表示・保存中にもう 1 行編集する、未ロードの行が見えている間の編集、取り直し(並べ替え・絞り込み・`refreshServerSide()`)の間の編集中の行(案内と `'cancel'`)、ページを替えたとき(2 ページ目の行の編集・編集中にページを替える)、AI の道具の書く道具(`setCellValues`)で編集中の行へ書いたとき(下書きに入って保存まで `updateRows` が呼ばれないか)と `validateRow` に掛かる値(`skipped` の `'invalid'`)、clientSide の表で検索と置換(すべて置換が `validateRow` に掛かる行を飛ばして案内するか・編集中の行への置換)、複数の範囲の `Delete` と `validateRow`、背の高い行での検索の移動。

## RH5. 設備の点検記録(Solid 版)(ポート 5805)

- 構成: Vite 8 + **Solid 2.0** + `@solidjs/vite-plugin` 3 + TypeScript、npm。日本語。全部入りの `SpreadsheetGrid`(Solid 版の README とサンプル `$D/docs/examples/solid` のとおり)。
- 点検記録 20,000 行(設備番号 / 設備名 / 場所(select)/ 点検日(date)/ 結果(select)/ 測定値(number)/ 所見(長い文。`wrapText`))。`getRowHeight`(所見の長さ・結果が「不良」の行は高く)・`editMode="row"`・`validateRow`(結果が「不良」なら所見は必須)・`onRowEditStop`。行は `createStore` で持つ版と signal の配列で持つ版の両方。
- 必ず試すこと: RH1 と同じ行の編集の流れ(始める・`Tab`・保存・取消・`Ctrl+Z`・検査のエラー・ほかの行と外)、高さの関数が store の中身を読むとき(行の値を直したら高さが変わるか = 保存した後・下書きの間はどうか)、`<Show>` で表を出し入れした後、store の行と signal の行で同じ動きか、ハンドルの `ref` の `stopRowEdit`、同じ tarball の React 版の同じ表と見た目と動きが同じか(帯の位置・エラーの枠・高さ)、開発時の Solid の診断(コンソール)、本番ビルド。

## RH6. 1.19.0 からの上げ(回帰)と Vitest のテスト(ポート 5806)

- 構成: Vite + React 19 + TypeScript、npm。日本語。
- まず **公開版 1.19.0** で、1.19.0 までのやり方のアプリを作る(`getRowHeight` / `editMode` / `validateRow` を書かない): セルの編集(打ち始め・`F2`・`Enter` / `Tab` の移動・`Esc`・select / date / checkbox / custom のエディタ・`validate` の mark と reject)、コピー / 切り取り / 貼り付け / `Delete`、元に戻す / やり直す、フィルハンドル、`enableContextMenu="standard"`、検索と置換、`trackChanges`、入力行(`newRow`)、展開行(`detailRow`。開いた帯の高さ・多くの行で開く)、ラベル行(`labelRow.height`)、`autoHeight` の列、固定行と合計行、`verticalAlign`、大きな表(30 万行)の `Ctrl+End` / `scrollToRow`、`onStateChange` / `onCellClick` / `onActiveCellChange` / `onRowsChange`。操作の一覧を Playwright で記録(DOM・行の矩形・スクロールの位置・コールバックの順番と引数・クリップボード・スクリーンショット)。
- 次に同じアプリの依存を tarball(1.20.0 の候補)に替えて、**同じ操作で同じ結果か**を比べる(違いはすべて記録する。新しい props を書かない表での違いは高い重要度。展開行とラベル行の「変わったこと」は CHANGELOG のとおりかを確かめる)。
- その後、同じアプリに `getRowHeight` と `editMode="row"` / `validateRow` を足し、ドキュメント(ガイド `guides/testing.mdx` と 2 つのガイド)のとおりに Vitest(jsdom + user-event)で行の編集のテストを書く(始める・`Tab`・`Enter` で保存の `onRowsChange` 1 回・`Esc`・検査のエラーの帯の文字と `aria-invalid`・`stopRowEdit`)。テストが書きにくい所はドキュメントの所見にする。型(`getRowHeight` の `ctx`・`validateRow` の戻り値・`onRowEditStop` の引数)の書き心地も。本番ビルド。
