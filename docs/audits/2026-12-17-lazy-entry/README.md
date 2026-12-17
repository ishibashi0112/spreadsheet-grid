# 全部入りを後から読む入口(2026-12-17〜)

全部入りの初期 JS(React 版 302KB / Solid 版 327KB)のうち、使っていない機能を後から読む新しい入口を作る記録です。計画と測った数は Claude Doc「full 版を後から読み込んで軽くする計画」(https://claude.ai/artifact/AZW8JxMYoLkBvQyzckfbAZ )。ユーザーの選択は案 A「新しい入口で先に出す」(2026-12-17): 今の入口(`.`)は変えずに、後から読む版を新しい入口として次の minor で足し、実アプリで確かめてから 3.0 で `.` を切り替えます。版上げは、同じ時期の「大量行と Solid の横スクロールを速くする」作業と一緒に 1 回。

- 作業のブランチ: `claude/project-thread-lt6iqt`。
- 使う側は全部入りと同じ props で書き、グリッドが props と列定義から要る機能を選んで読みます(`/lite` のように機能を選ぶ手間は無い)。

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | core のエンジンで機能の部品を後から差し替える口(`engine.setFeatures`)と React 版のシェル。全部入りのテストを「機能が後から届く」形でも回す `test:late` | 済 |
| 2 | React 版の新しい入口 `/lazy`(props から要る機能を選んで読む・読み込み中の骨組み・印刷は呼ばれたときに読む・SSR) | 済 |
| 3 | core のモジュールの分け直し(本体が使う関数と機能だけが使う関数を別のファイルへ。`/lazy` の初期 JS に機能だけのコードが入らないように) | 済 |
| 4 | 呼ぶ順番が決まったフックの機能(fillHandle / rowDrag / contextMenu / serverSide)も後から読む | 済 |
| 5 | Solid 版のシェルを機能の差し替えに対応 | 済 |
| 6 | Solid 版の新しい入口(Solid 2.0 の流儀、SSR) | 済 |
| 7 | 4 つのバンドラで測る・全部入りの増え方を詰める・上限をユーザーに確かめる | 済(7a・7b。上限は 2026-12-17 のカードでユーザーの OK) |
| 8 | ドキュメント(日本語・英語)・テストの手引き・CHANGELOG・型のテスト | 済(API リファレンス(両方)の「使う機能だけを後から読む」の節とキーの表 = `lazyDocs.test.ts` が実装と比べる・ガイド `guides/lazy`(デモ `LazyDemo`)・テスト / Next.js / Solid の SSR / `/lite` のガイドに案内・README 3 つ・Skill 2 つ・版の方針の公開範囲・CHANGELOG(main の「未リリース」が 2 つあったのを 1 つにまとめた)・型のテスト `type-tests/src/lazy.tsx` / `type-tests/solid/src/lazy.tsx` と portable・`types:check` の Solid 版の入口に `/lazy`・CLAUDE.md) |
| 9 | 別視点の見直し・ハーネス・実アプリでの点検・今の入口が変わらないこと(`t-diff.mjs`) | 済(見直しと実アプリ 4 本の所見を直した。ハーネスは 4 通りとも 2,037 / 2,037、`t-diff.mjs` は差の出た 3 つも 1 つずつ回し直すと同じ。下の「段 9」) |

## 測った数(2.0.2、`size:check` と同じ測り方)

| 構成 | React 版 | Solid 版 |
| --- | --- | --- |
| 今の全部入り | 302.0KB | 327.0KB |
| `/lite` + 既定で有効な 10 の機能(列フィルター・列メニュー・ツールパネル・列の自動幅・列の入れ替え・Excel のキー・複数の範囲・動き・選択の集計・エクスポート) | 184.3KB | 199.1KB |
| `/lite` + 全部の機能 | 306.2KB | 327.0KB |

全部入りから外したときに大きく減る機能(React 版): 列フィルター 20.9・変更の追跡 10.6・行の編集 10.1・フィルハンドル 9.3・検索 8.2・右クリック 7.0・見出しのフィルター欄 6.4・ツリー 6.1・セルの結合 6.0・サーバー行モデル 5.0・置換 4.9・印刷 4.9KB。

## 段 1: エンジンの部品の差し替え

- core `engine/swappable.ts` の `createSwappable(初めの中身)`: 受け口(Proxy)のメソッドは呼ばれた時点の中身へ渡す。`swap(新しい中身)` は前の中身の購読と attach を外し、最後の `update` / `attach` を新しい中身へ渡し直し、購読をつなぎ直し、前の中身を片付けてから購読者へ知らせる。差し替えた後に読み直したメソッドは新しい参照(React の memo の依存が変わる)、前に読んだ関数も今の中身へ渡す。
- core `engine/createGridEngine.ts` の `setFeatures(機能セット)` / `getFeaturesVersion()`: 機能から作る 14 のコントローラ(入力行・ページ送り・結合・複数の範囲・行の編集・日付の見張り・自動の高さ・変更の強調・保存の印・検索・置換・変更の追跡・IME・Excel のキー)は受け口に入れ、部品が変わったものだけ作り直して差し替える。リゾルバ(列・行パイプライン・縦の配置・条件付き書式の集計・合計行)はすべて作り直して新しい参照にする。ハンドル(`engine/gridApi.ts`)は今の機能セットを読む受け口を受け取り、エクスポートと印刷のコマンドは使う機能が変わったら作り直す。
- `onStateChange`: 機能が届いて状態の形が変わった描画(ページ送りが届いてページが入ったなど)では呼ばずに控え直す(`StateChangeNotifierArgs.featuresVersion`)。
- React 版のシェル(`GridShell.tsx`): 描く途中で `engine.setFeatures(features)`。マウントのときに機能の部品から作っていた 7 つ(文言・メモ・詳細フィルターの下書き・見出しのフィルター欄・標準の右クリック・結合の配置・範囲の飾り)は `useFeaturePart`(部品が変わったら作り直す)。
- 確かめ方 `pnpm run test:late`(`vitest.lateFeatures.ts`、CI のジョブ `react-late-features`): 全部入りの `SpreadsheetGrid` を、最初はフックの機能 10 個だけで描き、描いた後に全部の機能へ切り替える版に差し替えて React 版のテストを丸ごと回す。切り替えはレイアウト effect と passive effect の 2 通り。
- 結果: 4,567 のうち落ちたのは 2 つ(ページ送りが届いたときに `onStateChange` を呼んだ)だけで、上の控え直しで直した後は 2 通りとも全部通る。React 版のフックの依存は eslint の exhaustive-deps で揃っているので、機能の部品から導く値はフックの依存に入っている。

## 段 2: React 版の新しい入口 `/lazy`

- 入口 `@ishibashi0112/spreadsheet-grid/lazy`(`src/lazy.ts`。中身は再エクスポートだけ)。公開するのは `SpreadsheetGrid`(後から読む版)・`preloadGridFeatures(names?)`・型 `GridFeatureName` と、全部入りの入口と同じ `src/common.ts` のもの。dist は `/lite` と同じビルド(`vite.lite.config.ts`)で、機能の部品のチャンクを `/lite` と共有する(`dist/lazy.js` は再エクスポートだけ・後から読む機能を入口から静的に読まない = `size:check` の `checkLazyDistShape`)。
- 要る機能の判定は core `logic/lazyFeatures.ts` の `resolveNeededLazyFeatures(props)`(表 `NEEDS`。props と列定義から 29 の機能のどれを使うか。段 4 で 33)。後から読まない 14 の機能(既定で有効な 10 = 列フィルター・列メニュー・ツールパネル・列の自動幅・列の入れ替え・Excel のキー・複数の範囲・動き・選択の集計・エクスポートと、呼ぶ順番が決まったフックの 4 = フィルハンドル・行のドラッグ・右クリック・serverSide)は入口に入れる(フックの 4 つは段 4)。
- 読み込みは core `createLazyFeatureLoader`(機能ごとの `import()` の結果を置く外部ストア。React 版は `src/lazyFeatureLoader.ts`)。グリッドは一度使った機能を覚え(props から外しても読み直さない・外さない)、まだ届いていない機能があれば:
  - 表を作る前: 骨組み(1.15.0 の `loading` の見た目。行・`ref`・通知は無し、`inert` で触れない)を描き、そろってから本物の表を作る(`ref` はこのときに渡る)。
  - 表を作った後(props で機能が増えた): 表は作り直さず `loading` の見た目で待ち、届いたらエンジンへ差し込む(段 1)。選択・並べ替え・元に戻すの履歴はそのまま。
- `print()` は呼ばれたときに読む: 機能セットに常に代役の印刷の部品を入れ、その `print` が印刷の機能を読んでから同じ材料で本物のコマンドを作って印刷する(描き直しを待たないので、テストの `act` の中で `await` しても止まらない)。`printShortcut` は表を作る前に読む(キーの判定が印刷の部品にあるため)。
- 読み込みに失敗した機能は `console.error`(日本語と英語の 2 行)に出し、その機能なしで描く。
- SSR: サーバーと、ハイドレーションの最初の描画は骨組み(読み込みの外部ストアのサーバーの値は「何も読んでいない」)。機能を使わない表は最初の描画から本物の表。
- テスト: `lazy.integration.test.tsx`(8 本)と、`test:late` の 3 つ目の形 `lazy`(全部入りのテストを `/lazy` の `SpreadsheetGrid` で丸ごと回す。先に `preloadGridFeatures()`)。全部入りとの差で見つかったのは開発時の警告 2 つ(見出しのフィルター欄を `enableColumnFilter={false}` の表でも読む・`openAdvancedFilter()` が開けない理由は prop を先に見る = React 版・Solid 版のシェル)で、直した後は 1,631 本すべて通る。
- 大きさ(esbuild、`size:check`): `/lazy` の機能を使わない表 230.82KB(全部入り 303.06KB から -72KB)。ただし `/lite` + 後から読まない 14 の機能は 206.86KB で、差の 24KB は core のモジュールの粒度(本体が 1 つの関数を使うモジュールの残りを後から読む機能が使うと、モジュールごと初期 JS に入る。ツリー 11.5・機能の文言 10.1・変更の追跡 7.6・検索 5.1KB(minify 後)ほか)。Vite / webpack もモジュールの単位で分けるので同じ。段 3 で分け直す。
- `size:check` の直し: 入口を stdin のチャンクで決める(動的 import の先も entryPoint を持つので、`/lazy` では最初の entryPoint が機能のチャンクだった)。段 1 で全部入りが +1.05KB(Solid 版 +0.80KB)増えて上限を超えたので、作業の途中の仮の上限を今の値 + 0.5KB にした(段 7 で詰めてから確かめる)。

## 段 3: core のモジュールの分け直し

- 束ねる道具(esbuild / Rollup / webpack)はモジュール(ファイル)の単位でチャンクを決めるので、本体が 1 つの関数を使うファイルの残りを後から読む機能が使うと、ファイルごと `/lazy` の初期 JS に入る。本体が使う部分と機能だけが使う部分を別のファイルに分けた(公開の名前と中身は変えていない。core の入口から公開している文言の表は同じ名前で出し直す)。

| 元のファイル | 分けた先 | 分けたもの |
| --- | --- | --- |
| `logic/treeData` | `logic/treeOpenState` | 木の開閉の状態(reducer が使う) |
| `logic/changeNavigation` | `logic/changeTargets` | 変更の行と列を集める(差分の表示と変更の追跡だけ) |
| `controllers/findController` | `logic/findScope` | 検索の「選んだ範囲だけ」の判定と範囲(シェルが使う) |
| `logic/localeTextFeatures` | `logic/localeTextOptionalFeatures` | 書いたときだけ使う機能の文言(既定で入る 6 つの機能の表は残す) |
| `logic/labelRows` | `logic/labelRowLookup` | 行番号・貼り付け・並びの比べ方(本体が使う) |
| `logic/conditionalFormat` | `logic/conditionalFormatStats` | 最小・最大の型と空の表(本体が使う) |
| `logic/grouping` | `logic/groupTreeBuild` | グループの木の組み立て(機能だけ) |
| `logic/totalRow` | `logic/totalRowCompute` | 合計行の集計(機能だけ) |
| `logic/newRow` | `logic/newRowFeatureParts` | 範囲の選択を入力行の外へ寄せる決まり・空の入力行の文字(機能だけ) |
| `logic/pagination` | `logic/paginationFeatureParts` | 設定の読み方・ページの窓・ページ送りの並び(機能だけ) |
| `logic/rowHeights` | `logic/rowHeightsResolver` | 行ごとの高さの表(機能だけ) |
| `logic/contextMenuItems` | `utils/platform` | Mac の判定(複数の範囲・印刷のキーも使う) |
| `logic/aggregation` | `logic/aggregatableNumber` | 集計で数える値の読み方(選択の集計が使う) |

- 別に直したもの: `import { type X } from '…'`(中身がすべて型)は `verbatimModuleSyntax` で副作用の import(`import '…'`)として残り、モジュールを初期 JS に入れていた(React 版の `view/GridBodyLayer` の条件付き書式)。すべて `import type` に。
- 大きさ: `/lazy` の機能を使わない表 230.82 → 216.01KB(全部入り 303.05KB から -87KB)。全部入り・`/lite`・standard は ±0.1KB、Solid 版 standard は +0.23KB(並びの変化による gzip の揺れ。段 7 で 4 つの道具で測り直す)。`lazy` の上限は実測 + 0.5KB の 216.6KB へ詰めた。
- `/lite` + 後から読まない 14 の機能(206.86KB)との残りの差 約 9KB のうち、約 7KB(minify 後 6.9KB)は `/lazy` の仕組み(読み込みのストア・要る機能の表・骨組み)、残りはフックの 4 つの機能(右クリック・フィルハンドル・行のドラッグ・serverSide)が使う文言・右クリックの項目・詳細フィルターの読み方で、段 4 でこれらを後から読むと一緒に消える。

## 段 4: フックの 4 つの機能も後から読む

- フィルハンドル・行のドラッグ・右クリック・serverSide は、シェルの決まった位置で `features.X.useX(...)` と呼ぶフックの機能(フックと effect の順番 = 処理の順番を変えないため)。代役のフックを本物のフックへ差し替えるとフックの順番が変わる(React は表を作り直すか、"Rendered more hooks" で止まる)ので、どの機能も「器」と「中身」に分けた:
  - 器(`features/<名前>Host.tsx` の `use<名前>Host(args, impl)`): React のフックの並びは中身があっても無くても同じ。重い値は import しない(型だけ)。中身が無い間は何もしない結果を返す。
  - 中身(`<名前>Impl`): core のコントローラを作る関数・判定の関数・描く部品。全部入りと `/lite` の機能の部品(`features/<名前>`)は器に中身を付けて呼ぶ(`(args) => use<名前>Host(args, <名前>Impl)`)。
  - コントローラのフック(`hooks/useFillHandleController` / `useRowDragController` / `useCellContextMenuController` / `useServerSideRowModel`)は作る関数を引数で受け、`hooks/useController` の新しい `useLateController(作る関数か undefined, …)` で作る(無い間は null、届いたら描く途中で作り、外したら片付ける)。購読するスナップショットは無い間は空の値。
  - `/lazy` は最初は器だけ(`<名前>HostFeature`)を入れ、届いたら機能の部品(同じ器に中身を付けたもの)へ差し替える。器は同じなのでフックの順番は変わらず、表を作り直さない。
- `LAZY_FEATURE_NAMES` に 4 つを足した(全部で 33。`fillHandle` を書いた・`enableRowDrag`・`enableContextMenu`(`'standard'` も)・`dataSource`)。`/lazy` が最初から入れるのは既定で有効な 10 の機能だけ。
- テスト: `lazy.integration.test.tsx` に 2 本(表ができた後にフィルハンドル・行のドラッグ・右クリックを足すと作り直さずに届き、フックの順番の警告が出ない / serverSide の表は届くまで骨組みで、届いたら行を取る)、計 10 本。`test:late` の 3 つの形と全部のゲートが通る(vp test 4,590・Solid 583 は開発 / 本番の変換と SSR 13)。Solid 版の本番の変換の `idioms.test.tsx`(S5-21 の「速く続けて打つ」)が全体を回したときに 2 回落ちて 3 回目は通った(1 本だけなら 3 回とも通る。この段の変更は Solid 版に触れていないので、時間で決まるテストの揺れ。段 9 で様子を見る)。
- 大きさ: `/lazy` の機能を使わない表 216.01 → 195.22KB(全部入り 303.82KB から -109KB)。`lazy` の上限を 195.8KB へ詰めた。全部入りは器と中身に分けた分(中身の表のプロパティの名前・無い間の結果・`useLateController`)で +0.77KB(303.05 → 303.82KB)、仮の上限を今の値 + 0.5KB の 304.4KB に(段 7 で詰めてからユーザーに確かめる)。`/lite`・standard・Solid 版は不変。

## 段 5: Solid 版のシェルで機能を差し替える

- Solid 版のシェル(`packages/solid/src/SpreadsheetGrid.tsx` の `GridShell(props, 機能セット, 出どころ?)`)に、機能セットの出どころ `GridFeatureSource`(`{ getSnapshot, subscribe }`。`primitives/featureSource.ts`)を足した。全部入りと `createSpreadsheetGrid` は出どころを渡さず、作り方は今までと同じ(memo を足さない・`dynamicComponent` は `static: true`)。
- 出どころがあるときの形(Solid 2.0 の流儀。出典は `packages/solid/node_modules/solid-js/` の CHEATSHEET と skills):
  - 機能セットは signal に持ち、後から読む 33 の機能(`LAZY_FEATURE_NAMES`)は `featureOf(名前)` の memo から読む(その機能の部品が変わったときだけ知らせる)。最初から入れる 10 の機能は最初の機能セットから 1 回だけ読む。
  - 部品から作るもの(コントローラ・行のドラッグ・フィルハンドル・結合の配置・メモの下書き など 14 か所)は `featurePart` = `createFeaturePart`(部品の memo の計算の中で作る = 部品が替わると前のものを片付けてから作り直す。作るときに読む値は `untrack` で依存にしない。skills/reactivity-diagnostics の PRIMITIVE_IN_EFFECT_CALLBACK「Create them in the compute phase」)。作ったものを本体へつなぐ所は `connectFeature`。
  - Solid の部品(17 か所)は `featureView` = solid-js の `dynamicComponent`(部品だけを返す source 向け。`types/client/dynamic.d.ts` の Cost model)。
  - 部品から作った値を子の部品へ渡す所は `withFeatureValue(値, 描く関数)`(JSX の式の中で読み、描く関数へはふつうの値で渡す)。`X() ? <部品 p={X()!.y} /> : null` の形のままだと、子が ref やイベントのハンドラへそのまま渡したときに memo を追跡の外で読み、開発時に `STRICT_READ_UNTRACKED` が出た(「機能が後から届く」形のテストで右クリックのメニューの `panelRef` で見つかった。skills/reactivity-diagnostics「pass plain functions down as handler props」)。同じ形の 7 か所(詳細フィルターの下書き・見出しのフィルター欄・フィルハンドルの 2 つ・serverSide のエラーの帯・右クリック・メモの画面)をすべて直した。
  - エンジンの導く関数(列・行のパイプライン・縦の配置・条件付き書式の集計・合計行。core `engine.setFeatures` で作り直される)は `engineResolvers()` を通して読む(機能セットも読むので、差し替えた後に新しい関数で導き直す。20 か所)。
  - 差し替えは描き終わった後(`onGridMounted` と購読のコールバック = owner の外。CHEATSHEET「Rules」の no writes in owned scope)に、先に `engine.setFeatures`、続けて signal へ書く。描き終わる前に届いた機能は描き終わったときに 1 回で受ける(最初の描画は最初の機能セットのまま = サーバーで描いた HTML と同じ)。
- 別に直したもの:
  - 文字だけのセルの判定(`view/GridBodyLayer` の `isTextCellColumn`)は列ごとの控えに判定の関数も持ち、判定が替わったら(複数選択・条件付き書式が届いたら)控えを読み直す。
  - 開発時の警告の引数のうち機能から決まる 2 つ(範囲の飾りの数の上限と rowKeyGetter が無いときの文)を accessor に(`devWarnings.ts`)。
  - IME の打ち始め(`imeDirectInput`)の変換の読み直しで、捨てる変換(数の列の「あ」。core `resolveImeEditText` が null を返す)を `?? text` で拾ってエディタを開いていた(この段で書き直したときの誤り。ふつうのテストの比較テストで見つけて直した。公開版には無い)。
- 確かめ方 `pnpm --filter ./packages/solid run test:late`(`packages/solid/vitest.lateFeatures.ts` + `scripts/test-late.mjs`、CI のジョブ `solid-late-features`): 全部入りの `SpreadsheetGrid` を、最初は後から読む 33 の機能を外して描き、描き終わったときに全部の機能へ差し替える版に替えて、Solid 版のテストを丸ごと回す(読み込みの仕組みそのものを確かめる `lazyPopups.test.tsx` は除く)。
- 結果: 書き直した後の最初の回で落ちたのは、ふつうのテストの 1 つ(上の IME)と「機能が後から届く」形の 2 つ(上の `STRICT_READ_UNTRACKED`)だけ。直した後は Solid 版のふつうのテスト 583・「機能が後から届く」形 583・本番の変換 583・SSR 13 がすべて通る。
- 大きさ: Solid 版の全部入り 327.83 → 328.48KB(+0.65)・機能なし 150.25 → 151.14KB(+0.89)・standard 約 +0.9KB(186.42KB)。全部入りでは機能を差し替えないが、差し替える分岐(機能セットの signal・`featureOf` の memo・作り直し・差し替えの購読)の関数はシェルに入る。React 版の構成と `lazy` は不変。仮に Solid 版の 3 つの上限を今の値 + 0.5KB にした(段 7 で詰めてからユーザーに確かめる)。

## 段 6: Solid 版の新しい入口 `/lazy`

- 入口 `@ishibashi0112/spreadsheet-grid-solid/lazy`(`packages/solid/src/lazy.ts`)。公開するのは React 版の `/lazy` と同じ名前(`SpreadsheetGrid` = 後から読む版・`preloadGridFeatures(names?)`・型 `GridFeatureName` と、全部入りの入口と同じ `src/common.ts` のもの)。コンポーネント以外の公開物を `index.ts` から `common.ts` へ移し、両方の入口が `export *` する(`publicApi.test.ts` が React 版と同じ名前かを見る)。`createSpreadsheetGrid` が機能の無いときに切る props の表 `DISABLED_FEATURE_PROPS` は `disabledFeatureProps.ts` へ移して `/lazy` と共有。
- dist は別のビルド(`vite.lazy.config.ts` → `dist/lazy.js` + `dist/lazy/`、`scripts/build-source.mjs` の 2 つ目 → `dist/source/lazy.jsx` + `dist/source/lazy-chunks/`)。全部入りとファイルを共有しない・33 の機能と 2 つのポップアップの部品を `import()` で読む・それを入口から静的にたどれない、を `size:check` の `checkSolidLazyDistShape` が確かめる。
- 作り(`src/lazySpreadsheetGrid.tsx`。Solid 2.0 の流儀を優先。出典は `packages/solid/node_modules/solid-js/` の skills と型の説明):
  - 読み込みは React 版と同じ core `createLazyFeatureLoader`(`src/lazyFeatureLoader.ts`)。読み込みはコンポーネントの外のストアに置き、計算(memo)の中では `import()` を作らない(skills/solid-2.0「Never store a promise or import() created inside a compute in a cache that outlives it」)。
  - 読み終わった機能は signal に写し、その signal へ書くのはストアの知らせ(グラフの外)と `onSettled` だけ。要る機能(`used`。一度使った機能は覚える)・まだ無い機能(`missing`。`equals` で同じ並びなら知らせない)・表を作ったか(`gridCreated`)は memo で導く(effect の中で signal を写さない = EFFECT_RELAY_TEAR を出さない)。読み込みは `createEffect(missing, 読む)` の apply で始める。
  - ハイドレーション: サーバーとハイドレーションの最初の描画は「何も読んでいない」で描き、`onSettled` で今ページにある機能へ移る(`isHydrating` の型の説明「render what the server rendered, and switch to the client-only value from `onSettled`」)。
  - 表の機能セット = 最初から入れる 10 の機能 + 代役の印刷 + **ページで読んだすべての機能**(その表が使う機能だけではない)。こうすると機能セットが変わるのは読み込みの知らせのときだけになり、シェルの差し替え(段 5。`engine.setFeatures` → signal)はいつもグラフの外から起きる(props の変化から導くと、effect で signal を写す形になる)。使わない機能は全部入りと同じく何もしない(全部入りも全部の機能を持つ)。React 版はその表が使う機能だけ(描く中で導けるので)。
  - 骨組み(要る機能が届く前)は同じシェルを行の無い・`loading` の・通知と `ref` を外した props で描き、`inert` の `display: contents` の箱で包む。そろったら `<Show>` で本物のシェルを新しく作る(`ref` はこのとき)。表を作った後に増えた機能は作り直さずに差し込む(`loading` で待つ)。
  - 印刷は代役の部品が `print()` で印刷の機能を読み、同じ材料で本物のコマンドを作る。読み込むと代役の部品は本物に差し替わる(ページで読んだ機能を入れるため)ので、その間に片付けられた代役は 1 回だけのコマンドを作って印刷し、すぐ片付ける。
- テスト:
  - `src/lazy.test.tsx`(10 本): React 版の 8 つの場面 + 入口の公開物 + 別の表が読んだ機能も作り直さずに差し込む(Solid 版だけの作り)。どの場面でも Solid の開発時の知らせと console の出力が無いこと。開発の変換・本番の変換とも通る。
  - SSR(`ssr/hydrate.lazyPlain.test.tsx` / `hydrate.lazyTree.test.tsx`): 機能を使わない表はサーバーが行を描きハイドレーションはサーバーの要素を使う。ツリーデータと合計行の表はサーバーが骨組みを描き、クライアントで先に読んでおいてもハイドレーションは骨組みのまま食い違わず、その後に本物の表へ移る。
  - `test:late` の 2 つ目の形 `lazy`(全部入りの `SpreadsheetGrid` を `/lazy` の `SpreadsheetGrid` に替えて Solid 版のテストを丸ごと回す。先に `preloadGridFeatures()`)。最初の回で落ちたのは型の名前の検査(`common.ts` へ移したため。直した)と、前から知っている idioms.test の S5-21 の速く打つ場面(全部を回したときだけ時々落ち、1 本だけなら 3 回とも通る。段 9 で見る)。直した後は Solid 版の 5 通り(型・開発の変換 594・`test:late` の 2 つの形 594 / 594・本番の変換 594・SSR 15)がすべて通る。
- 大きさ(esbuild、`size:check`): Solid 版の `/lazy` の機能を使わない表 211.68KB(全部入り 328.48KB から -117KB、後から読む分 160.77KB)。上限は今の値 + 0.5KB(212.2KB。段 7 でまとめて確かめる)。全部入りと `createSpreadsheetGrid` の構成は変わらない。

## 段 7: 全部入りの増え方を詰める

### 7a: 差し替えの仕組みは `/lazy` だけが持つ

- 段 1 で core のエンジンに入れた差し替えの仕組み(部品の Proxy の正面 `createSwappable`・`gridApi` のエクスポートと印刷の作り直し・機能セットを今の値で読む Proxy)を、core の `engine/featureSwap.ts` の `featureSwap` 1 つにまとめ、`createGridEngine` の `featureSwap`(省略可)で渡したときだけ使う形にした。渡すのは `/lazy`(React 版 `lazySpreadsheetGrid.tsx` が `useGridShell` の 3 つ目の引数で、Solid 版は `GridFeatureSource.featureSwap`)と「機能が後から届く」形のテスト(`vitest.lateFeatures.ts` の 2 つ)だけ。全部入りと `createSpreadsheetGrid` は渡さないので、`engine.setFeatures` は `undefined`(シェルは `engine.setFeatures?.(…)`)、部品は作ったものそのまま(正面を通さない)、`gridApi` は最初に作ったエクスポートと印刷のコマンドを使う(2.0.2 と同じ)。
- テスト: core の `createGridEngine.test.ts` / `gridApi.test.ts` に「`featureSwap` が無ければ差し替えない」を足した。React 版のテストは 3 つの形(ふつう・機能が後から届く・`/lazy`)とも 4,594 / 4,594、Solid 版は 5 通り(開発の変換 594・`test:late` の 2 つの形・本番の変換・SSR 15)。開発の変換の 1 回で idioms.test の S5-21 の速く打つ場面が落ちた(全体で回すと時々。jsdom のフレームの区切りしだいで案内の文が入る前に読んでいた)が、main(PR #122)で同じ直し(待つ時間を 100ms に)が入ったので取り込んで直す。
- 大きさ(esbuild): 全部入り 303.82 → 303.43KB(-0.39)・`/lite` 140.23 → 139.86KB・standard 170.26 → 169.86KB・Solid 版の全部入り 328.48 → 328.19KB・機能なし 151.14 → 150.80KB・standard 186.42 → 186.07KB。2.0.2 からの残りの増え方は全部入り +1.42KB・Solid 版 +1.16KB(機能を後から入れられる器 = 中身の表の名前・中身が無い間の結果・Solid 版の `featureOf` の memo の口)。これより先を削っても 0.2〜0.3KB ほどで、器の形を変える割に得が小さいので、ここで止めた。

### main(PR #122「大量行と Solid の横スクロールを速くする」)の取り込み

- 2026-12-17 に main(85e50e7)を取り込んだ(5054f12)。ぶつかったのは core の `logic/totalRow.ts`(PR #122 の区切りごとの集計 `blockStats` を、段 3 で分けた `logic/totalRowCompute.ts` へ移した)・`logic/conditionalFormat.ts`(同じく `blockStats` と段 3 の `conditionalFormatStats.ts` の両方を使う形に)・`scripts/size-budget.json`(上限は両方の大きい方 + `/lazy` の 2 つ)。`logic/blockStats.test.ts` は `toAggregatableNumber` を段 3 の `logic/aggregatableNumber.ts` から読む。Solid 版の idioms.test は main の直し(待つ時間を 100ms に)を使う。

### 4 つのバンドラで測った(2026-12-17、main の取り込みの後)

初期 JS の gzip(KB)。かっこの中は後から読む分。esbuild は `size:check` の測り方、ほかは同じ表を書いた小さなアプリをそのバンドラの本番のビルドで束ねたもの(公開する形の tarball を入れる。Turbopack は Next.js 16 のページから空のページを引いた分)。

| 構成 | esbuild | Vite 8 | webpack 5 | Turbopack |
| --- | --- | --- | --- | --- |
| React 版 全部入り | 305.19 | 292.84 | 295.61 | 306.60 |
| React 版 `/lite` 機能なし | 140.77 | 131.74 | 132.89 | 150.76 |
| React 版 `/lite` + `standardFeatures` | 170.77 | 164.04 | 166.31 | 177.07 |
| React 版 `/lazy` 機能を使わない表 | 196.14 | 204.16(163.65) | 191.20(268.80) | 197.26 |
| Solid 版 全部入り | 330.00 | 312.54 | 318.58 | — |
| Solid 版 `/lite` 機能なし | 151.88 | 142.16 | 151.32 | — |
| Solid 版 `/lazy` 機能を使わない表 | 213.01 | 219.77(178.16) | 206.72(194.86) | — |

- `/lazy` の機能を使わない表は、全部入りより React 版で 89〜109KB、Solid 版で 93〜117KB 小さい(どのバンドラでも)。webpack は後から読む分を細かいチャンクに分けて重複させるので後から読む分の合計が大きいが、初期 JS は一番小さい。
- 段 1〜7a の仕組みで全部入りが増えた分は、main の同じ測り方から React 版 +1.34KB(303.85 → 305.19)・Solid 版 +1.24KB(328.76 → 330.00)。
- 増えた分の内訳(src を同じ条件で束ねて比べた minify 後の差。合わせて約 +3.3KB = gzip で約 +1.0KB): エンジンの部品の作り直しの口(`createGridEngine` の `featureSlot` と作り直しの関数)+0.76KB・フィルハンドルの器と中身の分け目 +0.65KB・SSRM のフック(`useServerSideRowModel` の後から作るコントローラ)+0.48KB・ハンドル(`gridApi` の `featureSwap` の受け口)+0.32KB・行ドラッグの器 +0.31KB・後から作るコントローラ(`useLateController`)+0.27KB・シェル +0.26KB・右クリックの器 +0.16KB ほか。core のモジュールの分け直し(段 3)は移しただけでほぼ ±0。差し替えの仕組みの本体(`engine/featureSwap`・Proxy の正面)は 7a で `/lazy` だけへ移したので入らない。これ以上は器と中身の分け目をやめる(`/lazy` で後から読めなくなる)しかなく、詰めるのは 7a までにした。
- 上限(7b): `size:check` の 8 つの構成を今の値 + 0.5KB(切り上げ)にした(full 305.7 / lite 141.3 / standard 171.3 / lazy 196.7 / solid-full 330.5 / solid-lite 152.4 / solid-standard 187.7 / solid-lazy 213.6KB)。2026-12-17 のカードでユーザーの OK(「今の値 + 0.5KB に上げる」)。

## 段 9: 別視点の見直しと実アプリでの点検

調べ方: 別視点の見直し 2 系統(R1 = core の差し替えの仕組みと `logic/lazyFeatures`、R2 = React 版・Solid 版の `/lazy` の入口とシェル)と、npm に出す形(pack した tarball)を入れた実アプリ 4 本(D1 = React + Vite の在庫表、D2 = Next.js 16 の SSR、D3 = Solid + Vite、D4 = React 18 + SSRM。ソースは `audit/dogfood/2026-12-17-lazy-entry/`)。

直したもの:

| ID | 中身 | 直し方 |
| --- | --- | --- |
| R1-01 | 部品の差し替えを知らせる処理をその場で呼んでいた | core `engine/swappable` が次のマイクロタスクで 1 回にまとめて知らせる |
| R1-02 | `/lazy` の `SpreadsheetGrid` の JSDoc の説明の誤り | 直した |
| R2-01・R2-02・D1-03 | 読み込み中の骨組みが、まだ読んでいない機能の代役で描かれ、開発時の「機能が無い」警告が出ていた(React 版・Solid 版) | 骨組みは最初から入っている機能だけで描く(React 版 `getPlaceholderParts()`・Solid 版 `PlaceholderGridShell`) |
| — | 表ができた後に機能を足すと、React 版で開発時の警告が出ていた | 足した機能を読むまでの間は警告しない(テストを足した) |
| R2-03 | Solid 版で、同じページのほかの表が機能を読み終えると、読み終えていない表が作り直されることがあった | 表ごとに機能の集まりを持つ |
| D3-03 | Solid 版のエディタの層が、開発時の Solid の知らせを出していた | どのエディタを出すかを `createMemo`(`equals` で同じ選び方なら知らせない)で決める(Solid 2.0 の `skills/reactivity-diagnostics` の「読む所を memo に寄せる」) |
| D4-01・D1-02 | 行のある `loading` の間に、読み込みの前から開いていたエディタを確定すると、元に戻すの履歴がすべて消えていた(**全部入りも 1.15.0 から**。`/lazy` では機能を足したときの `loading` と同じ止め方で起きやすい) | core `historyController` に `paused` を足し、読み込み中は元に戻す・やり直すを止めたまま、確定した変更は履歴に積む(React 版・Solid 版のテスト。CHANGELOG の「修正」) |
| — | Solid 版で、表ができた後に文言の無い機能(`autoHeight` など)を足すと、既定の文言の表を作り直し、文言を読むすべてのセルが読み直して開発時の `HUGE_FAN_OUT` が出ていた(`/lazy` の形でテストを回して見つけた。表ごとに機能の集まりを持つ R2-03 の後から) | Solid 版の文言の memo に `equals`(core `logic/localeText` の `isSameLocaleInput` を公開し、同じ中身なら知らせない。Solid 2.0 の `CHEATSHEET.md` の「変わらない値を飛ばすには memo の `equals`」)。文言のある機能(検索など)を後から足したときは読む所が 1 回読み直す(文言が増えるので正しい。記録だけ) |
| D3-02 | props に機能を足した直後、読み込む前にその機能のハンドルのメソッド(`openFind()` など)を呼ぶと、何も起きず何も知らせなかった | `/lazy` のエンジンだけ、まだ読んでいない機能のメソッドを呼ぶと開発時に 1 回 `console.warn` で知らせる(core `logic/lazyFeatures` の `LAZY_FEATURE_METHODS`・`engine/featureSwap` の `guardHandle`。全部入りと `/lite` の JS には入らない) |

ドキュメントだけ: 読み込むまで `ref` が `null` なこと(全部入りから移るときの書き方。D2-02・D3-01)・`picker` を書かない date の列はカレンダーの機能も読むこと(D1-04・D3-05)・API リファレンスへのリンクの見出しの位置(D1-05)・機能ごとのファイルの大きさはバンドラで違うこと(D2-03)・読み込みに失敗した後の読み直し(D4-05・D3-07)・SSRM の表は `preloadGridFeatures(['serverSide'])` で待ちを短くできること(D4-06)・Solid 版の README の前書きとノートの大きさと `/lazy`。ガイド `guides/lazy` / `guides/ssrm`・API リファレンス(両方)・Solid 版の `notes` を直した。

直さずに記録だけ: 低 9 件(R1-03〜R1-06・R2-04・D1-06・D2-04・D2-05・D3-04)。

前の版からある(`/lazy` とは別。別に直す候補):

- D4-03: 一部だけ見えているセルを右クリックすると、表がスクロールしてメニューが開かない(2.0.0 から)。
- D4-04: `getContextMenuItems` が標準の項目の名前 `'copy'` を 2 回返すと、開発時に React のキーの重なりの警告が出る。
- D4-07: SSRM のガイドの、条件のキーが変わったときの説明の言い方。

確かめ(段 9 の直しの後):

- ゲート: tsc(build / test)・eslint 0 件・`vp test` 4,625(`test:late` の 3 つの形も)・Solid 版 604(開発の変換・本番の変換・`test:late` の 2 つの形)と SSR 15・型・`build:lib`・`size:check`(すべて上限の中)・`types:check` 21 通り・`examples:check` 4 つ・サイトのビルド。
- ハーネス(Chromium、`audit:test` の 41 本): React 版の全部入り・Solid 版の全部入り・`SSG_AUDIT_LAZY=1` の React 版 `/lazy`・Solid 版 `/lazy` の 4 通りとも 2,037 / 2,037。`/lazy` の形はハーネスの `__setProps` が機能の読み込みを待つ(`shared.ts` の `afterSetProps`)。最初の回で落ちた React 版 `t-i18n` の「描く途中にほかの部品を更新した」警告は R1-01 で、Solid 版 `t-i18n` の検索のバーの待ちは `__setProps` の待ちで直した。
- 全部入りが変わらないこと: main(85e50e7。PR #122 の後)とこのブランチの全部入りのハーネスへ `t-diff.mjs`(`SSG_DIFF_HTML=1`。DOM の全体・通知の順番・作った行とセルの数)で同じでたらめな操作を流した。React 版 38 / 40・Solid 版 39 / 40。差の出た 3 つは 1 つずつ回し直すと同じ: React 版 basic の種 8(作った行の数)・detail の種 1(date のエディタの `aria-controls` と `aria-invalid` の並び = カレンダーの部品を読む時間で決まり、main どうしでも出る)、Solid 版 label の種 8(`Ctrl+End` で作った行の数)。
- 初期 JS(`size:check`): full 305.21 / lite 140.81 / standard 170.80 / lazy 196.54 / solid-full 330.17 / solid-lite 152.01 / solid-standard 187.31 / solid-lazy 213.50KB。段 7b の後から `/lazy` が +0.4〜0.5KB(React 版・Solid 版とも。まだ読んでいない機能のメソッドの知らせ `guardHandle` と骨組みの直し)、全部入りは +0.02〜0.17KB(履歴の `paused`・Solid 版の文言の memo)。

## 動きを変えずに小さくする余地の調べ(2026-12-17)

ユーザーの質問「動作、挙動、性能等をそのままにサイズを小さくする余地はこのライブラリに残されているのか」への調べ(調べだけ。直すかはユーザーが決める)。esbuild で公開の形を束ね、初期 JS の gzip で比べた。

| 案 | 減る大きさ | 中身 | 判断 |
| --- | --- | --- | --- |
| 列の横の仮想化の部品 `@tanstack/virtual-core` を小さな自前の実装に替える | 約 -10KB(全部入り・`/lite`・`standardFeatures`・`/lazy`・Solid 版のどれも。部品は約 12.0KB、替わりは 1〜2KB の見込み = 下書き 0.65KB + 各版のつなぎ) | 使っているのは幅の分かった列の横の窓出し(`getVirtualItems` / `measure`、overscan 8、`scrollMargin`)と、後から読むフィルター画面の候補の一覧 2 つだけ。縦の窓出しは前から自前(`logic/verticalGeometry`)。累積和と二分探索で同じ範囲を出し、範囲が変わったときだけ描き直す(今と同じ)。確かめ: 今の部品と多くの幅・位置で同じ列を返すかを比べるテスト・ハーネス・`t-diff.mjs`。依存の更新で大きさが動くこと(3.20.0 で +1.5KB)も無くなる | 一番大きい。作りの変更は中くらい |
| 開発時だけの警告の残り | 約 0.4KB(esbuild) | 公開の dist は Vite が `条件 && warn()` の形に縮めていて、esbuild はこの形の右の参照を数えたまま消すので、警告の関数(`columnGroups` の `warn`・`GridShell` の `warnOncePerGrid`・`validateRow` のキーの警告ほか)が残る。束ねた出力をもう一度束ねると 0.4KB 減る | 小さい |
| 同じ中身の重複(列見出しの掴み手の SVG が 3 つほか) | 約 0.1KB | | 小さい |
| プロパティ名の短縮(minifier の `mangleProps`) | 0〜3KB(`/lite` は逆に増える) | DOM・React・Solid・公開の名前を除くと効きが小さく、壊れやすい | しない |
| 文字コード(日本語をそのまま出す) | 0(gzip ではかえって 0.02〜0.33KB 増える) | | しない |
| 使っていない CSS | 見つからず | `style.css` は gzip 18.5KB。名前を組み立てて付けるクラスもすべて使われている | なし |
| 本体の大きな部品(ハンドルの `setCellValues` / `selectRanges`・既定の文言) | — | 機能の部品へ移すと `/lite` の動きが変わるので対象外 | 対象外 |

- 一番大きい残りは後から読む入口(`/lazy`、-89〜117KB)で、次が `@tanstack/virtual-core` の置き換え(約 -10KB = 全部入りの約 3%)。ほかは合わせて 0.5KB ほど。