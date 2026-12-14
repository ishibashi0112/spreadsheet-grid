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
| 6 | ハーネス `t-advanced-filter-print.mjs`(React 版・Solid 版 × Chromium / Firefox / WebKitGTK)・実アプリ 6 本の点検と修正(`audit/dogfood/2026-12-14-advanced-filter-print/`) | 済み(下の「実ブラウザの確かめ(段 6)」「実アプリでの点検(段 6b)」「段 6c の確かめ」。高 0・中 8 件・低と文書はすべて直し、`conditionsKept` と「記録だけ」は次の版の候補) |
| 7 | `audit:test` 全体・1.20.0 との回帰比較(`t-diff.mjs`)・全ゲート・大きさ・PR | 済み(`audit:test` 両版 2,035 / 2,035、新しい props を書かない表は 1.20.0 と差なし、100 万行の JS ヒープも 0.2MB 以内、ゲートは `size:check` の上限の判断を待つほか全部通る、ドキュメントの大きさの数字と `/lite` の表を今の dist の実測へ。下の「段 7 の確かめ」。PR #113) |
| 8 | 大きさの上限(1.21.0 までの全部入りの目安は 300KB)・CLAUDE.md の記録 | 上限は済み(2026-12-14 カードでユーザーの OK「実測 + 0.5KB に上げる」= full 298.4 / lite 136.5 / standard 166.4 / ai-agent 18.9 / solid-full 322.3 / solid-lite 145.9 / solid-standard 180.8KB。ai / solid-ai は上限の中。`scripts/size-budget.json` の `_note` と CLAUDE.md の大きさの文・「次の版 v1.21.0」・現状の行)。マージはユーザーの OK を待つ |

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

## 実ブラウザの確かめ(段 6)

ハーネス `audit/harness/t-advanced-filter-print.mjs`(54 項目。`audit:test` に入れた): 組み立て(列・条件・値・まとまり・否定・空白・数の境・日付の範囲)・「適用」までは表が変わらない / 適用で通知 1 回・下書きを残す / 捨てる・チップ「詳細」と × ・2 つの「すべてクリア」・隠した列の条件・`applyState` / `getState()`・キーボードだけの組み立て・IME の変換中の `Enter`・狭い画面(380px)で × が候補の下へ落ちない・`print()` の `scope` 3 つ・要約・合計行・確認の画面(5,000 行)と `Esc`・上限(50,000 行)・印刷の後のフォーカス・`printShortcut` の `Ctrl+P`(書いた表 / 書いていない表)・例外なし。

| ブラウザ | React 版 | Solid 版 |
| --- | --- | --- |
| Chromium | 54 / 54 | 54 / 54 |
| Firefox 162(geckodriver) | 50 / 50(2 つ SKIP) | 50 / 50(同じ) |
| WebKitGTK | 50 / 50(同じ) | 50 / 50(同じ) |

段 6c で直した所の確かめを 14 項目足した(68 項目。下の「段 6c の確かめ」)。

SKIP: 380px の狭い画面(WebDriver は窓を約 500px より狭くできない)・書いていない表の `Ctrl+P` がブラウザへ渡ること(Chromium の CDP でだけ見られる)。ハーネスの書き方の注意: `filterType` の無い隠した列の条件は読むだけの行になる / 選ぶ条件の候補は列の `filterOptions` が無ければ生の値(列フィルターの画面と同じ)/ WebDriver は命令を 1 つずつ待つので、確認の画面を開いたままの `print()` の Promise を待たない(結果を `window.__lastPrintResult` に置いて読む)。

## 実アプリでの点検(段 6b)

pack した 1.21.0 の候補の tarball(1.20.0 の版の名前のまま)を入れ、6 本のアプリを npm の利用者の形(ドキュメントと型だけを見て)で作り、実ブラウザで操作した(共通の手順 `audit/dogfood/2026-12-14-advanced-filter-print/BRIEF.md`、アプリのソースも同じ所。node_modules・ビルドの出力・スクリーンショット・PDF は除く)。

| アプリ | 中身 |
| --- | --- |
| AF1 | 売上の分析表(Mantine 8・保存した絞り込み・Modal の中の表・印刷のメニュー・`printShortcut`) |
| AF2 | 英語の案件一覧(Next.js 16 + `/lite` + `localeTextEn`・Tailwind v4・Mac のキー・スマホの幅) |
| AF3 | 大きな明細(100 万行 × 組み合わせ・React 18.3・キーボードと読み上げ・axe) |
| AF4 | serverSide の顧客台帳(`query.advancedFilter`・読み込んだ行の印刷・ことばで絞り込み・エージェントの道具) |
| AF5 | 設備の点検記録(Solid 版。store と signal の行・ダーク) |
| AF6 | 1.20.0 からの上げ(新しい props を使わない表の回帰)と Vitest + Testing Library のテスト |

結果: 高は 0 件。新しい props を使わない表は 6 本とも 1.20.0 と同じに動いた(AF6 は同じアプリを 1.20.0 / 候補で動かした比較、ほかも 1.20.0 との比較)。中 8 件(同じ所見をまとめた数)と低・文書。報告の文はこの記録に要点だけを書く(番号は報告のもの)。

### 中

| ID | 内容 | 対応(段 6c) |
| --- | --- | --- |
| AF1-01 / AF3-02 / AF2-02 | 印刷の合計行・小計の行の数が折り返す(集計のセルに折り返さない指定が無い) | 直した(合計行・小計の行の集計のセルは折り返さない = `logic/printDocument`) |
| AF4-01 | 日付のエディタの無い日付の列(`filterType: 'date'` の文字の日付)が印刷で折り返す | 直した(印刷の表では `filterType` が数・日付の類の列の文字の値も折り返さない = `logic/clipboardHtml` の `PRINT_NO_WRAP_FILTERS`) |
| AF1-02 / AF3-05 / AF4-07 | 行の多い表の印刷で画面が 5〜20 秒止まる(紙の幅に収めるときに表の全体を最大 6 回測る) | 直した(紙の幅に収めるのは見出しと先頭の 20 行・合計行の見本の表で測り、決めた字の大きさと幅を本物の表へ 1 回で写す = `controllers/printController` の `fitPrintTable`。測る前に案内「印刷の準備をしています…」を出す = 文言 `printPreparing`) |
| AF3-01 | `spanRows` の表の印刷で 1 ページ目が空になり、続きのページの結合の値が無い | 直した(縦の結合は 8 行ごとに区切り、区切りの先頭の行にも値を書く = `PRINT_ROW_SPAN_CHUNK`。行は `break-inside: avoid` のまま) |
| AF2-01 / AF3-04 | Tailwind v4 の preflight の下で、確認の画面(`<dialog>`)が左上に寄る | 直した(`.ssg-print-confirm` に `margin: auto`) |
| AF2-02 / AF1-08 / AF3-03 | 印刷の `overflow-wrap: anywhere` で英単語が途中で切れ、字を小さくする前に折り返してしまう | 直した(`overflow-wrap: break-word` = 単語の途中では、1 語が列の幅に入らないときだけ切る) |
| AF2-03 / AF4-03 | 組み立ての画面の幅: 英語の条件の選択(108px)で "Greater than or equal to" が切れる・「のどれでもない」が切れる・まとまりの中の日付の範囲の欄が 71px・「適用」の帯が下に留まらない | 直した(条件の選択は中身の幅・日付の欄は 8.75em 以上・範囲の 2 つの欄は入らなければ次の段の幅いっぱい・「適用」の帯は `position: sticky` で下に留める) |
| AF1-03 | `columns` から列を外すと、その列の条件が「いずれか」のまとまりからも黙って消える(絞り込みの意味が変わる) | 直した(開発時の警告 = core `logic/advancedFilterWarnings` の `warnAdvancedFilterRemovedColumns`。ドキュメントに「外さずに `visible: false`」) |

### 低と文書

| ID | 内容 | 対応(段 6c) |
| --- | --- | --- |
| AF5-04 / AF2-05 / AF4-10 / AF6 | 値の欄の `Enter` で適用したい(IME の変換中は除く) | 直した(値の欄の `Enter` で「適用」。読めない値・変換中は何もしない) |
| AF1-06 / AF3-09 / AF4-10 / AF5-03 / AF6-05 | 「+ 条件」「+ まとまり」の後のフォーカスが足した行へ移らない | 直した(下書きの置き場がフォーカスの求め `focusRequest` を持ち、画面が描いた後に足した行の列の選択へ = core `utils/advancedFilterFocus`) |
| (同じ報告) | 「のどれか」の行の `Tab` の順が 列 → 条件 → × → 候補(× を前に置いたため) | 直した(DOM は候補 → ×、見た目は `order` で × を 1 段目の右端のまま) |
| AF2-04 / AF5-06 | × で行を消した後・開いたまま下書きが捨てられた後のフォーカス | 直した(消した行の次 → 前 → まとまり → 「+ 条件」の順 = `resolveAdvancedFilterFocusAfterRemove`。捨てられたときは最初の操作の所) |
| AF5-01 | Solid 版の開発時の診断 `EFFECT_WRITES_OWN_SOURCE`(組み立ての画面のフォーカス)・2 回目の `openAdvancedFilter()` の `EFFECT_RELAY_TEAR` | 直した(フォーカスの求めは effect の中で置き場へ書かずに読む = `takeFocusRequest`。ハンドルの `openAdvancedFilter` は機能の有無で切り替えずにいつも渡す) |
| AF6-03 | 「を含まない」の set の条件の要約が「を含む ではない」 | 直した(否定の set は条件の名前の文言で書く) |
| AF3-06 | 候補が行を読む上限で切れたときも「候補は先頭の N 件です」 | 直した(読む行の上限で切れたときは別の文言 `advancedFilterChoicesPartial`「候補は先頭の 50,000 行から集めました」) |
| AF5-02 / AF3-10 | 読めない値の欄が赤い枠でなく、説明が読み上げられない・説明の文字の対比 2.56:1・見出しの段 | 直した(`aria-invalid` と赤い枠・`aria-describedby`・説明の文字は muted・見出しの `h3` をやめて題名の `div`) |
| AF2-06 / AF2-07 | 英語: 組み立ての画面の "Clear all" がほかの「すべてクリア」と同じ名前・否定の言い方のそろい | 直した("Clear conditions"・"Does not contain" ほか) |
| AF2-10 | Mac で `Ctrl+P` も表を印刷する(Mac の `Ctrl+P` は入力欄の「上の行へ」) | 直した(Mac は `⌘P` だけ = `isPrintShortcutEvent`) |
| AF5-09 | 組み立ての画面の先読み(`preloadGridPopups()` / 暇なときの先読み) | 確かめた(`preloadGridPopups()` に入っている。暇なときの先読みはしない = 機能を使う表だけが読む作り。ドキュメントに書いた) |
| AF2-08 / AF4-05 | 機能の無い構成の `openAdvancedFilter()`・読めない形の `applyState` の詳細フィルターを黙って捨てる(開発時の警告が無い) | 直した(開発時の警告 `warnOpenAdvancedFilterBlocked`(足りない機能・props を名指し)/ `warnUnreadableAdvancedFilter`(`applyState`・`initialState`)。`enableAdvancedFilter` はツールパネルの機能も要る = 機能の無い構成の警告の表に足した) |
| AF4-04 | ことばで絞り込みのバーが「詳細フィルターは残しました」を「使えなかった部分」の枠に出す・詳細フィルターが残っているのに「条件はすべて外れています」・エージェントの `set_view` が `dropped` に入れる | 直した(`readGridAskAnswer` の `kept`・セッションの `kept` はチップの下の文、すべて外したときは `allRemovedAdvancedFilter`、`set_view` の結果の `kept`。1.17.0 の `conditionsKept`(2 つ目の条件の列)は今までどおり `dropped` = 次の版の候補) |
| AF4-09 | serverSide の選ぶ列で `filterOptions` が無いと「候補がありません」だけ(列フィルターの画面は理由を出す) | 直した(serverSide の表は候補の下に `filterOptions` を書くよう案内) |
| 文書 | `printShortcut` の効く所(見出しのフィルター欄・上部バーの検索・ツールパネルは入らない)と「見えている行」の言い方(AF1-04 / AF2-09 / AF4-11 / AF5-07 / AF5-11 / AF3-12)・`showFilterChipBar` の行(AF5-12)・`onFiltersChange` の行に `advancedFilter`(AF5-13 / AF3-12)・2 つの「すべてクリア」・ツリーのガイド(AF3-12)・候補の上限のガイドと API リファレンスの食い違い(AF5-10 / AF6)・select の条件が `query.advancedFilter` では `kind: 'set'`(AF4-06)・テストの書き方(jsdom の `print()` は `'opened'`、HTML の確かめ方。AF6-01 / AF6-02)・`/lite` の大きさの「—」・`standardFeatures` の文・部品の数(AF2-11)・数の例(AF1-09)・先読み(AF5-09) | 直した(API リファレンス(日英)・ガイド advanced-filter / print / filter-sort / testing / tree-data / ai-filter / ai-agent(日英)・CHANGELOG。テストの書き方はガイド testing の「印刷のテスト」。`/lite` の大きさの「—」は段 7 で測って書く) |
| 記録だけ | 候補の中の検索・100 件の上限(AF3-07)・チェックボックスの候補 "true" / "false" と候補の順(AF3-08 / AF5-08。列フィルターと同じ)・serverSide の印刷の読み込んでいない所の印(AF4-02)と確認の文(AF4-08)・チップの × / すべてクリアの後のフォーカスが body(AF1-10 / AF3-11 / AF4-12 / AF6-04。1.20.0 から)・確認の画面の最初のフォーカス(AF1-07)・印刷の字体(AF5-14)・まとまりの中の条件の名前(AF3-09)・要望(serverSide の全部の行の `print({ rows })`・`printShortcut` のオプション / `onPrint`・隠した列を選べる設定・印刷の HTML だけを得る口) | 次の版の候補 |

### 段 6c の確かめ

- 段 6c で決めた所: 値の欄の `Enter` は「適用」と同じだが、読めない値の欄では何もしない(打った条件を落として適用しないように。見出しのフィルター欄の「読めない式は適用しない」と同じ考え)。ドキュメント(日英)と CHANGELOG もこの形。
- ハーネス `t-advanced-filter-print.mjs` に 14 項目を足して 68 項目(足した行・消した行の隣へのフォーカス・値の欄の `Enter`・読めない値の `Enter`・候補と × の読む順・赤い枠と説明・開けないときの警告・合計行の数・縦の結合の区切り・リセットの CSS の下の確認の画面)。

| ブラウザ | React 版 | Solid 版 |
| --- | --- | --- |
| Chromium | 68 / 68 | 68 / 68 |
| Firefox 162(geckodriver) | 64 / 64(2 つ SKIP) | 64 / 64(同じ) |
| WebKitGTK | 64 / 64(同じ) | 64 / 64(同じ) |

- ゲート: tsc 2 つ・eslint 0・`vp test` 4,524 件・Solid 版の型の検査 / 553 件 / SSR 13 件・`build:lib`・`types:check` 21 通り・`examples:check` 4 つ・サイトの `next build`。足したテスト: core `logic/advancedFilterWarnings`(9 件)ほか単体、React 版の結合(点検の直しの節)、Solid 版と比べるテスト 1 件(10 件に)。
- 大きさ(`size:check`。上限は段 8 のカード): full 297.85 / lite 135.96 / standard 165.86 / ai 15.45 / ai-agent 18.32 / solid-full 321.76 / solid-lite 145.35 / solid-standard 180.25 / solid-ai 16.15KB。ai-agent が上限 18.1KB を超えた分(段 5 の後に 18.23KB、段 6c の `kept` で +0.09KB)は段 7 で中身を見る。

## 段 7 の確かめ

- `audit:test` 全体(Chromium 158): React 版 2,035 / 2,035・Solid 版 2,035 / 2,035(41 本。1.20.0 の 1,967 + `t-advanced-filter-print.mjs` の 68)。React 版の 1 回目は `t-row-height-edit.mjs` の「高さ: 次の行は前の行の下端から」が 1 つ落ちた(1〜2px 手前)。高さが変わった行より下の行は transform の transition で滑り、300ms 待った時点ではまだ途中のことがある(1.20.0 のハーネスで同じ表を時間ごとに測ると同じ動き)。ハーネスの待ち方を、位置を比べる前に動き(`document.getAnimations()`)が終わるまで待つ形に直した(1.20.0 の作り方の問題で、ライブラリは変えていない)。直した後は 1 本で 4 回続けて 71 / 71。
- 新しい props を書かない表の回帰比較: `t-diff.mjs` の前の版と比べる形(`SSG_DIFF_HTML=1` = 描いた DOM の全体・通知の順番・作った行とセルの数まで)。1.20.0(main の 6ea8648)の作業ツリーのハーネスを 6177 / 6179 で立てて、今のハーネス 5177 / 5179 と比べた。ハーネスの表は `enableAdvancedFilter` / `printShortcut` を書いていない(`t-advanced-filter-print.mjs` だけが渡す)ので、詳細フィルターの段を通る行の並べ方・フィルターの状態の比べ方・エクスポートの行の範囲の決め方(印刷と共有)を通っても 1.20.0 と同じに描くかを見る。

| 版 | 差の無い列 | 差の出た列と切り分け |
| --- | --- | --- |
| React 版 | 既定の 5 シナリオ × 6 = 30 / 30、追加(groups / tree / autoheight / `basic&tc=1` / `basic&nr=1`)× 3 = 15 / 15、100 万行(`big`。選択の集計を切って 40 手)× 2 = 2 / 2 | 無し。1 回目の label 3(作った要素の数の記録の有無)と `basic&nr=1` 3(入力行のアクティブセルの `id` と `style` の属性の並び)は、1 本ずつ測り直すと差なし(`basic&nr=1` 3 は向きを入れ替えても差なし。1.20.0 どうしでもこの列は別の手で通知の時機の差が出る) |
| Solid 版 | 既定 30 / 30、追加 12 / 15、100 万行 × 2 = 2 / 2 | tree 1〜3: 開発時の警告 `HUGE_FAN_OUT`(`treeStage`)の文の中のソースの行番号だけ(1051 → 1094。文はほかに同じ。1.20.0 の比較でも同じ形)。1 回目の rowdrag 3 と `basic&nr=1` 2(`End` の後の行の `aria-readonly` の属性の並び)は 1 本ずつ測り直すと差なし。autoheight 3 は測り直しても `End` の手で作った行の数が違う(1.20.0 102 行に対し今 105〜114 行)が、今どうしでも同じ手で 111 行と 114 行の差が出て、今と 1.20.0 を入れ替えると差なし = 行の高さを測るフレームの区切りで変わる数 |

- 100 万行の表のメモリ(新しい props は書かない。GC の後の JS ヒープ / 要素の数): 読み込み後・並べ替え・列フィルター(50 万行)・解除・`Ctrl+End` / `Ctrl+Home` のどれも、1.20.0 と今の差は React 版・Solid 版とも 0.2MB 以内(React 版 189.7 → 190.4MB、Solid 版 191.2 → 192.0MB。要素の数は同じ)。
- 大きさ(esbuild): full 297.85KB(1.20.0 の 289.48KB から +8.37)・lite 135.96(+1.52)・standard 165.86(+2.20)・ai 15.45(+0.38)・ai-agent 18.32(+0.39)・solid-full 321.76(+9.21)・solid-lite 145.35(+1.83)・solid-standard 180.25(+3.64)・solid-ai 16.15。`standardFeatures` + `serverSideFeature` は 170.67KB、全部入りの後から読む部分は React 版 21.79KB・Solid 版 26.31KB(詳細フィルターの組み立ての画面が増えた)。`/lite` で足すと `advancedFilterFeature` は `filtering` + `toolPanel` の上で +1.1KB(+ 遅延 5.4KB。Solid 版 +0.85KB + 遅延 6.8KB)、`printFeature` は機能なしに +15.9KB(エクスポートの行の範囲と書式つきのコピーの HTML の表を使うので、`exportFeature` と `richCopyFeature` がある表では +7.8KB。Solid 版 +15.2KB / +7.1KB)。
- ai と ai-agent の +0.4KB は `/ai` が詳細フィルターを残す分(`gridAsk` の `cloneAdvancedFilter`・同じ見え方の判定で詳細フィルターも比べる・「詳細フィルターは残しました」の文言と `set_view` の `kept`)で、削れない中身。上限は段 8 のカードで聞く。
- ドキュメントの大きさの数字を今の dist の実測へ(README の英日・React 版と Solid 版の README・Skill・サイトのトップ・はじめるの注意・ガイド lite と ai-agent・API リファレンスの日英と `/lite` の表・`/ai` の大きさ・API リファレンスの Solid の注)。`/lite` の表は 43 の部品すべてを測り直した(`headerFilters` / `findReplace` / `diffView` / `standardContextMenu` / `advancedFilter` は要る機能の上に足したときの増え方。表の下の注にもそう書いた)。`/ai` の大きさの数字は 1.17.0 の値のままだった(`GridAskBar` 約 15.1 → 15.5KB・道具 約 17.5 → 18.3KB・両方 約 21.5 → 22.6KB)。