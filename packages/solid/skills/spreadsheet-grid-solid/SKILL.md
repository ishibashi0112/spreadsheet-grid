---
name: spreadsheet-grid-solid
description: Builds and changes data grids with @ishibashi0112/spreadsheet-grid-solid (SpreadsheetGrid for Solid 2.0) - columns, cell editors and validation, filters and sorting, the server-side row model (dataSource), grouping, export, createSpreadsheetGrid with feature parts, the /lazy entry, themes, jsdom tests and SSR. Use when code imports @ishibashi0112/spreadsheet-grid-solid, or when the user wants an editable table or spreadsheet-like grid in a Solid app. Solid で表・データグリッド・Excel のように編集できる表を SpreadsheetGrid で作る / 直すときに使う。
license: MIT
---

# SpreadsheetGrid の Solid 版(`@ishibashi0112/spreadsheet-grid-solid`)

Solid 2.0 向けの仮想化データグリッドです。React 版(`@ishibashi0112/spreadsheet-grid`)と同じ props・列の定義・命令的なハンドル・CSS で、新しいライブラリなので AI の学習データにほとんど入っていません。**AG Grid / TanStack Table などの書き方や、React 版の React の書き方(`useState` / `useRef`)を推測で当てはめないでください。** props とメソッドは、必ず下の資料で名前と型を確かめてから書きます。

## 1. まず資料を開く

- **正本**: `node_modules/@ishibashi0112/spreadsheet-grid-solid/API_REFERENCE.md`(インストールした版の公開 API すべて。日本語)。React 版と同じ文書で、先頭に Solid 版での読み替えがあります。長いので全部は読まず、見出しを一覧してから要る節だけ読みます。「SpreadsheetGrid props」と「文言(`localeText`)と英語」の節は特に長いので、節全体は読まず、prop 名や文言のキーで grep します。

  ```sh
  grep -nE "^#{2,3} " node_modules/@ishibashi0112/spreadsheet-grid-solid/API_REFERENCE.md
  ```

- **Solid 版だけのこと**: `node_modules/@ishibashi0112/spreadsheet-grid-solid/README.md` の「Differences from the React version」「Solid-specific notes」(日本語は「React 版との違い」「Solid で気をつけること」)。ドキュメントサイトでは https://spreadsheet-grid.dev/docs/solid/notes 。
- **型の説明**: 主な型(`SpreadsheetGridProps` / `GridColumn` / `SpreadsheetGridHandle` など)のフィールドの説明は、型定義の JSDoc にもあります。
- **ガイドとデモ**: https://spreadsheet-grid.dev 。AI 向けの目次は https://spreadsheet-grid.dev/llms.txt です(ガイドのコードは React 版で書いてあり、Solid のタブがあるページもあります)。

## 2. 最小の形

```tsx
import { createSignal } from 'solid-js'
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid-solid'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'

type Row = { id: number; name: string; qty: number }

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 200 },
  { key: 'qty', title: '数量', width: 100, editor: { type: 'number', min: 0, integer: true } },
]

export function Inventory() {
  const [rows, setRows] = createSignal<Row[]>([{ id: 1, name: 'ボールペン', qty: 12 }])
  return (
    <div style={{ height: '600px' }}>
      <SpreadsheetGrid
        rows={rows()}
        columns={columns}
        onRowsChange={(next) => setRows(next)}
        rowKeyGetter={(row) => row.id}
        height="100%"
      />
    </div>
  )
}
```

## 3. 間違えやすいこと

- **CSS を読み込む。** `import '@ishibashi0112/spreadsheet-grid-solid/style.css'`。無いとスタイルが当たらず、スクロールもしません。Tailwind v4 で `classNames` などにユーティリティを渡して既定の見た目を変えるときは、`style.css` では効きません(未レイヤーのグリッドの CSS が勝つ)。`@ishibashi0112/spreadsheet-grid-solid/style.layer.css` にして、それより先に読ませる CSS で `@layer theme, base, ssg-base, components, utilities;` とレイヤー順を宣言します(宣言しないと Preflight に罫線やボタンが崩されます)。
- **バンドラ。** Vite では `@solidjs/vite-plugin` 3(Vite 8 以上)を使います。パッケージは `solid` 条件で JSX のままのソースを渡します。
- **`rows` は signal か store で持つ。** 編集結果は `onRowsChange` が新しい配列で返します。signal ならその配列をそのまま `setRows(next)` で戻し、`rows={rows()}` で渡します(`map` などで作り直すと undo の履歴が消えます)。`createStore` なら `rows={state.rows}` で渡し、`setState((s) => { reconcile(next, 'id')(s.rows) })` で戻します(`s.rows = next` でも動くが、開発時に Solid が `IMMUTABLE_UPDATE_IN_STORE` を出す)。5 万行ほどより多い表は signal で持ちます(store は行ごとに追うので重い)。非同期の行の取り直しの間は Solid の保留のとおり前の画面のままです。前の行のまま操作させるときは `rows={latest(rows)}` と渡します(2.0.0 から)。保存の action の中で行を取り直す表は latest を使わずに渡します(latest だと取り直しが届くまで保存の前の値が見えるため)。取り直しの間に打ち始めた編集は、知らせを出して取り消します(2.0.2 から)。
- **書き込みはマイクロタスクで反映される。** `setRows(...)` の直後にハンドルで足した行を使う(`getViewRowIndex(key)` → `startEditing(...)`)ときは、先に `solid-js` の `flush()` を呼びます。
- **ハンドルは Solid の ref。** `let grid!: SpreadsheetGridHandle<Row>` と `ref={grid}`(または `ref={(handle) => (grid = handle)}`)。React の ref オブジェクト(`.current`)はありません。最初の状態は `initialState` で渡します。
- **描く関数の本体で値を読まない。** `renderCell` などの文脈の値(`ctx.value` / `ctx.row` / `ctx.rowIndex` / `ctx.isActive`、バーの `ctx.derivedSummary.*` など)は JSX の中で読みます。本体で読むと、変わるたびに中身を作り直します(入力欄のフォーカスが外れる)。列の `renderFilter` の `ctx.draft` / `ctx.value` も同じで、`(ctx) => <MyFilter ctx={ctx} />` と部品にすると作り直しません。自分の部品の本体の一番上で読むと追従しません。custom エディタの始めの値は `ctx.initialText` で取ります(編集の間は変わらない文字)。開発時の `STRICT_READ_UNTRACKED` を `untrack` で包んで消さない(値が追従しないまま知らせだけ消える。Solid の手引きのとおり、読む所を JSX などへ移す)。
- **行キー。** `rowKeyGetter` で安定したキーを返します(既定は行 index)。
- **2.0 で既定が変わった。** Excel のキー(`excelShortcuts`)・`Ctrl`+クリックで範囲を足す(`multiRangeSelection`)・date のエディタのカレンダーは、書かなくても効きます。止めるときは `excelShortcuts={false}` / `multiRangeSelection={false}` / `editor: { type: 'date', picker: 'native' }` と書きます。行の型は `T extends object` なので、グリッドを包む汎用の部品は `<T extends object>` にします(移行ガイド https://spreadsheet-grid.dev/docs/migrate-2 )。
- **列の `width` は型の上で必須。** 伸縮させる列は `flex` も足します。列は既定で編集できます。止めるときは列の `editable: false` か `readOnly`、セルごとなら `canEditCell`、全体ならグリッドの `readOnly`。
- **`rows` か `dataSource`。** `rows` はクライアントサイド、`dataSource` を渡すとサーバーサイド行モデルです。両方は渡しません。
- **高さは `height` prop。** `'100%'` は上下のバーを含む全体の高さで、親に確定した高さが要ります。数値はスクロール領域だけの高さです。指定しないと、スクロール領域は 480px が上限です。
- **位置は表示の位置。** `selectCell` などの `viewRowIndex` / `colIndex` は並べ替え・絞り込みの後の表示の位置で、`colIndex` はライブラリが足す列(行ドラッグのハンドル列など)も数えます。`getViewRowIndex(rowKey)` / `getColIndex(columnKey)` で引きます。ページ送り(`pagination`)の表でも行の位置は全ページの通し番号です。
- **改行を含む値の列は `editor: { type: 'text', multiline: true }`。** 既定の 1 行の入力欄はブラウザが改行を消すので、直して確定すると改行が無くなります。
- **行のクラスは行と各セルの両方に付く。** `getRowClassName` の class と style は行・「#」セル・各セルに付きます。行を薄くするなら class を返して `.ssg-body-row.<class> { opacity: 0.5 }` と書きます(style で `opacity` を書くと 2 回掛かります)。
- **テスト(Vitest + jsdom)。** Vitest にも `@solidjs/vite-plugin` を入れ、`/testing` の `installJsdomLayoutStubs()` を呼びます。signal を変えた・イベントを送った後は、DOM を見る前に `flush()` を呼びます(React 版の `act()` の代わり)。
- **SSR。** Solid 2 の公式のやり方は `@solidjs/vite-plugin` の start mode(`solidPlugin({ start: true, ssr: true })`。SolidStart の役目を引き継ぐ。SolidStart そのものは Solid 1 向け)で、グリッドはそのまま動きます。start mode を使わないときは Vite の SSR と `@solidjs/vite-plugin`(`ssr: true`)で `renderToString` / `hydrate` を使います。サーバーは React 版と同じく行(行番号と固定列)・件数・合計まで描き、ハイドレーションの後にブラウザで計算した行へ入れ替えます(サーバーの HTML には隠した骨組みと写しが並ぶ。`.ssg-root` は写しだけ)。本番のサーバーは `NODE_ENV=production` で動かします(README の「SSR」)。
- **UI の言語。** 既定は日本語です。英語は `@ishibashi0112/spreadsheet-grid-solid/locales/en` の `localeTextEn` を `localeText` に渡します。

## 4. 入口の選び方

グリッドの作り方は 3 つあり、props・ハンドル・型は同じです。利用者が作り方を指定したらそれに従います。指定が無ければ、上から見て**最初に当てはまるもの**にします。

1. そのアプリで既に使っている作り方がある → 同じ作り方(`grep -rn "@ishibashi0112/spreadsheet-grid-solid" src` で確かめる)。
2. 利用者が「いちばん小さく」と求めていて、使う機能が決まっている → `createSpreadsheetGrid`。
3. 利用者が最初の読み込みを軽くしたいと言っている → `/lazy`。
4. それ以外 → 全部入り。大きさが気になっても自分の判断では替えず、「import の行を `/lazy` に替えると最初の読み込みを軽くできる」と一言伝えます。

それぞれの使い方:

- `@ishibashi0112/spreadsheet-grid-solid` の `SpreadsheetGrid`: 全部入り(初期 JS 約 358KB gzip)。機能が最初からそろっていて、骨組みや `ref` が届かない間を考えなくてよい。
- 同じ入口の `createSpreadsheetGrid`: 使う機能だけを入れる(React 版と違い `/lite` はなく、機能の部品も本体の入口から import します)。モジュールの先頭で 1 回だけ作ります。部品の名前は「キー + `Feature`」です(例: `{ ...standardFeatures, serverSide: serverSideFeature }`)。足りない機能は開発時に `console.warn` が名指しします。
- `@ishibashi0112/spreadsheet-grid-solid/lazy` の `SpreadsheetGrid`(2.1.0 から): 全部入りと同じ props・ハンドル・型のまま、props が使う機能のコードだけを後から読み込みます(表が出るまでに読む JS が約 358KB → 約 177KB。列フィルターや列メニューなど書かなくても効く 9 つとコピー・セルのエディタは、表を出した後に裏で読みます)。最初の描画に効く機能(ページ送り・ツリー・SSRM など)を使う表と、初めから絞り込みのある表・`showFilterChipBar`・`headerFilters`・`autoSizeColumns` の表は、読み込むまで行の無い骨組みで `ref` も届きません。テストでは先に `await preloadGridFeatures()` し(しないと行が無かったり、列フィルターや列メニューが開かなかったりします)、`preloadGridPopups` も `/lazy` から import します。全部入りの入口と同じページで混ぜると共通部分が二重に入ります。
- `@ishibashi0112/spreadsheet-grid-solid/locales/en`: 英語の文言 `localeTextEn`。
- `@ishibashi0112/spreadsheet-grid-solid/testing`: jsdom のテストで行と列を描画させる `installJsdomLayoutStubs()`。
- `@ishibashi0112/spreadsheet-grid-solid/ai`: ことばで絞り込み(`GridAskBar` / `createGridAsk`。React 版の `useGridAsk` は `createGridAsk`)。`grid` はハンドルを返す関数 `grid={() => grid}` か signal で渡します。
  同じ入口の `createGridAgentTools` は、AI エージェントがグリッドを操作する道具を作ります(`grid: () => grid`。`definitions` を自分のチャットのツールにして `execute(name, input)` を画面で動かすか、`registerGridAgentTools` でブラウザのエージェント = WebMCP へ登録。読む道具と書く道具は opt-in の `readRows` / `readSelection` / `editCells`)。
  カスタムした表は、列の `ai` と道具の `actions` で AI に伝えます(2.6.0 から): `renderCell` で値と違うものを見せる列・値がオブジェクトの列は `ai: { read: (row) => 画面と同じ文字 }`、`filterType: 'custom'` の列は `ai: { filter: { description, schema, parse } }`、「承認する」などのボタンは `actions: [{ name, title, description, available, run }]`(`confirm` を渡さないと動かない)。伝え忘れは `/testing` の `findAiGaps(container, tools)` で見つかります。
- 型は Solid 版から import します。コアの `@ishibashi0112/spreadsheet-grid-core` を直接使う必要はありません(`…-core/internal/…` は内部の部品で、どの版でも変わるので import しません)。

## 5. 見た目と部品の選び方

特別な理由が無い限り、`style.css` と既定の部品をそのまま使います。

デザインの要件があるときや、既定のままでは使いにくい理由があるとき(候補に色や 2 行目が無いと見分けにくいなど)は、柔軟に変えられます。色だけの調整から、部品の差し替え、見た目を一から作ることまでできるので、「できない」と断ったり別の表を探したりする前に次の表を見ます。変えるのは**必要な所だけ**にします。

| 変えたいこと | 手段 |
| --- | --- |
| 色・余白を変える | `--ssg-*` のトークン |
| Mantine などのデザインシステムに合わせる | `themes/<名前>.css`。無ければトークン |
| ある部分を自分の部品で描く | その部分の `render…` だけ(次の表で探す) |
| 見た目を一から作る・unstyled・headless | `style.css` の代わりに `style.base.css` |

キー操作・フォーカス・入力の確定・元に戻すはグリッドが持つので、`render…` の中で作り直しません。

## 6. やりたいこと → API_REFERENCE.md の見出し

| やりたいこと | 見出し |
| --- | --- |
| グリッド全体の設定(高さ・読み取り専用・選択・フィルターの有効化など) | 「SpreadsheetGrid props」 |
| 列の定義(幅・固定・表示・値の読み書き・フィルターの種類) | 「GridColumn props」 |
| 列の幅を余りに合わせて伸ばす・中身に合わせて自動で決める(`flex` / `autoSizeColumns`) | 「flex と autoSize(列幅の決め方)」「autoSizeColumns(データ投入時の自動フィット)」 |
| 上と下のバーを隠す・自分のバーに替える(`showTopBar` / `renderTopBar` / `renderBottomBar`) | 「バーの表示制御(top / bottom)」 |
| セルのエディタ(数値 / 選択肢 / 日付 / チェック / 自作) | 「セルエディタ(editor)」 |
| 同じ列で行ごとにエディタを変える(`editorForRow`) | 「行ごとのエディタ(`editorForRow`)」 |
| 候補の多い選択肢を打って絞る・サーバーから候補を取る・選んだ候補でほかの列も埋める(`search` / `loadOptions` / `fillRow`) | 「検索できる選択エディタ(`search` / `loadOptions` / `fillRow`)」 |
| 時刻・日時のエディタ、日付をカレンダーで選ぶ(`type: 'time'` / `'datetime'` / date は 2.0.0 から既定でカレンダー、`picker: 'native'` でブラウザの入力欄) | 「時刻・日時・カレンダーの日付のエディタ(`time` / `datetime` / `picker: 'calendar'`)」 |
| 1 つのセルに候補をいくつも選ぶ(担当者・タグ。select の `multiple: true`、値は `string[]`) | 「複数選択(`multiple`)」 |
| 入力の検査 | 「バリデーション(validate / validationMode)」 |
| 日本語入力(IME)をオンにしたまま、セルを選んですぐ打ち始める(`imeDirectInput`) | 「IME オンのままの直接入力(`imeDirectInput`)」 |
| 表の最後の入力行に打って行を足す(`newRow` / `focusNewRow`) | 「入力行(`newRow`)」 |
| 直したセルに未保存の印を付け、保存に送る内容を取り出す・保存済みにする・取り消す・サーバーの値を取り込む(`trackChanges` / `getChanges` / `markChangesSaved` / `revertChanges` / `applyRows` の `asSaved`) | 「変更の追跡(`trackChanges`)」 |
| 足した行と消した行も保存に送る内容に入れる(`trackChanges={{ rows: true }}` の `added` / `removed`) | 「変更の追跡(`trackChanges`)」の中の小見出し(行の追加と削除の追跡) |
| 前の版の行と今の行を比べて変更・追加・削除を色で見せる・変更を順に回る(`trackChanges={{ baseline }}` / `goToNextChange`) | 「変更の追跡(`trackChanges`)」の中の小見出し(差分の表示) |
| 行と列のキーで決めた範囲に枠と名札を描く(`rangeDecorations`) | 「範囲の飾り(`rangeDecorations`)」 |
| 行を読み込んでいる間に骨組みの行や動く線を出す(`loading`) | 「読み込み中の表示(`loading`)」 |
| 行をページに分けて見せる・ページを替える(`pagination` / `setPage` / `getPageInfo`) | 「ページ送り(`pagination`)」 |
| 表示の整形(桁区切りなど) | 「値フォーマッタ(UI 表示)」 |
| 値の大きさや状態で、セルに棒・色・チップを付ける(`conditionalFormat`) | 「条件付き書式(`conditionalFormat`)」 |
| 値はコード、画面は表示名の列 | 「値と表示名が別の列」 |
| 通貨記号や単位の付いた数を貼り付けで読む / 貼り付けで書かなかったセルを知らせる(`numberParser` / `onPasteSkipped`) | 「貼り付けで読めない値(`numberParser` / `onPasteSkipped`)」 |
| フィルターとソートの保存・復元 | 「状態の保存 / 復元」 |
| 列の値からフィルターの種類を自動で決める・日付の「今日」「今月」のボタンを変える・日付の入力欄を差し替える(`filterType: 'auto'` / `dateFilterPresets` / `renderFilterDateInput`) | 「filterType: 'auto'(自動判定)」「dateSet の相対プリセット(dateFilterPresets)」「日付入力の差し替え(renderFilterDateInput)」 |
| サーバーから少しずつ読む(SSRM) | 「serverSide モード」「dataSource とパラメータ」「セル編集の書き戻し」 |
| サーバーで絞り込み・並べ替えをする・フィルターの候補をサーバーから出す(`params.query` / `getFilterOptions`) | 「query 配線」「set / select フィルターの候補(SSRM)」 |
| サーバーの行を取り直す・その間も前の行を見せる・読み込みの失敗を知らせてやり直す(`refreshServerSide` / `serverSideRefetch` / `onServerSideLoadError`) | 「サーバ最新の取り直し」「取り直しの間の見せ方」「getRows 失敗時のエラー表示とリトライ」 |
| グループと集計、合計行、固定行 | 「行グルーピング + 集計」「合計行」「固定行」 |
| 親子のある行を開閉できる階層の表にする(`treeData` / `setTreeRowOpen` / `revealRow`) | 「ツリーデータ(`treeData`)」 |
| 同じ値の続く行を縦に 1 つのセルにする・セルを右の列まで広げる(`spanRows` / `colSpan`) | 「セルの結合(`spanRows` / `colSpan`)」 |
| 列見出しの下にフィルターの欄を置く(`headerFilters`) | 「見出しのフィルター欄(`headerFilters`)」 |
| いくつかの列の条件をすべて / いずれかでつなぐ(列をまたぐ OR)・否定の条件(`enableAdvancedFilter` / `openAdvancedFilter`) | 「詳細フィルター(`enableAdvancedFilter`)」 |
| 1 つの列に 2 つの条件(かつ / または)を置く(`filterConditions`) | 「2 つの条件(`filterConditions`)」 |
| 列見出しの上に、倉庫ごと・期ごとのようなまとめの見出しを足す(多段の列見出し。`columnGroups`) | 「列のグループ(多段の列見出し)」 |
| 展開行、見出し行、行のドラッグ | 「展開行(Master/Detail)」「ラベル行」「行ドラッグ並び替え」 |
| CSV / Excel への出力 | 「CSV エクスポート」「Excel / スプレッドシート エクスポート」 |
| 表を印刷する・PDF にする(`print()` / `printShortcut`) | 「印刷(`print()` / `printShortcut`)」 |
| スクロール・選択・undo をコードから | 「命令的 API」 |
| スクロールしている間に今の行の番号を見せる(`scrollHint`) | 「スクロール位置インジケーター(`scrollHint`)」 |
| 選んだ範囲の右下の四角を引いて、続きの値やコピーで埋める(`fillHandle`) | 「フィルハンドル(`fillHandle`)」 |
| スマホやタブレットの指で範囲を選ぶ・長押しでコピーと貼り付けのメニューを出す(`touch`) | 「タッチ操作(`touch`)」 |
| スマホで 1 行を 1 枚のカードにして見せる・押して編集画面で直す(`view="cards"` / `cardView`) | 「カード表示(`view="cards"` / `cardView`)」 |
| 選んだ範囲の合計・平均・個数を下のバーに出す・止める(`showSelectionAggregates`) | 「選択範囲の集計(`showSelectionAggregates`)」 |
| 行を消さずに文字を探す(`Ctrl+F`。`find` / `openFind`) | 「セル内検索(`find`)」 |
| 検索バーで置換する・すべて置換する(`find={{ replace: true }}` / `replaceAll`) | 「検索と置換(`find.replace`)」 |
| Excel やメールに罫線・色の付いた表で貼れるコピーにする・列の名前の行も入れる(`copyFormat` / `copyHeaders`) | 「書式つきのコピー(`copyFormat` / `copyHeaders`)」 |
| Excel と同じキー(`Ctrl+X` の切り取り・`Ctrl+D` / `Ctrl+R` / `Ctrl+Enter` / `Ctrl+;` / `Shift+Space` / `Ctrl+Space`)を効かせる・止める(`excelShortcuts`) | 「Excel のキー(`excelShortcuts`)」 |
| ことばで絞り込み(AI に条件を作らせる) | 「ことばで絞り込み(`/ai` サブパス)」 |
| AI エージェントに表を読ませる・操作させる(`createGridAgentTools` / `registerGridAgentTools`) | 「AI エージェントの道具(`/ai` サブパス)」 |
| カスタムした表(`renderCell` / 自前の絞り込み / 独自のボタン)を AI にも伝える(列の `ai`、道具の `actions`、`findAiGaps`) | 「カスタムした表を AI に見せる(列の `ai` と `actions`)」 |
| 右クリックメニュー、セルのクリックの通知 | 「コンテキストメニュー」「セル操作の通知」 |
| 表計算ソフトと同じ右クリックの項目(切り取り・コピー・貼り付け・行の挿入と削除・この値で絞り込む)を出す・自分の項目と混ぜる(`enableContextMenu="standard"` / `params.defaultItems`) | 「コンテキストメニュー」の中の小見出し(標準の項目) |
| 利用者がセルにメモを書く・書いたメモを Excel へ出す(`cellNotes` / `onCellNotesChange` / `Shift+F2` / `includeNotes`) | 「画面で書けるメモ(`cellNotes`)」 |
| コードで決めた注意書きをセルに付ける(列の `cellNote`) | 「セルのメモ(`cellNote`)」 |
| `Ctrl`(Mac は `⌘`)を押しながら離れた範囲をいくつも選ぶ・すべての範囲を読む / まとめて選ぶ(`multiRangeSelection` / `getSelectionRanges` / `selectRanges`) | 「複数の範囲(`multiRangeSelection`)」 |
| 行ごとに高さを変える・長い文字を高い行で折り返す(`getRowHeight` / 列の `wrapText`) | 「行ごとの高さ(`getRowHeight`)」 |
| 長い文字を折り返して、行の高さを中身に合わせる・日本語の折り返しの位置を整える(`autoHeight` / `wordBreak`) | 「auto-height 行(可変行高)」「日本語テキストの折り返し(word-break / BudouX)」 |
| 行の欄をまとめて直して保存 / 取消する・行の検査(`editMode: 'row'` / `validateRow` / `stopRowEdit`) | 「行単位の編集(`editMode: 'row'`)」 |
| 見た目(クラス・色・デザインシステム) | 「パーツ別スロット」「デザインシステムのテーマ」「スタイリング用の状態クラス」 |
| 色・余白・線の色を CSS の変数でまとめて変える(`--ssg-*`) | 「CSS トークン(`--ssg-*`)」 |
| 動きを止める・速さを変える・変わったセルを光らせる(`motion` / `highlightChanges`) | 「モーション(`motion`)」 |
| 表の面の見た目(罫線・文字の太さ・外枠)を外して一から書く(`style.css` の代わりに `style.base.css`) | 「スタイリング用の状態クラス(公開契約)」 |
| カレンダー・候補の一覧の中身を自分で描く(祝日の印・色の付いた候補・行の高さ。`renderCalendar` / `renderCalendarDay` / `renderOption` / `optionHeight`) | 「ポップアップの中身を描く(`renderCalendar` / `renderCalendarDay` / `renderOption`)」 |
| 右クリックのメニュー・列メニュー・メモの画面・検索バーの中身を自分で描く(デザインシステムの部品で項目を描く・項目の中身だけ・メモと検索の入力欄はグリッドのもの。`renderMenu` / `renderMenuItem` / `renderNoteEditor` / `renderFindBar`) | 「メニュー・メモ・検索バーの中身を描く(`renderMenu` / `renderMenuItem` / `renderNoteEditor` / `renderFindBar`)」 |
| 列のフィルター画面を自分で描く(押すとすぐ効くチップ・スライダー・自分の日付の部品。`filterType: 'custom'` の列の `renderFilter` + `filterFn`、条件の文字は `filterValueFormatter`、列の値の候補は `collectFilterOptions`) | 「列の自前のフィルター画面を描く(`renderFilter` / `filterValueFormatter` / `collectFilterOptions`)」 |
| ダイアログ(モーダル)の中に置く・メニューや候補の一覧を出す場所を決める(`popupContainer`) | 「ダイアログの中のグリッド(`popupContainer`)」 |
| Web Components の Shadow DOM の中に置く | 「Shadow DOM の中のグリッド」 |
| 使えるキーの一覧・読み上げ(スクリーンリーダー)の役割を確かめる | 「キーボード操作」「アクセシビリティ」 |
| 英語の UI・文言を変える | 「文言(`localeText`)と英語」「AI バーの文言(`localeText`)」 |
| 機能を絞って小さくする | 「機能を選んで組み込む」 |
| 書き方は全部入りのまま、使う機能だけを読み込んで小さくする(`/lazy`) | 「使う機能だけを後から読む」 |
| jsdom でのテスト | 「テスト支援」 |

## 7. 書き終えたら

- 型チェック(`tsc`)を通します。無い prop は型エラーになるので、`as any` で消さずに資料を確かめます。
- 画面に何も出ないときは、親に高さがあるか、`style.css` を読み込んだか、`rows={rows()}` と signal を呼んで渡しているかを先に見ます。