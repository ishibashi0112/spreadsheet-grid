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
| 5 | 別視点の見直し(2 系統)の修正 | まだ |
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
- 要約の文: `金額 ≥ 1,000,000 かつ (地域 = 東京・大阪 または 担当 が「佐藤」を含む)` の形(列フィルターの要約の文言を使う)。チップ「詳細: …」1 つ(× で消す・押すと組み立ての画面)、フィルターの管理の一覧にも 1 行。
- 組み立ての画面: ツールパネルの「フィルター」のタブの下に「詳細フィルター」の節。上に「ほかに列のフィルター N 件と全体の検索が「かつ」で効いています」、「[すべて / いずれか] の条件に合う行」、条件の行「[列][条件][値][×]」、まとまり「まとまり: [すべて(かつ) / いずれか(または)] に合う ×」、「+ 条件」「+ まとまり」、下に「元に戻す」「すべて消す」「適用」。値の入っていない条件は使わない(列の枠を点線)。下書きは作ったときの詳細フィルターと組みで控え、詳細フィルターがほかの所(チップの ×・`applyState`・すべてクリア)で変わったら捨てる(1.17.0 の見出しのフィルター欄の打ちかけと同じ)。選べる列は見えている列とグループ元の列(隠した列は出さない = AG Grid の `includeHiddenColumnsInAdvancedFilter` の既定と同じ)。下書きの操作は core `logic/advancedFilterDraft`(React 版・Solid 版で同じ)。選べる列は `filterType` のある列(custom は除く、`'auto'` は列フィルターと同じ決め方)。選ぶ列の候補はエディタの候補か、読み込んだ行の値(多いときは先頭だけ)。

### 印刷

- `print(options?): Promise<GridPrintResult>`(`{ status: 'opened' | 'cancelled' | 'tooMany' | 'empty' | 'unavailable'; rowCount }`。`'opened'` = ブラウザの印刷の画面を開けた(印刷したかはブラウザが教えないので分からない。段 1b で `'printed'` から改名))。`scope`(既定 `'view'`)・`title`・`orientation`・`columns`・`includeColumnGroups`・`includeTotalRow`・`summary`。既定は画面で見えているもの(列のグループ・合計行・グループ行・ラベル行を含む)。
- 行の範囲はエクスポート(core `engine/exportCommands`)の決め方を使う(ページ送り・複数の範囲・グループ・ラベル行・結合・合計行)。serverSide は読み込んだ行だけ(案内を出す)。
- 表は書式つきのコピー(`logic/clipboardHtml`)と同じ見た目の `<table>`。`<thead>` で見出しをページごとに繰り返す。文字の列は折り返し(`min-width: 5.5em`)、ほかは折り返さない。それでも用紙の幅を超えたら字を小さく(見えない iframe の中で用紙の幅で測る)。
- 上に題名と「条件 · N 行 · 日時」の 1 行(`summary: false` で消す)。色は書式つきのコピーと同じライトの色で `print-color-adjust: exact`。`@page` の向き。
- 5,000 行を超えたら表の中の確かめの画面(続ける / やめる。`Esc` でやめる)、50,000 行を超えたら止めて案内。
- 印刷は見えない iframe で開く(core `controllers/printController`)。`printShortcut` は表の中の `Ctrl+P` / `⌘P` で `print({ scope: 'view' })`。
- 機能の部品: core `GridCoreFeatures.print`、`/lite` の `printFeature`。