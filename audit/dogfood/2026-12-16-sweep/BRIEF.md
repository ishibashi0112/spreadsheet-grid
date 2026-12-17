# 2.0 の総点検 — 実アプリの点検の共通の手順

## 目的

SpreadsheetGrid(React 版 `@ishibashi0112/spreadsheet-grid`・Solid 版 `@ishibashi0112/spreadsheet-grid-solid`・共通の `@ishibashi0112/spreadsheet-grid-core`)は、1.0.0(2026-11-09)から 2.0.0(2026-12-16)までの約 5 週間に、ほぼ 1 版ごとに機能を足してきた。各機能は足した版で単独ではよく試してあるが、**1.0 から足した機能を同時にたくさん使う組み合わせ**と、**長く使ったとき**・**前の版から上げたとき**が手薄。あなたは**実際の利用者として**現実的なアプリを作り、実ブラウザで操作して、不具合・ドキュメントとの食い違い・使いにくさ・型の問題・遅さ・メモリの増え方を見つける。**修正はしない**(見つけて、確かめて、報告するだけ)。

## ルール

1. 作業場所は `/tmp/dogfood/<アプリID>/` だけ。ほかの場所に書かない。あなたはサブエージェント。さらにエージェントを起動しない。
2. パッケージは **pack した tarball** から入れる(中身は npm の 2.0.1 と同じコード。tarball の版の表記は 2.0.0):
   - `/tmp/dogfood/packs/ishibashi0112-spreadsheet-grid-core-2.0.0.tgz`
   - `/tmp/dogfood/packs/ishibashi0112-spreadsheet-grid-2.0.0.tgz`(React 版)
   - `/tmp/dogfood/packs/ishibashi0112-spreadsheet-grid-solid-2.0.0.tgz`(Solid 版)
   React 版 / Solid 版は core に同じ版で依存する。npm の公開版の core が入らないよう、package.json に `"overrides": { "@ishibashi0112/spreadsheet-grid-core": "file:/tmp/dogfood/packs/ishibashi0112-spreadsheet-grid-core-2.0.0.tgz" }`(pnpm なら `pnpm.overrides`)を書き、本体も `file:` の tarball で入れる。比べのために前の版が要るアプリは npm の公開版(`@1.0.0` など)を別のディレクトリに入れる。
3. **リポジトリ `/home/user/spreadsheet-grid` と `/tmp/review-*` は読まない・使わない**。使ってよいのは利用者が見られるものだけ:
   - `node_modules/@ishibashi0112/spreadsheet-grid*/` の `README.md` / `API_REFERENCE.md` / `skills/` / `CHANGELOG`(あれば)
   - ドキュメントサイトの写し `/tmp/dogfood/docs/`(MDX。日本語 `X.mdx` と英語 `X.en.mdx`。サイト https://spreadsheet-grid.vercel.app はコンテナから開けない)、変更履歴 `/tmp/dogfood/docs/CHANGELOG.md`(共通と React 版)と `CHANGELOG.solid.md`(Solid 版だけ)、2.0 への上げ方 `/tmp/dogfood/docs/migrate-2.mdx`、StackBlitz のサンプルの写し `/tmp/dogfood/docs/examples/`
   - `dist/` の中身は、不具合を体験した後に原因を切り分けるときだけ読んでよい(利用者もできるので)
4. 現実のアプリらしく作る: 題材に合うデータ(生成でよい)を使い、普通の開発者が書く書き方で書く。まずドキュメントを読んでそのとおりに書き、詰まった所・迷った所・ドキュメントに無かった所も記録する。機能を単独で試すより、**組み合わせ**と**普段の作業の流れ**を重視する。
5. 実ブラウザで確かめる: Playwright の Chromium(`require('playwright')` はどこからでも使え、`chromium.launch()` は引数不要。`playwright install` はしない)。スクリプトはアプリのディレクトリに置く。
   - 実際の入力で操作する(`page.mouse` / `page.keyboard` / `page.touchscreen`)。クリップボードは `context.grantPermissions(['clipboard-read','clipboard-write'])`。
   - `page.on('console')` と `page.on('pageerror')` を必ず集め、出た警告・エラーを記録する(Solid 版は開発時の知らせ `STRICT_READ_UNTRACKED` / `EFFECT_WRITES_OWN_SOURCE` / `HUGE_FAN_OUT` なども)。
   - React は `StrictMode` を有効にする。
   - dev と本番ビルド(`vite build` + `vite preview`、Next.js は `next build` + `next start`)の両方で、少なくとも主要な操作を一度は確かめる。
   - スクリーンショットは `deviceScaleFactor: 1` で撮り、Read で開いて自分の目で見た目を確かめる(ずれ・はみ出し・重なり・色)。
   - メモリを測るときは、CDP の `HeapProfiler.collectGarbage` の後に `Runtime.getHeapUsage`。Playwright の `page.waitForSelector` が返す ElementHandle は要素を掴み続けるので、測る前後は `page.locator(...).waitFor()` を使う。
6. ポートは指定のものだけ。終わったら自分が起動したサーバーとブラウザを止める(PID で kill。`pkill -f` は自分の bash ごと殺すことがあるので使わない)。長く動くサーバーは Bash の `run_in_background` で起動する。
7. 不具合と書く前に: ドキュメントでその使い方が正しいか確かめ、**最小の構成で再現し直す**(できれば 1 ファイルの最小アプリ)。自分のアプリの誤りなら所見にしない(ただしドキュメントが誤解を招いたならドキュメントの所見にする)。再現が安定しないもの・一度だけのものは「未確定」と書く。仕様として書かれている動き(API リファレンス・ガイド・CHANGELOG)は不具合にしない(わかりにくければ「使いにくさ」か「ドキュメント」)。
8. **前の版との違いを切り分ける**: 不具合を見つけたら、できれば npm の公開版の 1.21.1(2.0 の直前)でも同じかを確かめ、「2.0 からの回帰」か「前から」かを書く(`npm view @ishibashi0112/spreadsheet-grid versions` で版の一覧)。
9. ライブラリの dist を書き換えない。回避策が見つかれば書く。
10. マシンは 4 CPU を 6 本の点検とほかの作業で分け合っている。時間の数値は参考値。重さの所見は本番ビルドで 2 回以上、比べるときは交互に測ってから書く。
11. 時間の目安は 2〜3 時間。広く浅くより、重い不具合を確実に。

## 報告(最後のメッセージの本文として返す。ファイルには書かない)

日本語で、次の順に:

1. **作ったもの**: 構成(ツール・版・UI ライブラリ)、使った機能、画面の概要。
2. **確かめた操作**: 実際に試した操作の一覧(**問題が無かった範囲も**書く。後で「どこまで見たか」を報告するため)。
3. **所見**: ID は `<アプリID>-NN`(例 `P1-01`)。各所見に:
   - 重要度: **高** = データが壊れる・失われる / 間違った値が保存・出力される / 例外で落ちる / メモリが増え続ける / よくある構成で機能が使えない(回避策なし)。**中** = 現実的な場面で明らかに誤った挙動(回避策あり)/ 目に見える遅さ / ドキュメントどおりに書くと動かない。**低** = 見た目・まれな条件・ドキュメントの不足・小さな使いにくさ。
   - 種類: 不具合 / ドキュメント / 使いにくさ / 型 / 性能
   - 題名、再現手順(最小)、期待 / 実際、証拠(コンソールの文言・計測値・スクショのパス・最小再現のファイルのパス)、dev / 本番のどちらで、確度(確実 / 未確定)、2.0 からの回帰か前からか(確かめた版)
4. **速さとメモリの数値**(測ったもの)。
5. **要望**(あれば短く)。

---

# アプリごとの内容

各アプリは「必ず試すこと」を中心に、題材の利用者が実際にやりそうな操作を自分で考えて足すこと。

## P1. 受注の入力と承認(ポート 5501)

- 構成: Vite + React 19 + TypeScript + **Mantine v8**(グリッドのテーマ `themes/mantine.css`)、npm。日本語(既定)。Vitest + jsdom + Testing Library で `@ishibashi0112/spreadsheet-grid/testing` を使ったテストも 5 本ほど書く(ガイド testing)。
- 受注明細 3,000 行。1 つの表に機能を重ねる: 列のグループ(開閉できるグループを含む)・見出しのフィルター欄(条件のボタン)と 1 つの列に 2 つの条件・詳細フィルター・ページ送り・入力行(`newRow`)・行単位の編集(`editMode="row"` + `validateRow`)・変更の追跡(`trackChanges` の `rows` と `baseline` の差分の表示・`changedOnly` の切り替え)・画面で書けるメモ(`cellNotes`)・右クリックの標準の項目・複数の範囲の選択(2.0 で既定)・Excel のキー(2.0 で既定)・検索と置換・書式つきのコピー(`copyFormat="rich"` + `copyHeaders`)・印刷・エディタ(日時 / 時刻 / カレンダーの日付(2.0 で既定)/ 検索のある複数選択 / `editorForRow`)。保存は `getChanges()` → 擬似の API(300〜800ms、ときどき失敗)→ `markChangesSaved` か `applyRows(next, { asSaved: true })`(ガイド change-tracking のとおり)。Mantine の `Modal` の中にも同じ表を開く画面を作る。
- 必ず試すこと: 組み合わせの流れ(2 ページ目で行の編集中に見出しの欄の条件を変える・`changedOnly` のまま入力行から行を足す・複数の範囲を選んで `Delete` → 元に戻す / やり直す → `getChanges()` が合うか・ページをまたぐ置換・詳細フィルター + 見出しの欄 + 列フィルターの「かつ」・保存の待ち時間の間に打った値が残るか・印刷の「選んだ範囲」と列のグループ・Modal の中のポップアップと `Esc`)、Excel からの貼り付け(TSV)、変更の追跡のバーと ▲▼。

## P2. プロジェクトの WBS(ポート 3502、`next start` は 3512)

- 構成: **Next.js 16 App Router(Turbopack 既定)** + React 19 + TypeScript + Tailwind v4 + グリッドのテーマ `themes/shadcn.css`(shadcn/ui の配色変数をドキュメントどおりに用意)、**pnpm**。**英語**(`localeTextEn`)。**`/lite`** の `createSpreadsheetGrid` に必要な機能の部品だけを選んで入れる。
- タスク 2,000 件の木(`treeData`。深さ 5)。担当の列は `spanRows`、説明は `wrapText` + `getRowHeight`、期日は日時 / カレンダー、タグは複数選択、担当者は `loadOptions` の検索の選択(Route Handler の `/api/people`)、`rangeDecorations`(スプリントの枠)、列のグループ、変更の追跡 + 差分の表示、見出しのフィルター欄、ページ送り(木と一緒に使えるか、ドキュメントで確かめてから)。
- 必ず試すこと: 足りない機能の部品を入れずに prop を書いたときの開発時の警告(足すべき部品の名前が出るか)→ 足して動くこと、Server Component と Client Component の境目(`'use client'`、関数を含む `localeTextEn` の渡し方)、ハイドレーションの警告、`next build` + `next start`(Turbopack)と `next build --webpack`、クライアントの JS の gzip の大きさをドキュメントの数字と比べる、スマホの幅 390px とタッチ(CDP のタッチの模擬)、next-themes のダーク(`theme="class"`)、木を開閉しながらの編集・結合・行の高さ・並べ替え・絞り込みの組み合わせ。

## P3. 大量データと長く使ったとき(ポート 5503、比べの 1.0.0 のアプリは 5513)

- 構成: Vite + **React 18.3.1 + @types/react 18** + TypeScript、npm。日本語。
- センサーの記録 1,000,000 行 × 25 列。行グループ + 集計・合計行・上下の固定行・条件付き書式(データバー / カラースケール / チップ)・フィルハンドル・`highlightChanges` と `animateRows`(1 秒ごとに `applyRows` で 50 行の値を変える)・列のドラッグ(`columnDragMotion="live"`)・展開行・検索(`Ctrl+F`)・見出しのフィルター欄・選択範囲の集計。
- 必ず試すこと(性能が主):
  - 本番ビルドで、初回表示・全件の並べ替え・列フィルター・全体の検索・`Ctrl+End` / `Ctrl+Home`・縦と横の大きな移動と少しずつのスクロール(1 回あたりの JS の時間とフレームの落ち)・1 セルの編集の確定・貼り付け 1,000 セル・元に戻す の時間を 2 回以上。
  - **長く使ったとき**: 10 分以上、スクロール(縦・横)・並べ替え・絞り込み・編集・ポップアップの開閉・検索・グループの開閉・行の更新を混ぜて続け、1 分ごとに GC 後の JS ヒープ・DOM のノードの数(`Performance.getMetrics` の `Nodes`)・window / document のリスナーの数(`DOMDebugger.getEventListeners`)を記録する。増え続けるか。グリッドのマウント / アンマウントの繰り返し 30 回も。
  - **1.0.0 との比べ**: 同じアプリ(1.0.0 にある props だけ)を `@ishibashi0112/spreadsheet-grid@1.0.0`(npm)で別のディレクトリに作り、上の時間を交互に測って比べる。1.21.1 とも比べられたらなおよい。遅くなった操作があれば、どの版から遅くなったかを版を変えて絞る(`npm view @ishibashi0112/spreadsheet-grid versions`)。
  - React 18 の StrictMode で警告が出ないか、ref の命令的ハンドルが効くか。

## P4. 顧客台帳(serverSide)(ポート 5504)

- 構成: Vite + React 19 + TypeScript + **HeroUI v3**(グリッドのテーマ `themes/heroui.css`)、npm。日本語と英語の切り替え。
- 顧客 80,000 件をブラウザの中の擬似サーバー(遅延 200〜1500ms、ときどき失敗、ガイド ssrm のとおり)に置き、`dataSource` の `getRows` と `updateRows`(書き戻し・失敗の巻き戻し)。`serverSideRefetch="keep"`、見出しのフィルター欄、詳細フィルター(`query.advancedFilter` をサーバーで解釈する)、列のグループ、展開行、`loading`、複数の範囲の選択と Excel のキー(`Ctrl+D` の書き戻し)、標準の右クリック(serverSide で出る項目と出ない項目)、検索と置換(serverSide で使えるかをドキュメントで確かめて)、`/ai` の `GridAskBar`(`ask` は決まった文に構造化出力の形で答えるモック)と `useGridAgentTools`(モックのエージェントが `get_view` → `set_view` → `read_rows` → `write_cells` の `dryRun` → 書く、を呼ぶ)、`getExportData` の `unloadedRows`。
- 必ず試すこと: 取り直しの間の編集とスクロール・保存の待ちの間の並べ替え・書き戻しの失敗と巻き戻しの後の画面と `getState()`・取得の失敗と `retryServerSideLoads()`・詳細フィルター + 見出しの欄 + 列フィルターがサーバーへ渡る形・AI が見せない列(`columnHints` の `false`)を読めないか・エージェントの書き込みの元に戻す・英語に切り替えたときの文言。

## P5. 在庫と発注(Solid 2.0)(ポート 5505、本番は 5515)

- 構成: **Solid 2.0(最新の 2.x)** + Vite + `@solidjs/vite-plugin`(ドキュメント solid/installation のとおり)、npm。日本語。`@ishibashi0112/spreadsheet-grid-solid` の tarball。
- 3 つの画面で行の持ち方を変える: ① signal の行(`createSignal`)、② `createStore` の行と `reconcile`、③ 非同期の行(サーバーから読み直す。ガイドどおり `rows={latest(rows)}` の形と、使わない形)。機能を重ねる: ツリーデータ・変更の追跡(`rows` / 差分)と元に戻す / やり直す・ページ送り・セルの結合・行単位の編集・入力行・複数の範囲の選択・検索と置換・見出しのフィルター欄・詳細フィルター・メモ・標準の右クリック・印刷・`/ai` の `createGridAsk` と `createGridAgentTools`。
- 必ず試すこと: 開発時のコンソールに出る Solid の知らせをすべて記録(どの操作で出るか)・3 つの行の持ち方で編集 / 元に戻す / 外からの差し替え / 保存の後に画面と store の値と `getChanges()` が合うか・非同期の行の読み直しの間の編集・`action` の中で行を変える・長く使ったときのメモリ(縦と横のスクロール・select エディタやポップアップの開閉を 100 回ずつ・マウント / アンマウント 30 回で GC 後のヒープが増え続けないか)・本番ビルド(`vite build` + `vite preview`)で同じ操作。できれば、同じ表を React 版でも作り、同じ操作の通知の順番と DOM の違いを比べる。

## P6. 1.0 から 2.0 へ上げる(ポート 5506 / 5516 / 5526)

- 構成: 1.0.0 の時点の点検で作った実アプリのソースの写しが `/tmp/dogfood/P6/from-1.0/` にある(A = 経費精算・Vite + React 19 + Tailwind v4 / B = 株価ボード・英語・`highlightChanges` / H = WBS・Mantine v8・行グループ・展開行の中の入れ子のグリッド)。`node_modules` は消してある。どれも利用者のコード(ライブラリのソースではない)。
- やること: 各アプリを ① npm の `@1.0.0` で入れて動かし、決まった操作(キー・マウス・貼り付け・フィルター・並べ替え・編集・元に戻す・エクスポート・`getState()`・メニュー)を Playwright の台本で流して、DOM・通知(コールバックの順番と引数)・`getState()`・エクスポートの中身・スクリーンショットを記録する。② ドキュメントの `migrate-2.mdx` と CHANGELOG(1.0.1〜2.0.0)だけを頼りに tarball の 2.0 へ上げ(型エラー・直す必要のあった所を記録)、同じ台本を流して比べる。③ 違いを 1 つずつ「CHANGELOG / 手引きに書いてある意図した変化」か「書いていない変化(= 所見)」に分ける。書いていない変化は 1.21.1 でも同じかを確かめ、どの版からかを絞る。
- あわせて: 型(`tsc -b` を TypeScript 5.8 と最新で)、React 18.3 へ下げても 2.0 が動くか(1 本で)、本番ビルドの JS の大きさの 1.0.0 との差。
