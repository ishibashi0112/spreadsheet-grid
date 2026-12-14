# 詳細フィルターと印刷(1.21.0)

計画は「足りない 12 の機能の計画と方針」https://claude.ai/artifact/BDbEThVXGRoUxnDWaJK5VF の 1.21.0(計画の最後の版。数式と serverSide のグループ・ツリーは保留のまま)。2026-12-14 02:23Z にユーザーが「1.21.0について、プレビュー作成から進めてもらいたいです。」と頼み、作る前の見本 https://claude.ai/artifact/JY3qLBoWY27mE5LY7itMV6 (プロジェクトのフォルダの `advanced-filter-print-1.21.0/preview.html`)の 9 つの選択に、10:22Z(19:22 JST)にユーザーがカードで「すべておすすめで進める」と答えた(= 9 つともおすすめ + 作り始めてよい)。

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 0 | ベースライン・作り方 | 済み(下の「ベースライン」「作り方」) |
| 1a | core: 詳細フィルターの形・状態・評価の段・serverSide の口・要約の文・組み立ての下書きの操作 | 済み(`logic/advancedFilterShape` / `advancedFilter` / `advancedFilterSummary` / `advancedFilterDraft`・`engine/advancedFilterStage`・reducer の `filter/setAdvanced`・状態の読み書き・AI は変えずに残す。React 版・Solid 版は機能の部品の登録だけ。単体テスト 4 ファイル 41 件) |
| 1b | core: 印刷の表(エクスポートの行の範囲の決め方を使う)・HTML・確かめの画面・印刷の命令・`Ctrl+P` | 済み(ハンドルの `print(options?)` → `{ status, rowCount }`・型 `GridPrintOptions` / `GridPrintScope` / `GridPrintStatus` / `GridPrintResult`。`engine/exportCommands` の `buildPrintSource`(エクスポートと同じ範囲の解決 + ラベル行・小計の行・固定行・合計行・木の深さ・結合)、`logic/printDocument`(印刷の表・ページ・要約の行)、`logic/clipboardHtml` を書式つきのコピーと共通の部品に分けた(コピーの出力は不変)、`controllers/printController`(確認の `<dialog>`・見えない枠・紙の幅に収める・`isPrintShortcutEvent`)、`engine/printCommands`(5,000 行を超えたら確認・50,000 行を超えたら案内・1 度に 1 つ)、core `GridCoreFeatures.print` と代役。React 版・Solid 版は機能の部品 `printFeature` の登録と、機能の無い構成の `print()` の開発時の警告だけ。詳細フィルター・印刷の公開型を React 版・Solid 版の入口から出す。単体テスト 3 ファイル 22 件。全体 4,448 件・Solid 版 542 件(1 回目は 1 件落ち、2 回目は全部通過 = 時間の揺れ。段 3 で見直す)) |
| 2 | React 版(組み立ての画面・チップ・ツールパネルの幅・`print()`・`printShortcut`・`/lite` の部品) | 済み(props `enableAdvancedFilter` / `printShortcut`・ハンドル `openAdvancedFilter()`。組み立ての画面は後から読むかたまり `view/AdvancedFilterBuilder`(機能の部品の `AdvancedFilterSection` が読む。`preloadGridPopups()` にも入る)、下書きの置き場は core `engine/advancedFilterDraftStore`、選ぶ条件の候補は core `logic/advancedFilterChoices`。ツールパネルは `wide`(560px・高さの上限 640px・狭い画面は画面の幅 - 16px)、フィルターのタブの件数に 1 を足す。チップのバーにチップ「詳細」(押すと組み立ての画面・× で外す・ツールチップは要約の全文)、上部バーの「絞り込み: …」に「詳細」。行パイプライン・差分の表示・ツリーの絞り込み・serverSide の query・相対日付のキーへの配線、`print()` の要約の詳細フィルター、`Ctrl+P` は表の中だけ・IME の変換中は見ない。機能の無い構成の警告(`enableAdvancedFilter` / `printShortcut`)。結合テスト 15 件(`SpreadsheetGrid.advancedFilter.integration.test.tsx` 11 件・`GridShell.features.integration.test.tsx` 4 件)と単体テスト 5 ファイル。全体 4,477 件) |
| 3 | Solid 版(同じ)+ React 版と比べるテスト | 済み(組み立ての画面 `view/AdvancedFilterBuilder`(React 版と同じ DOM。後から読むかたまり、`AdvancedFilterSection` が読み、`preloadGridPopups()` にも入る)、チップ「詳細」(`GridFilterChipBar` の `advanced`)、フィルターのタブの組み立ての画面(`FilterManagementPanel` の `advancedSection`)、ツールパネルの `wide`、行の並び・差分の表示・ツリーの絞り込み・serverSide の query・相対日付のキー(`primitives/filterOrder`)への配線、タブの件数、上部バーの要約、`openAdvancedFilter()`、`print()` の要約の詳細フィルター・条件付き書式・全体の検索、`printShortcut` の `Ctrl+P`、機能の無い構成の警告。Solid 版には遅らせた値が無いので行の並びは今の詳細フィルターで決める。React 版と比べるテスト `parity/advancedFilterPrint.parity.test.tsx` 7 件(組み立て・下書き・元に戻す・適用・「を含まない」・まとまり・すべて消す・選ぶ条件の候補・列フィルターとの「かつ」・タブの件数・パネル / バーの「すべてクリア」・チップ・下書きを捨てる・フォーカス・`print()` の印刷のページ・`Ctrl+P`・機能が無い表)と警告の 1 件。Solid 版 551 件・SSR 13 件・型の検査が通過) |
| 4 | ドキュメント(日英)・CHANGELOG・Skill・ガイド 2 本・デモ・プレイグラウンド・型のテスト | 済み(API リファレンス(日英。props `enableAdvancedFilter` / `printShortcut`・ハンドル `openAdvancedFilter()` / `print()`・節「詳細フィルター」「印刷」・型・文言の表(組み立て 29・チップ 6・条件 4・印刷 12・AI 1)・`Ctrl/Cmd+P`・serverSide の query・AI の道具)とそこから作るサイトの API のページと JSDoc、ガイド `guides/advanced-filter` / `guides/print`(日英。デモ `advanced-filter-demo` / `print-demo`)、ほかのガイドからのつなぎ(filter-sort・header-filters・keyboard・ssrm・export・rich-copy)、プレイグラウンドの切り替え 2 つとボタン 2 つ、README(英日)、Skill(React 版・Solid 版)、CHANGELOG の「未リリース」、`type-tests/src/advancedFilterPrint.tsx` と Solid 版の同じもの。使っていない文言のキー `printClose` を外し、型の上の `//` のメモを実装に合わせた。ドキュメントの「下部バーの要約」は上部バーの誤り(直した)。確かめ: tsc・eslint・`vp test` 4,477 件・Solid 版の型の検査・Skill のテスト・`build:lib`・`types:check` 21 通り・サイトの `next build`、作ったサイトで 2 つのデモを日英で動かした(詳細フィルターの例で 80 → 32 行・チップ「詳細」・組み立ての画面、`print()` → `opened` 36 行)。段 5 へ回す気づき: 組み立ての画面で「のどれか」の条件の候補のボタンが 2 行になると、その条件の × が候補の下の行へ落ちる) |
| 5 | 別視点の見直し(2 系統)の修正 | 済み(下の「別視点の見直し(段 5)」。詳細フィルター系 QA と印刷系 QB の所見と段 4 の気づき S5-1 をすべて直した。足したテスト: core 4 ファイル(下書きの読み直し・選び直し・読めない値・複数選択の「いずれでもない」・効かない条件を落とす・`filter/setAll` の参照・小計の集計・合計行の線・チェックボックス・行の数の区切り・データの行が無いとき・serverSide の読み込んだ行・確認の画面の `Ctrl+P`・幅の固定・枠のフォーカス)、React 版の結合 5 件、Solid 版と比べるテスト 1 件。確かめ: tsc 2 つ・eslint 0・`vp test` 4,496 件・Solid 版の型の検査 / 552 件(並行して回した 1 回目に `rowModels.parity` のラベル行の 1 件がスクロール中の印の時間の揺れで落ち、1 本だけ回し直して 9 / 9)/ SSR 13 件・`build:lib`・`types:check` 21 通り・サイトの `next build`。大きさは full 297.02 / solid-full 320.90KB(上限は段 8 のカード。目安 300KB の中)) |
| 6 | ハーネス `t-advanced-filter-print.mjs`(React 版・Solid 版 × Chromium / Firefox / WebKitGTK)・実アプリ 6 本の点検と修正(`audit/dogfood/2026-12-14-advanced-filter-print/`) | まだ |
| 7 | `audit:test` 全体・1.20.0 との回帰比較(`t-diff.mjs`)・全ゲート・大きさ・PR | まだ |
| 8 | 大きさの上限(マージのカードで聞く。1.21.0 までの全部入りの目安は 300KB)・CLAUDE.md の記録 | まだ |

## 決めたこと(見本の 9 つの選択。すべておすすめ)

| 番号 | 場面 | 決まり |
| --- | --- | --- |
| 1 | 詳細フィルターとほかの絞り込み | A: 列フィルター・見出しのフィルター欄・全体の検索と「かつ」で重なる(どれも効いたまま) |
| 2 | 条件の形 | A: 2 段(条件と、1 段のまとまり)。もっと深い形は API で渡せて評価もするが、画面では読むだけ |
| 3 | 組み立てる場所 | A: ツールパネルの「フィルター」のタブ(`enableAdvancedFilter` の表はパネルを 560px に広げる) |
| 4 | 表に効かせる時 | A: 「適用」を押したとき(下書きはパネルを閉じても残る。「元に戻す」で適用中の形へ) |
| 5 | 否定の条件 | B: 詳細フィルターだけに「含まない」「等しくない」「いずれでもない」を足す(列フィルターの画面は変えない) |
| 6 | 横に長い表の印刷 | A: 用紙の幅に合わせる(文字の列は折り返し、それでも入らなければ字を小さく) |
| 7 | 印刷の見出し | B: 題名 + 絞り込みの条件・行の数・日時の 1 行(`summary: false` で消す) |
| 8 | 印刷の色 | A: 画面の色のまま(`print-color-adjust: exact`、ダークの表もライトの色) |
| 9 | `Ctrl+P` | B: 表の中の `Ctrl+P`(Mac は `⌘P`)で表を印刷する opt-in の prop `printShortcut`(`excelShortcuts` には入れない) |

計画で決まっていること: `enableAdvancedFilter` / チップは 1 つ「詳細: …」/ serverSide は `query.advancedFilter` / ハンドルの `openAdvancedFilter()` / `print({ scope: 'view' | 'selection' | 'page', ... })` / 印刷の表は書式つきのコピーと同じ見た目(core `logic/clipboardHtml`)/ 見出しはページごとに繰り返す / 結合は保つ / 5,000 行を超えたら確かめる / 50,000 行を超えたら止める。どれも opt-in で `/lite` の部品(`standardFeatures` には入れない)。

## ベースライン(段 0。main 6ea8648 = 1.20.0 + PR #112 の依存の更新)

- `tsc -b` 0 / `tsc -p tsconfig.vitest.json` 0 / eslint 0 problems / `vp test` 全部通る / `build:lib` 0。
- `size:check`: full 289.02 / lite 133.88 / standard 163.08 / ai 15.07 / ai-agent 17.93 / solid-full 312.26 / solid-lite 143.34 / solid-standard 176.40 / solid-ai 15.74KB(上限 290.0 / 135.0 / 164.2 / 15.6 / 18.1 / 313.1 / 144.1 / 177.2 / 16.3)。PR #112(vite-plus 1.10)で 1.20.0 の実測より少し小さくなった。
- Solid 版の typecheck 0。

## 作り方

### 詳細フィルターの形(公開の型)

```ts
type GridAdvancedFilterCondition = { columnKey: string; filter: ColumnFilterValue; not?: boolean | undefined };
type GridAdvancedFilterGroup = { join: ColumnFilterJoin; items: GridAdvancedFilterItem[] };
type GridAdvancedFilterItem = GridAdvancedFilterCondition | GridAdvancedFilterGroup;
type GridAdvancedFilter = GridAdvancedFilterGroup; // 一番外のまとまり
// GridFilterState.advancedFilter?: GridAdvancedFilter | null | undefined(無いときは項目ごと省く。null は applyState で外すとき)
// ServerSideQuery.advancedFilter?: GridAdvancedFilter | undefined
```

- 条件の中身は列フィルターと同じ記述子(`ColumnFilterValue`)。評価も列フィルターと同じ述語(core `logic/filtering` の `compileSingleColumnFilter`)を使い、`not` で裏返す。列フィルターの型と画面は変えない(選択 5 の B)。
- 組み立ての画面が作る形: 文字の列 = `{ kind: 'text', value, mode }`(「含まない」= 含む + `not`、「等しくない」= 等しい + `not`)/ 数の列 = `{ kind: 'number', raw, parsed }`(「≠」は `parsed` の `!=`)/ 日付の列 = `{ kind: 'dateSet', condition, set: null }` / 選ぶ列 = `{ kind: 'set', values }`(「いずれでもない」= `not`)。
- 何段でも評価する(`and` = すべて、`or` = いずれか)。画面で触れるのは 2 段まで(3 段目からは要約を読むだけ・消すことはできる)。
- 正規化: 効いていない条件(値の無い条件)・無い列の条件・空のまとまりは落とし、何も残らなければ「詳細フィルターなし」(状態から項目ごと消す)。列を消したらその列の条件も消す(列フィルターと同じ reducer の `columnWidths/reconcile`)。
- パッチ(`applyState`): `filters.advancedFilter` を書けばその値(`null` で外す)、`filters.columnFilters` だけ書けば詳細は外す(1.20 の `getState()` の値を戻すと詳細フィルターの無い表になる)、どちらも書かなければ今のまま。保存値の読み直しは形を検査して複製する(16 段まで・壊れた条件と空のまとまりは捨てる)。
- AI(ことばで絞り込み・エージェントの道具)は詳細フィルターを変えない(replace のときは「詳細フィルターは残しました」と知らせる。`get_view` の `otherFilters` に 1 と数える)。
- 状態: action `filter/setAdvanced`。`filter/resetAll` は詳細も消す、`filter/setAll`(`applyState`)は詳細も入れ替える。`getState()` / `onFiltersChange` / `initialState` / `applyState` に `filters.advancedFilter`。フィルターのタブの「すべてクリア」は列フィルターだけを外し(詳細フィルターは自分の節の「すべて消す」→「適用」かチップの × で外す)、チップのバーの「すべてクリア」は列フィルターと詳細フィルターを外す(全体の検索はどちらも残す。今までどおり)。
- 行パイプライン: 列フィルターの段の後に詳細フィルターの段(core `engine/advancedFilterStage`。結果が前と同じなら前の参照を返すのは列フィルターの段と同じ)。差分の表示の削除の行・ツリーデータの絞り込みの印・serverSide の `query.advancedFilter` と queryKey・相対日付の範囲のキーにも入れる。
- 機能の部品: core `GridCoreFeatures.advancedFilter`(段を作る)、`/lite` の `advancedFilterFeature`(`filteringFeature` も要る)。
- 要約の文: `金額 ≥ 1,000,000 かつ (地域 = 東京・大阪 または 担当 が「佐藤」を含む)` の形(列フィルターの要約の文言を使う)。チップ「詳細: …」1 つ(× で消す・押すと組み立ての画面)。フィルターの管理の一覧には出さない(上部バーの「絞り込み: …」とフィルターのタブの件数に入る。段 5 で記録を実装に合わせた)。
- 組み立ての画面: ツールパネルの「フィルター」のタブの下に「詳細フィルター」の節。上に「ほかに列のフィルター N 件と全体の検索が「かつ」で効いています」、「[すべて / いずれか] の条件に合う行」、条件の行「[列][条件][値][×]」、まとまり「まとまり: [すべて(かつ) / いずれか(または)] に合う ×」、「+ 条件」「+ まとまり」、下に「元に戻す」「すべて消す」「適用」。値の入っていない条件は使わない(列の枠を点線)。下書きは作ったときの詳細フィルターと組みで控え、詳細フィルターがほかの所(チップの ×・`applyState`・すべてクリア)で変わったら捨てる(1.17.0 の見出しのフィルター欄の打ちかけと同じ)。選べる列は見えている列とグループ元の列(隠した列は新しい条件に出さない = AG Grid の `includeHiddenColumnsInAdvancedFilter` の既定と同じ。隠した列の条件が適用中なら、その条件の列の欄にだけ出す = 段 5)。下書きの操作は core `logic/advancedFilterDraft`(React 版・Solid 版で同じ)。選べる列は `filterType` のある列(custom は除く、`'auto'` は列フィルターと同じ決め方)。選ぶ列の候補はエディタの候補か、読み込んだ行の値(多いときは先頭だけ)。

### 印刷

- `print(options?): Promise<GridPrintResult>`(`{ status: 'opened' | 'cancelled' | 'tooMany' | 'empty' | 'unavailable'; rowCount }`。`'opened'` = ブラウザの印刷の画面を開けた(印刷したかはブラウザが教えないので分からない。段 1b で `'printed'` から改名))。`scope`(既定 `'view'`)・`title`・`orientation`・`columns`・`includeColumnGroups`・`includeTotalRow`・`summary`。既定は画面で見えているもの(列のグループ・合計行・グループ行・ラベル行を含む)。
- 行の範囲はエクスポート(core `engine/exportCommands`)の決め方を使う(ページ送り・複数の範囲・グループ・ラベル行・結合・合計行)。serverSide は読み込んだ行だけ(案内を出す)。
- 表は書式つきのコピー(`logic/clipboardHtml`)と同じ見た目の `<table>`。`<thead>` で見出しをページごとに繰り返す。文字の列は折り返し(`min-width: 5.5em`)、ほかは折り返さない。それでも用紙の幅を超えたら字を小さく(見えない iframe の中で用紙の幅で測る)。
- 上に題名と「条件 · N 行 · 日時」の 1 行(`summary: false` で消す)。色は書式つきのコピーと同じライトの色で `print-color-adjust: exact`。`@page` の向き。
- 5,000 行を超えたら表の中の確かめの画面(続ける / やめる。`Esc` でやめる)、50,000 行を超えたら止めて案内。
- 印刷は見えない iframe で開く(core `controllers/printController`)。`printShortcut` は表の中の `Ctrl+P` / `⌘P` で `print({ scope: 'view' })`。
- 機能の部品: core `GridCoreFeatures.print`、`/lite` の `printFeature`。

## 別視点の見直し(段 5)

段 4 の後のコミット(d81b619)を、作った流れを知らない 2 つの見直し(詳細フィルター系 = QA、印刷系 = QB)にかけた。どちらもコードとドキュメントを読み、表で動かした。所見の文の一部はこの記録を書く前に失われたので、番号は直したものが分かるものだけ書き、ほかは中身でまとめる(番号を作らない)。

### 詳細フィルター(QA)

| 番号 | 所見 | 直したこと |
| --- | --- | --- |
| QA-3 | 状態の読み直し(`applyState` / `initialState` の値)で、効いていない条件(値の無い条件)が残り、件数やチップに数えられる | `logic/gridState` の `readAdvancedFilterGroup` が `isActiveColumnFilterValue` で効かない条件を落とす |
| QA-4 | 選ぶ条件の空のセルの候補が `localeText` の `blank` を使わず既定の「(空白)」のまま | 組み立ての画面(React 版・Solid 版)の候補の名前を表の文言 `blank` に |
| QA-7 | `applyState` のたびに中身の同じ詳細フィルターでも新しい参照になり、組み立ての下書きが捨てられる | reducer の `filter/setAll` は中身が同じなら今の参照を残す |
| QA-8 | 「適用」「元に戻す」の後、押せなくなったボタンにフォーカスが残る(キーボードで迷う) | 次のフレームで最初の操作(つなぎ方の選択・「+ 条件」・見出し)へ移す。見出しは `tabIndex={-1}` |
| QA-9 | 読めない値でも列の選択に `aria-invalid` が付き、どこが悪いか読み上げで分からない。条件の行にまとまりの名前が無い | 値の欄だけ、読めない文字(数・日付)のときに `aria-invalid`(core `isAdvancedFilterDraftValueUnreadable`)。条件の行を `role="group"` + 名前「条件 N」(文言 `advancedFilterConditionGroup` を足した = 組み立ての画面の文言は 30 キー) |
| QA-10 | 列のグループに同じ名前の列があると、チップの要約でどの列か区別できない(ほかのチップ・パネルは道筋「Q1 › 差」を出す) | `describeAdvancedFilter` に列の名前の表を渡せるようにし、チップはほかの所と同じ名前(道筋つき)で書く |
| (中身) | 列を隠すと、その列の適用中の条件の列の欄が空になり、触ると別の列の条件に変わる | 隠した列は新しい条件の候補には出さず、その列の条件の欄にだけ出す(React 版・Solid 版)。グループ元の列でない隠した列もシェルが渡す |
| (中身) | 下書きが列の種類の変化(`columns` の差し替え)に付いていかない | core `reconcileAdvancedFilterDraft`: 元の条件のある行は読み直し(読めなければ読むだけの行)、元の無い行は条件を既定に戻し値を空に。変わらなければ同じ下書きを返す |
| (中身) | 複数選択(`multiple`)の列の「いずれでもない」が `set` の `exclude` で、値の一部だけ当たる行を残す / 空のセルの扱いが列フィルターと違う | 「いずれでもない」は `{ kind: 'set', mode: 'include', values }` + `not: true`(「いずれか」の裏返し)。読み直しは include + not と exclude の両方を「いずれでもない」に。exclude + not は読むだけの行。ドキュメントに空のセルの決まりと serverSide の形(SQL の NULL の注意)を書いた |
| (中身) | ドキュメントが「フィルターの管理の一覧に 1 行」「下部バー」と書いていた(実装は一覧に出さず上部バー) | API リファレンス(日英)・ガイド・CHANGELOG・文言の表の説明を実装に合わせた |

### 印刷(QB)

| 番号 | 所見 | 直したこと |
| --- | --- | --- |
| QB-1 | 印刷の画面を閉じた後、フォーカスが body に落ちる(表のキーが効かない) | 見えない枠を開く前のフォーカスを控え、外すときにフォーカスが枠・body・無しのときだけ戻す。`remove()` は 2 回目は何もしない |
| QB-2 | serverSide で読み込んでいない行も行の数に入り、上限を超えて止まる / 確認が出る | 読み込んだ行だけを数える(読み込んでいない行は要約に「読み込んでいない N 行は入っていません」) |
| QB-3 | 行グルーピングの小計の行の集計の列が生の値(書式も種類もない) | 小計の行の集計の列は合計行と同じ書式(合計以外は「平均」などを前に) |
| QB-4 | 編集中の `Ctrl+P`(`printShortcut`)で打ちかけが入らないまま印刷される | 打ちかけを確定してから次のタスクで `print()`(React 版・Solid 版) |
| QB-5 | 合計行の上の太い線が `<style>` の規則で、セルの style の罫線に負けて出ない | セルの style に `border-top-width:2px` |
| QB-6 | 字を小さくしても入らない表を `zoom` で縮めると、幅いっぱいの表が広がり直して右が切れる | 縮める前に表の幅を測った幅に固定(`max-width: none`) |
| QB-7 | チェックボックスの列が `true` / `false` の文字で出る | 印刷の表だけ ✓ と空(書式つきのコピーは今までどおり) |
| QB-8 / QB-9 | 確認・上限・要約の行の数が区切りなし(`6000 行`)。固定行だけで本体の行が無い表が空の紙を開く。確認はデータでない行も数える | 行の数は 3 桁ごとに区切った文字(文言の `{count}` / `{limit}` は文字。英語の 1 行の判定も文字で)。本体のデータの行が 0 なら `'empty'`。確認と結果の `rowCount` はデータの行 |
| QB-11 | 確認の画面の中の `Ctrl+P` がブラウザの印刷を開く | 確認の画面の中では止める |
| (中身) | ドキュメントの誤り: データバーも印刷される(実際はチップとカラースケールだけ)・小計は `'view'` だけ・CSP の `'unsafe-inline'` が要ること・要約の例 | ガイド(日英)・API リファレンス(日英)を直し、印刷のデモの列をカラースケールに |

### 段 4 の気づき

| 番号 | 所見 | 直したこと |
| --- | --- | --- |
| S5-1 | 「のどれか」の条件の候補のボタンが 2 行になると、その条件の × が候補の下へ落ちる | × を値の欄の前(DOM の順)に置き、CSS で右端へ寄せる(`margin-left: auto`) |