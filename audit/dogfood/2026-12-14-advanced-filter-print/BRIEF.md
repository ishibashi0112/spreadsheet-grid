# 詳細フィルターと印刷(1.21.0 の候補)の実アプリ点検 — 共通の手順

以下 `$D` = `/tmp/dogfood-afp`。

## 目的

まだ公開していない 1.21.0 の候補(pack した tarball)を、**実際の利用者として**使って現実的なアプリを作り、実ブラウザで操作して、不具合・ドキュメントとの食い違い・使いにくさ・型の問題を見つける。新しい機能は 2 つ:

- **詳細フィルター**(`enableAdvancedFilter`)。ツールパネルの「フィルター」のタブ(幅 560px。狭い画面では画面の幅 - 16px)に組み立ての画面を出し、いくつかの列の条件を「すべて(かつ)」「いずれか(または)」でつないで絞り込む(「地域が東京 または 金額が 30 万以上」のような、列フィルターでは書けない条件)。
  - 「+ 条件」で「列・条件の種類・値」の行、「+ まとまり」で 1 段だけ中にまとまり(まとまりのつなぎは外と逆で始まる)。条件の種類は列フィルターと同じで、詳細フィルターだけ「を含まない」「等しくない」「のどれでもない」の否定がある。選ぶ型の列の候補は列の `filterOptions`、無ければ行の値から 100 件まで。値の入っていない条件と読めない値の条件は使わない(列の枠が点線)。
  - 「適用」を押すまで表は変えない。下書きはタブやツールパネルを閉じても残る。「元に戻す」「すべて消す」。ほかの所(チップの ×・`applyState`・チップバーの「すべてクリア」)で詳細フィルターが変わったら下書きを捨てる。画面の 1 行で表せない条件(`applyState` で入れたもの)は要約と × で見せて残す。隠した列の条件は、その条件の列の欄にだけ出る(新しい条件の候補には出ない)。
  - 列フィルター・見出しのフィルター欄・全体の検索とは「かつ」。チップバーに「詳細: …」のチップを 1 つ(押すと組み立ての画面、× で外す)、上部バーの要約・ツールパネルのタブの数にも 1 つ。チップバーの「すべてクリア」は詳細フィルターも外す。ツールパネルの「フィルター」のタブの「すべてクリア」は列フィルターだけ。
  - 状態は `GridState.filters.advancedFilter`(掛けていないときはキーが無い)。`applyState` は `advancedFilter` を渡せばそれ(`null` で外す)、`columnFilters` だけを渡すと外す、どちらも渡さなければそのまま。`onFiltersChange` / `onStateChange` も呼ぶ。serverSide は `query.advancedFilter`。`manualFiltering` では行を絞らず状態と通知だけ。ことばで絞り込み(`/ai` の `GridAskBar`)は詳細フィルターを変えずに残す。
  - ハンドルの `openAdvancedFilter()`、`/lite` の `advancedFilterFeature`(`filteringFeature`・`toolPanelFeature` も要る。`standardFeatures` には入っていない)。組み立ての画面は後から読む(`preloadGridPopups()` にも入る)。
- **印刷**(ハンドルの `print(options?)`)。表を印刷用の表にしてブラウザの印刷の画面を開く(PDF は「PDF に保存」)。
  - 印刷の表は書式つきのコピーと同じ作り(画面と同じ文字・寄せ・罫線・条件付き書式の色・セルの結合・列のグループの段)、ラベル行・小計の行・固定行・合計行も入れ、木の列は字下げ。チェックボックスは ✓ と空。`renderCell` の中身は写さずセルの文字。色はダークの表でもライトの色で地の色も印刷(`print-color-adjust: exact`)。
  - 見出しは各ページの上に繰り返し、行の途中でページを分けない。紙の幅に収める(文字の列は折り返し、入らなければ文字を 12px から 7px、さらに入らなければ縮める)。
  - オプション `scope`(`'view'` 既定 / `'selection'` / `'page'`)・`title`・`summary`(`false` で要約の行なし)・`orientation`・`columns`・`includeColumnGroups`・`includeTotalRow`。
  - 5,000 行を超えると確かめの画面、50,000 行を超えると印刷せずに案内。結果は `Promise<{ status, rowCount }>`(`'opened'` / `'cancelled'` / `'tooMany'` / `'empty'` / `'unavailable'`)。serverSide は読み込んだ行だけで、読み込んでいない行の数を要約に書く。
  - `printShortcut` で、グリッドの中(エディタを含む)の `Ctrl+P`(Mac は `⌘P`)も表の印刷(編集中は確定してから)。書いていない表とグリッドの外は今までどおりブラウザのページの印刷。
  - `/lite` の `printFeature`(`standardFeatures` には入っていない)。

ガイドは `$D/docs/website-docs/guides/advanced-filter.mdx` と `guides/print.mdx`(英語は `.en.mdx`)。ほかに `guides/filtering*.mdx` / `guides/header-filters.mdx` / `guides/tool-panel*.mdx` / `guides/state*.mdx` / `guides/ssrm*.mdx` / `guides/rich-copy.mdx` / `guides/export.mdx` / `guides/testing.mdx` / `guides/lite.mdx` / `guides/ai-filter.mdx` / `guides/ai-agent.mdx`(名前は一覧で確かめる)。API リファレンスは `$D/docs/API_REFERENCE.md`(英語は `API_REFERENCE.en.md`)の props / ハンドル / 状態 / 文言 / CSS の表と「詳細フィルター」「印刷」の節。変更履歴は `$D/docs/CHANGELOG.md` の「## 未リリース」。

詳細フィルターは絞り込みの通り道(列フィルター・見出しのフィルター欄・全体の検索・チップバー・ツールパネル・状態の保存と復元・serverSide の query)に手を入れているので、**`enableAdvancedFilter` / `print` / `printShortcut` を使わない表が前の版(公開版 1.20.0)とまったく同じに動くこと**も大事な点検の対象(とくに AF6)。

## 入れ方

- tarball: `$D/pack/ishibashi0112-spreadsheet-grid-core-1.20.0.tgz` / `ishibashi0112-spreadsheet-grid-1.20.0.tgz`(React 版)/ `ishibashi0112-spreadsheet-grid-solid-1.20.0.tgz`(Solid 版)。**版の表記は 1.20.0 のままだが、中身は 1.21.0 の候補**(npm の公開版 1.20.0 とは別物)。
- npm を使う。`package.json` の dependencies に `"@ishibashi0112/spreadsheet-grid": "file:<React 版の tarball の絶対パス>"`(Solid は Solid 版)と `"@ishibashi0112/spreadsheet-grid-core": "file:<core の tarball の絶対パス>"` を書き、さらに
  `"overrides": { "@ishibashi0112/spreadsheet-grid-core": "$@ishibashi0112/spreadsheet-grid-core" }` を書いてから `npm install`(React 版 / Solid 版が依存する core も tarball にそろえるため)。
- 入った後に `grep -l advancedFilterFeature node_modules/@ishibashi0112/spreadsheet-grid*/dist/*.d.ts` で新しい版が入ったことを確かめる。
- 比べるとき(回帰かどうかの切り分け)の公開版: `npm install @ishibashi0112/spreadsheet-grid@1.20.0`(Solid は `@ishibashi0112/spreadsheet-grid-solid@1.20.0`)を別のディレクトリに。tarball と同じ版の表記なので、npm のキャッシュで取り違えないよう、公開版のディレクトリでは `grep -l advancedFilterFeature ...` が**何も出さない**ことを確かめる。

## ルール

1. 作業場所は `$D/<アプリID>/` だけ。ほかの場所に書かない。あなたはサブエージェント。さらにエージェントを起動しない。
2. **リポジトリ `/home/user/spreadsheet-grid` と `/home/user/datasheet-grid` は読まない・使わない**(packages / audit / docs / examples / website すべて)。使ってよいのは利用者が見られるものだけ:
   - `node_modules/@ishibashi0112/spreadsheet-grid*/` の `README.md` / `API_REFERENCE.md` / `skills/`、core の `README.md`(写しが `$D/docs/` にもある)
   - ドキュメントサイトの写し `$D/docs/website-docs/`(MDX。サイトはコンテナから開けない)、`$D/docs/CHANGELOG.md`、`$D/docs/SOLID_CHANGELOG.md`、GitHub のサンプル `$D/docs/examples/`
   - `dist/` の中身は、不具合を体験した後に原因を切り分けるときだけ読んでよい(利用者もできるので)
3. 現実のアプリらしく作る: 題材に合うデータ(生成でよい。日本語の名前を含める)を使い、普通の開発者が書く書き方で書く。行の取得と保存は擬似のサーバー(ブラウザ内。遅延と失敗を入れる)。まずドキュメントを読んで書き、詰まったらドキュメントのどこで迷ったかを記録する。
4. 実ブラウザで確かめる: Playwright の Chromium(`require('playwright')` はどこからでも使え、`chromium.launch()` は引数不要。`playwright install` はしない)。スクリプトはアプリのディレクトリに置く。
   - 実際の入力で操作する(`page.mouse` / `page.keyboard` / `page.touchscreen`)。`locator.fill()` だけに頼らず、`page.keyboard.type()` で 1 文字ずつ打つ場面も入れる。組み立ての画面の `<select>` は `page.selectOption()` でもよいが、キーボードだけで組み立てる場面も入れる。日本語の入力は CDP の `Input.imeSetComposition` / `Input.insertText` で変換中を作る(変換中の `Enter` で適用しないか)。
   - **詳細フィルター**: 操作のたびに、見えている行(自分で計算した期待の行の集合と照らす。**かつ / または・まとまり・否定・空白・数の境(以上 / 未満)・日付の範囲**)、`getState().filters`、`onFiltersChange` / `onStateChange` に届いた引数と回数、チップと上部バーの文字、組み立ての画面の下書き(「適用していない変更があります」)、`document.activeElement` を記録する。**「適用」を押すまで表が変わらないか・適用で 1 回だけ通知されるか・ほかの絞り込みを壊していないか**が一番大事。
   - **印刷**: headless の Chromium では本物の印刷の画面は出ない。印刷の中身は、グリッドが印刷の間だけ文書に足す枠(`iframe`)の文書を読んで確かめる(枠の `contentWindow.print` を自分の関数で包むと呼ばれたことと中身を記録できる)。**見た目は、その枠の HTML を別のページに `page.setContent()` で入れて `page.pdf({ format: 'A4' })` で PDF にし、`pdftoppm -png -r 60` で画像にして Read で開いて自分の目で確かめる**(見出しが各ページに繰り返すか・行がページの途中で切れないか・紙の幅に入っているか・色・合計行・グループの段・字下げ)。`print()` の戻り値と、確かめの画面・案内の文字とフォーカスも記録する。閉じた(`afterprint`)後に枠が外れてフォーカスが表へ戻るか。
   - `page.on('console')` と `page.on('pageerror')` を必ず集め、出た警告・エラーを記録する。
   - React は `StrictMode` を有効にする。
   - dev と本番ビルド(`vite build` + `vite preview`、Next.js は `next build` + `next start`)の両方で、少なくとも主要な操作を一度は確かめる。
   - スクリーンショットは `deviceScaleFactor: 1`(見た目を細かく見るときは 2)で撮り、Read で開いて自分の目で見た目を確かめる(組み立ての画面の並び・折り返し・× の位置・点線の枠・ダーク・狭い画面・チップの文字の切れ・確かめの画面)。
5. ポートは指定のものだけ。終わったら自分が起動したサーバーとブラウザを PID で止める(`pkill -f` は使わない。ほかのエージェントも同じマシンで動いている)。長く動くサーバーは Bash の `run_in_background` で起動する。
6. 不具合と書く前に: ドキュメントでその使い方が正しいか確かめ、**最小の構成で再現し直す**(できれば 1 ファイルの最小アプリ)。自分のアプリの誤りなら所見にしない(ドキュメントが誤解を招いたならドキュメントの所見にする)。
7. 新しい機能と関係なさそうな不具合は、公開版 1.20.0 でも起きるかを確かめて「回帰」/「1.20.0 から」を書く。**`enableAdvancedFilter` / `print` / `printShortcut` を使わない表で 1.20.0 と違う動きを見つけたら、それは高い重要度の回帰として扱う。**
8. ライブラリの dist を書き換えない。回避策が見つかれば書く。
9. マシンは 4 CPU を 6 本の点検で分け合っている。時間の数値は参考値。重さの所見は本番ビルドで 2 回以上測ってから書く。

## 報告(最後のメッセージの本文として返す。ファイルには書かない)

日本語で、次の順に:

1. **作ったもの**: 構成(ツール・版・UI ライブラリ)、使った機能、画面の概要、詳細フィルターと印刷の使い方。
2. **確かめた操作**: 実際に試した操作の一覧(**問題が無かった範囲も**書く。後で「どこまで見たか」を報告するため)。
3. **所見**: ID は `<アプリID>-NN`(例 `AF1-01`)。各所見に:
   - 重要度: **高** = 絞り込みの結果が条件と違う(出るべき行が出ない・出ない行が出る)/ 適用していない下書きが表に効く・適用した条件が消える / 状態の保存と復元で条件が壊れる / 印刷の表に別の行・別の値・欠けた行が入る / 例外で落ちる / よくある構成で機能が使えない(回避策なし)/ 新しい props を使わない表の回帰。**中** = 現実的な場面で明らかに困る(回避策あり)/ ドキュメントのとおりに書いて動かない。**低** = 細かい見た目・使いにくさ・ドキュメントの不足。
   - 種類: 不具合 / ドキュメント / 使いにくさ / 型
   - 回帰か(新しい機能で新しく起きる / 1.20.0 から / 確かめていない)
   - 題名、再現手順(最小)、期待 / 実際、証拠(コンソールの文言・計測値・スクショや PDF の画像のパス・最小再現のファイルのパス)、dev / 本番のどちらで、確度(確実 / 未確定)
4. **使ってみて**: 書きやすかったか、ドキュメントで迷った所、ほかの表(AG Grid の Advanced Filter / `includeHiddenColumnsInAdvancedFilter`・AG Grid の印刷のレイアウト `domLayout: 'print'`・MUI X の filter panel の `logicOperators` と `print` export・Handsontable)を知っている人が期待しそうで無かった動き(無くてよいかの意見も)。
5. **要望**(あれば短く)。

---

# アプリごとの内容

各アプリは「必ず試すこと」を中心に、題材の利用者が実際にやりそうな操作を自分で考えて足すこと。機能を単独で試すより、**組み合わせ**と**普段の作業の流れ**を重視する。

## AF1. 売上の分析表(Mantine・詳細フィルターと保存した絞り込み・印刷)(ポート 5811)

- 構成: Vite + React 19 + TypeScript + **Mantine v8**(グリッドのテーマ `themes/mantine.css`)、npm。日本語(既定)。全部入りの `SpreadsheetGrid`。
- 売上 20,000 行(伝票番号(左に固定)/ 日付(date)/ 地域(select: 北海道〜九州)/ 支店 / 担当(select・検索つき)/ 商品分類(set)/ 商品名 / 数量(number)/ 金額(number・`conditionalFormat` の dataBar)/ 粗利率(number・colorScale)/ 状態(select・chips)/ 確定(checkbox)/ 備考(`wrapText`))。`enableAdvancedFilter`・列フィルター・`headerFilters`・全体の検索・`enableToolPanel`・`totalRow`・`columnGroups`・`trackChanges`。Mantine の画面で「保存した絞り込み」を作る: `getState()` / `onStateChange` を localStorage に保存し、一覧(Mantine の Select)から `applyState` で戻す。「印刷」ボタン(Mantine の Menu: すべて / 選んだ範囲 / 今の絞り込みを横向きで)と `printShortcut`。Mantine の `Modal` の中にもう 1 つ小さな表(詳細フィルターと印刷)を置く。
- 必ず試すこと: 「地域が関東 または 金額が 30 万以上」「(地域が東北 かつ 状態が未確定)または 備考が空白でない」のような条件を組み、自分の計算と行が一致するか、列フィルター・見出しの欄・全体の検索と「かつ」になるか、下書きのまま閉じて開き直す、チップの × / チップバーの「すべてクリア」/ パネルの「すべてクリア」の違い、保存した絞り込みを `applyState` で戻す(詳細フィルターと列フィルターの両方・片方だけ・`null`)・別の絞り込みへ切り替えたときの下書き、`onFiltersChange` の回数、条件の列を隠した / 列を消したとき、印刷の 3 つの形(PDF にして目で見る: 合計行・列のグループの段・dataBar / colorScale / chips の色・確定の ✓・備考の折り返し・見出しの繰り返し・要約の文字)、5,000 行を超える印刷の確かめの画面(Mantine の Modal と重ならないか・`Esc`)、表の中 / 外 / Mantine の入力欄での `Ctrl+P`、ダイアログの中の表の組み立ての画面とポップアップ(`Esc` でダイアログが閉じないか)、ダーク(Mantine の color scheme。印刷はライトの色か)。

## AF2. 英語の案件一覧(Next.js + `/lite` + Mac + スマホの幅)(ポート 3812)

- 構成: **Next.js 16 App Router(Turbopack)** + React 19 + TypeScript + Tailwind v4 + グリッドのテーマ `themes/shadcn.css`、npm。**英語**(`@ishibashi0112/spreadsheet-grid/locales/en` の `localeTextEn`)。グリッドは **`@ishibashi0112/spreadsheet-grid/lite`** の `createSpreadsheetGrid`(`standardFeatures` + 必要な部品を自分で足す)。
- 案件 8,000 行(deal / company / owner(select)/ stage(select)/ amount(number)/ close date(date)/ probability(number)/ region(set)/ notes)。
- 必ず試すこと: まず部品を入れずに `enableAdvancedFilter` / `printShortcut` を書き `print()` / `openAdvancedFilter()` を呼んだときの開発時の警告の分かりやすさと代わりの動き(`print()` の戻り値)→ `advancedFilterFeature`(と要る部品)/ `printFeature` を足して動くこと(ドキュメントの「要る部品」と照らす)、ビルドした JS の gzip の大きさ(部品の有無)をドキュメントの数字と比べ、組み立ての画面が後から読まれるか(ネットワークのタブで)、英語の文言(組み立ての画面・チップ・確かめの画面・案内・印刷の要約の文字と日付)、**Mac**(`userAgent` を macOS の Chrome にし `navigator.platform` も Mac に。`⌘P`)、狭い幅(390px)とタッチ(`hasTouch` + `isMobile`。組み立ての画面が画面に収まるか・横にはみ出さないか・× の位置・タッチで条件を組んで適用)、サーバーコンポーネントから渡す初期の props(`initialState` に `advancedFilter` を入れる)、URL のクエリに詳細フィルターの状態を入れて共有する(読み込み時に `applyState`)、本番ビルド。

## AF3. 大きな明細(100 万行 × 組み合わせ・React 18・キーボードと読み上げ)(ポート 5813)

- 構成: Vite + **React 18.3.1 + @types/react 18** + TypeScript + **Tailwind CSS v4**(グリッドの CSS はドキュメントの Tailwind v4 の書き方で)、npm。日本語。全部入りの `SpreadsheetGrid`。
- 取引明細 **1,000,000 行**(日付 / 部門(select)/ 勘定科目(set)/ 摘要 / 金額 / 税区分 / 担当 / 承認(checkbox))。`enableAdvancedFilter`。切り替えで: ページ送り(`pagination`)/ 行グループ(`rowGroup` + `aggFunc`)/ ツリーデータ / セルの結合(`spanRows`)/ 見出しのフィルター欄 / 列のグループ / 固定行と合計行 / ラベル行 / 条件付き書式 / `getRowHeight`。
- 必ず試すこと: 100 万行で「または」・まとまり・否定を組んで適用する時間(本番ビルドで 2 回以上)と、その間に画面が固まらないか、結果の行の数を自分の計算と照らす、条件を足すたびの画面の応答(下書きの間は表を絞らないので軽いはず)、選ぶ型の列の候補(100 件まで・多いときの案内)、組み合わせごとの印刷(行グループの小計の行・ツリーの字下げ・結合・ラベル行・固定行と合計行・`scope: 'page'`)を PDF にして見る、50,000 行を超えると `tooMany` と案内、5,000〜50,000 行は確かめの画面、絞って 3,000 行にして印刷の時間、**キーボードだけ**で組み立ての画面を開き(ハンドル or 列メニュー or ツールパネル)・条件を組み・適用・チップへ戻る、読み上げ(条件の行の `role="group"` と名前・`aria-invalid`・`aria-pressed`・確かめの画面の `<dialog>` の名前とフォーカス)、axe-core(npm の `axe-core` をページへ入れて)、強制カラー(`page.emulateMedia({ forcedColors: 'active' })`)で点線の枠・選んだ候補・確かめの画面が見えるか。

## AF4. serverSide の顧客台帳(query.advancedFilter・読み込んだ行の印刷・AI)(ポート 5814)

- 構成: Vite + React 19 + TypeScript、npm。日本語。全部入りの `SpreadsheetGrid` + **`/ai` の `GridAskBar`**(擬似の AI = 決まった答えを返す関数)と **`useGridAgentTools`**(道具の関数を自分で呼ぶテストのページ)。
- 顧客 200,000 件を serverSide(`dataSource`)で。ブラウザ内の擬似サーバーは遅延 300〜800ms、10 回に 1 回失敗。**サーバーの側で `query.advancedFilter` を自分で解釈して絞る**(ドキュメントの型 `ServerSideQuery` / `GridAdvancedFilter` だけを見て書く)。`serverSideRefetch` を `'keep'` と既定で切り替え。`pagination` の有り無し。別のタブで `manualFiltering` の clientSide の表(状態だけ受けて自前で絞る)。
- 必ず試すこと: 組み立てて適用 → `getRows` に届く `query.advancedFilter` の形(型どおりか・否定の `not`・まとまり・選ぶ型の値)と取り直しの回数(下書きの間は呼ばれないか・適用で 1 回か)、取り直しの失敗の後、列フィルターと詳細フィルターを両方入れた query、`query` を自分で解釈したときにドキュメントだけで迷わず書けるか(とくに text / number / date / set のそれぞれの形と `mode`)、印刷(読み込んだ行だけ・要約の「読み込んでいない N 行」・未ロードの行が見えている間・`scope: 'page'`)、`GridAskBar` で絞り込んだとき詳細フィルターが残るか(案内の文)、エージェントの道具の `get_view` の `otherConditions`、`manualFiltering` の表で `onFiltersChange` に届く `advancedFilter` を自分で解釈、`applyState` で `advancedFilter` だけ / `columnFilters` だけを渡したとき(ドキュメントの「columnFilters だけを渡すと外す」のとおりか)。

## AF5. 設備の点検記録(Solid 版)(ポート 5815)

- 構成: Vite 8 + **Solid 2.0** + `@solidjs/vite-plugin` 3 + TypeScript、npm。日本語。全部入りの `SpreadsheetGrid`(Solid 版の README とサンプル `$D/docs/examples/solid` のとおり)。
- 点検記録 30,000 行(設備番号 / 設備名 / 場所(select)/ 点検日(date)/ 結果(select)/ 測定値(number)/ 所見 / 済(checkbox))。`enableAdvancedFilter`・`printShortcut`・印刷のボタン・`onFiltersChange`。行は `createStore` で持つ版と signal の配列で持つ版の両方。
- 必ず試すこと: AF1 と同じ詳細フィルターの流れ(かつ / または・まとまり・否定・下書き・適用・チップ・すべてクリアの違い・状態の保存と復元)、行の値を編集したとき詳細フィルターの結果が付いていくか(列フィルターと同じ動きか)、`<Show>` で表を出し入れした後の下書きと適用中の条件、store の行と signal の行で同じ動きか、ハンドルの `ref` の `print` / `openAdvancedFilter`、表の中の `Ctrl+P`(編集中は確定してから)、**同じ tarball の React 版の同じ表と見た目と動きが同じか**(組み立ての画面・印刷の HTML)、開発時の Solid の診断(コンソール)、本番ビルド。

## AF6. 1.20.0 からの上げ(回帰)と Vitest のテスト(ポート 5816)

- 構成: Vite + React 19 + TypeScript、npm。日本語。
- まず **公開版 1.20.0** で、1.20.0 までのやり方のアプリを作る(`enableAdvancedFilter` / `print` / `printShortcut` を使わない): 列フィルター(text / number / date / set / select・2 つの条件)、見出しのフィルター欄、全体の検索、チップバー(チップの × と「すべてクリア」)、ツールパネル(フィルター / 列 / 並べ替えのタブ・「すべてクリア」)、`onFiltersChange` / `onStateChange` / `getState()` / `applyState`(`columnFilters` だけ・`globalFilter`・`initialState`)、`manualFiltering`、serverSide の `query`(`columnFilters`)、`/ai` の `GridAskBar` の絞り込み、表の中と外の `Ctrl+P`(ブラウザの印刷のまま = headless では何も起きない・`keydown` の `defaultPrevented` が false)、書式つきのコピー(`copyFormat="rich"`)とエクスポート(CSV・`getExportData`)、行グループ・ラベル行・ツリーデータの絞り込み。操作の一覧を Playwright で記録(DOM・コールバックの順番と引数・`getState()` の形(新しいキーが出ていないか)・クリップボード・CSV・スクリーンショット)。
- 次に同じアプリの依存を tarball(1.21.0 の候補)に替えて、**同じ操作で同じ結果か**を比べる(違いはすべて記録する。新しい props を使わない表での違いは高い重要度)。
- その後、同じアプリに `enableAdvancedFilter` と印刷のボタンを足し、ドキュメント(ガイド `guides/testing.mdx` と 2 つのガイド)のとおりに Vitest(jsdom + user-event)で詳細フィルターと印刷のテストを書く(組み立てて適用・行の数・チップ・`applyState` で入れた条件・`print()` の戻り値(jsdom で何が返るか)・印刷の HTML を確かめる方法があるか)。テストが書きにくい所はドキュメントの所見にする。型(`GridAdvancedFilter` を自分で組む書き心地・`GridPrintResult`・`ServerSideQuery`)も。本番ビルド。
