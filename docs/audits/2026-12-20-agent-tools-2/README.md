# AI エージェントの道具を広げる(目標 2)

2026-12-20 開始。2026-12-19 の Headless の調べ(UI SDK のように「部品の今の状態」と「名前の付いた操作」を AI が読んで呼べるようにする考え方)から決めた 3 つの目標の 2 つ目。目標 1(A 案 = `/lite` を core に寄せて小さくする)はパイロットの結果で止めた(`docs/audits/2026-12-19-core-features/README.md` の「決めたこと」)ので、機能ごとの「AI に見せる状態と操作」は機能の部品ではなく `/ai` の道具の中の機能ごとの表に置く。

設計は Claude Doc「AI エージェントの道具を広げる設計(目標 2)」https://claude.ai/artifact/TVxPFFcFnWJLjDyVoMGVfv 。範囲のカードの答えは「中: 開閉・変更まで広げる」(2026-12-20、ことばで)。同じ返事で「大」(行の選択・メモ・行の追加と削除)も何らかの形でやりたいとのことで、調べ直すと行の選択は今のハンドル(`getRowSelection` / `setRowSelection`)で足りるので今回に入れる。メモの書き込みと行の追加・削除はハンドルに新しいメソッドが要るので次の PR(ハンドルの形を見本で選んでもらってから)。

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | 基準のゲート・この記録 | 済み(25d5610 = 2.1.0 と同じ packages/: tsc ×2 0・eslint 0・`vp test` 392 ファイル / 4,705 件) |
| 2 | ハンドルの `getCapabilities()`・フィルター: `set_view` の文字の条件の種類と 2 つ目の条件、`set_advanced_filter`、`get_view` の読み取り | 済み(下の「段 2」。サイズの上限は PR のときに聞く) |
| 3 | `set_page`・`open_rows`・`get_view` の開閉とページと列の固定・並び | 済み(下の「段 3」) |
| 4 | `read_rows` の木の形とグループ行・`read_changes`・`revert_changes`・行の選択 | 済み(下の「段 4」) |
| 5 | ドキュメント(API リファレンス 日本語・英語・ガイド・Skill・CHANGELOG)・デモ・プレイグラウンド | 済み(下の「段 5」) |
| 6 | 全ゲート・ハーネス `t-agent-tools.mjs`(本物の WebMCP、React 版・Solid 版 × Chromium / Firefox / WebKitGTK)・2.1.0 との `t-diff.mjs`・別視点のレビュー・実アプリ 4 本 | 済み(下の「段 6」。レビューと実アプリの所見はすべて直すかドキュメントに書いた。大きさは `/ai` の 3 つだけが上限を超える = PR のときに聞く) |
| 7 | PR・本物の Claude での確かめ・マージの OK | 進行中(PR #125 を開いた。ユーザーの問い「AI 自身が道具の情報から表を操作できるか」を受けて、本物の Claude 3 つのモデルで確かめた(下の「段 7」)。1 回目は 3 つとも 29 / 29、引っかかり 3 つを直し、直した版の 2 回目(`medium`)と 3 回目(`low`)も 3 つとも 29 / 29 で失敗した呼び出しは 0。次はマージと `/ai` の 3 つの上限を今の値 + 0.5KB へ上げることの OK を聞く。上げるまで CI の size は落ちる) |

## 決めたこと

| 場面 | 決まり |
| --- | --- |
| 置き場所 | 道具は core `logic/gridAgentTools` のまま、公開のハンドルだけを使う(React 版の `useGridAgentTools` と Solid 版の `createGridAgentTools` が同じに動く)。機能ごとの「状態・操作・効いているか」は道具の中の表 |
| 大きさ | 全部入り・`/lite`・`/lazy` が増えるのはハンドルの `getCapabilities()` の分だけ(+0.1〜0.3KB の見込み)。`/ai` の `GridAskBar`(構成 `ai`)の動きは変えない(大きさは gridAsk の差し込み口と文言 4 つの分だけ増える = 段 2 で +0.12KB) |
| 入れないもの | 元に戻す / やり直す(履歴に誰の変更かが無く、利用者の編集まで戻す)・グループにする列の変更(列定義を書き直す)・`GridAskBar` の答えの形(デモの見本の答えを記録し直すことになる) |
| 版 | 2.2.0(minor)。1 つの PR |

## 段 2(2026-12-20)

- ハンドルの `getCapabilities()`(型 `GridCapabilities`。列フィルター・条件の数・詳細フィルター・検索・並べ替え・ページ送り・ツリー・行グループ・展開行・列のグループ・変更の追跡・行の選択・serverSide・読み取り専用)。core `engine/gridApi` が作り、React 版 `GridShell` と Solid 版 `SpreadsheetGrid` は props から決まる 6 つだけを渡す。道具の一覧はハンドルがつながる前に作るので、一覧は機能で変えず、呼んだときに断る。
- core `logic/gridAsk` に差し込み口 `GridAskExtension`(使える条件の種類・今の条件の書き方・条件の作り方)。渡すのはエージェントの道具だけで、`GridAskBar` は今までどおり。差し込み口があるときは、2 つ目の条件のある列・「含む」以外の文字の条件のある列も AI が見て変えられる列にする。
- core `logic/gridAgentFilters`: 文字の列(text / date)の「等しい・で始まる・で終わる・空白・空白でない」、2 つ目の条件(条件の `join` が `"and"` / `"or"`。1 列に 1 つまで・値の選択は 2 つ目にできない・1 つ目は同じ答えか refine の今の条件)、列の条件を書き直すと 2 つ目は外れる(値の選択だけのときは残る)。使えない部分は今までどおり `dropped` に理由。文言 4 つ(`secondConditionUnavailable` ほか)を `/ai` の localeText に足した。
- core `logic/gridAgentAdvancedFilter` と道具 `set_advanced_filter`: 形は組み立ての画面と同じ「列・条件の種類・値」の 1 行と 1 段のまとまり。1 つでも使えない条件があれば何も変えずにすべての理由を返す。グリッドで詳細フィルターが無い・絞り込みを許していない・AI に見せない列を使っている詳細フィルターは断る。画面の 1 行で表せない条件(アプリが入れた 2 つ目の条件つきの条件など)は `{ fixed: true }` で見せ、外すことだけができる。
- `get_view`: 2 つ目の条件(`join`)・詳細フィルターの中身(見せない列を使うときは数だけ `otherConditions`)・`features`(`getCapabilities()`)・「Advanced filter: allowed / not available」・2 つ目の条件を使える列の印。
- テスト: core `gridAgentFilters.test.ts`(状態を持つハンドルの偽物で 20 件)、React 版 `gridAgentTools.integration.test.tsx` に本物のグリッド(`enableAdvancedFilter` + `filterConditions={2}`)の 4 件、`getCapabilities` は React 版・Solid 版で 1 ファイルずつ。
- ゲート: tsc ×2 0・eslint 0・`vp test` 394 ファイル / 4,733 件・Solid 版 typecheck と 608 件・build:lib。
- 大きさ(esbuild、2.1.0 から): full 295.80(+0.18)/ lite 131.56(+0.21)/ standard 161.38 / lazy 187.07 / solid-full 320.91(+0.17)/ solid-lite 142.57 / solid-standard 177.88 / solid-lazy 204.06 は上限の中。ai 15.61(+0.12、上限 15.6 を 0.01 超える)・solid-ai 16.30(上限ちょうど)・ai-agent 23.61(+5.28、上限 18.9)は PR のときに上限を聞く。ai-agent の内訳(min、増えた分): `gridAgentAdvancedFilter` 5.7KB・組み立ての画面と同じ作り方の `advancedFilterDraft` 5.2KB・`gridAgentFilters` 3.2KB・`columnFilterConditions` 1.7KB。

## 段 3(2026-12-20)

- 道具 `set_page`(既定): ページは 1 から数える(ハンドルの `setPage` は 0 から)。`pageSize` を先に替えてからページへ。無いページ・1 未満・小数は何も変えずに断る。`autoPageSize` の表は行の数が替わらないので `note` で伝える。ページ送りの無い表では断る。
- 道具 `open_rows`(既定): `target` = `treeRows` / `groups` / `detailRows` / `columnGroups`、`open`、`keys`(null はすべて。200 まで)、`column`(グループを列で絞る)。返すのは `changed`(変わった数)と `unchanged`(無い・もうその形・開けないもの)。
  - ツリーの行と展開行のキーは行のキーを見せる道具(`readRows` / `readSelection` / `editCells`)を許したときだけ。開くときは `revealRow` で親も開く。数のキーは文字で書いても読む。
  - 展開行の「すべて開く」は断る(ハンドルに無く、行の数だけ詳細を描くため)。閉じるときは開いている行のキーの形だけを渡す(展開の状態に無いキーを足さない = `setDetailRowExpanded` は知らないキーも状態に残すため)。
  - 行のグループは道筋(「関東 › 東京」)か名前で探し、開くときは上のグループも開く。AI に見せない列でまとめたグループ(と、その下のグループ)は出さず、当てない。
  - 列のグループは、`createGridAgentTools` の新しいオプション `columnGroups`(グリッドに渡したのと同じ定義。React 版のフックは毎回の描画の最新を読む)を渡すと名前で探し、見せる列の無いグループは出さない。渡さないときはキーだけで、すべて閉じるは断る(閉じたグループの一覧しか分からないため)。
- `get_view` の `view` に、表にある機能だけ: `page`・`treeRows`(閉じた親の数)・`rowGroups`(100 まで。道筋・列・行の数・開閉)・`detailRows`(開いている数)・`columnGroups`・`unsavedChanges`(行とセルの数、行の追加と削除)・`columnLayout`(下)。
- 列の固定と並び: 新しいオプション `allowColumnLayout`(既定 false。グリッドに `onColumnsChange` が要る)で `set_view` の入力に `pin`(`[{ column, side: left / right / none }]`)と `order`(列のキーの並び)が増える。`order` は書いた列の今の場所へ書いた順に入れる(書かない列・AI に見せない列は動かさない)。列のグループのある表では `order` を断る(グループの見出しの並びは `columns` の並びで決まるので、グループを崩す)。固定はできる。1 つでも誤りがあれば何も変えない。固定や並びだけを変えるときは `mode: "refine"`(`replace` で何も書かないと条件を消すため。道具の説明に書いた)。許していないときに `pin` / `order` が来たら断る。
- テスト: core `gridAgentLayout.test.ts`(状態を持つハンドルの偽物で 23 件)、React 版 `gridAgentTools.integration.test.tsx` に本物のグリッド(ページ送り・行のグループ・展開行・列のグループ・`onColumnsChange`)の 6 件。既存のテストの道具の一覧を 6 つ(get_view / set_view / set_advanced_filter / set_page / open_rows / go_to_row)に。
- ゲート: tsc ×2 0・eslint 0・`vp test` 395 ファイル / 4,762 件・Solid 版 typecheck と 608 件。

## 段 4(2026-12-20)

- `read_rows`: ツリーの表は行ごとに `tree`(`level`・`parent`・`children`(子があるか)・閉じた親は `open: false`)、行のグループの表はグループ行に `group`(道筋「関東 › 東京」)。親はエクスポートの `treeLevels` を前へ最大 1,000 行さかのぼって探し、最後の行の子の有無は次の 1 行を読んで決める。AI に見せない列でまとめたグループは道筋を出さない(`null`)。
- 道具 `read_changes`(`readRows` を許したとき): 未保存の変更を行ごとに `{ key, cells: [{ column, saved, now }] }`。AI に見せない列の変更は数だけ `hiddenCells`。`start` / `count` で送り、`more` で続きを知らせる。行の追加と削除を追う表(`trackChanges={{ rows: true }}`)は `added` / `removed`(セルは見せる列だけ)と `columns`。変更を追わない表では断る。読むだけ・中身は外から来た文字の印(`untrustedContentHint`)。
- 道具 `revert_changes`(`editCells` を許したとき): 未保存の変更を保存済みの値へ戻す。`rowKeys` は null ですべて(200 まで)。AI に見せない列に変更のある行は戻さず `skipped`(`hiddenColumns`)で返す(見せない値まで書き換えるため)。`set_cells` と同じく `confirm` を通し(文言 `agentRevertSummary`。要求に `rowKeys`)、ハンドルの `revertChanges` = 元に戻す 1 回。読み取り専用・読み込み中・変更を追わない表では何もしない。`set_cells` の確かめの流れは共通の `askConfirm` に(返す文は今までと同じ)。
- 道具 `select_rows`(行のキーを見せる道具を許したとき): `action` = `set` / `add` / `remove` / `all` / `none`。行の選択(チェックボックス)の無い表では断る。キーは 200 まで、無いキーは `notFound`。1 行だけ選ぶ表(`rowSelection: 'single'`)は `all` と 2 つ以上のキーを断り、`add` は置き換え。`all` は絞り込み中なら見えている行だけ(見出しのチェックボックスと同じ。ハンドルの `selectAllRows` は絞り込みに関係なくすべてを選ぶので、見えている行のキーをエクスポートから 1,000 行ずつ取って足す。10,000 行を超えると断る)。「すべてを選んでから外す」形の選択(除外の一覧)はその形のまま書き換える。
- `get_view` の `view` に `rowSelection`(形・選んだ数・キーを見せる道具を許したときはキーか除外の一覧を 200 まで)と `unsavedChanges`。
- 道具の並び(すべて許したとき): get_view / set_view / set_advanced_filter / set_page / open_rows / go_to_row / read_rows / read_changes / read_selection / select_rows / set_cells / revert_changes。
- テスト: core `gridAgentRows.test.ts`(状態を持つハンドルの偽物で 16 件)、React 版 `gridAgentTools.integration.test.tsx` に本物のグリッド(ツリー・行のグループ・`trackChanges={{ rows: true }}` + `applyRows`・行の選択の複数 / 1 行)の 6 件、Solid 版の比較テストに 1 件。React 版の本物のグリッドで `revert_changes` を確かめるときは `act` の外で呼ぶ(`act` の中では親の描き直しが終わるまで `getChanges()` が前の値のまま)。
- ゲート: tsc ×2 0・eslint 0・`vp test` 396 ファイル / 4,784 件・Solid 版 typecheck と 609 件。

## 段 5(2026-12-20)

- API リファレンス(日本語・英語を行ごとに): 道具の表に 6 つ(`set_advanced_filter` / `set_page` / `open_rows` / `read_changes` / `select_rows` / `revert_changes`)、`get_view` の `view` と `features`、`set_view` の文字の条件・`join`・`pin` / `order`、`read_rows` の `tree` / `group`、それぞれの道具の箇条、オプション `allowColumnLayout` / `columnGroups`、`confirm` の `rowKeys`、文言 `agentRevertSummary`、大きさ(道具だけ約 31.8KB・`GridAskBar` と 2 つで約 36.2KB)、ハンドルの `getCapabilities()` と補助型 `GridCapabilities`。サイトの API のページは `docs:api` で作り直し(`docs:jsdoc` は差なし)。
- ガイド `guides/ai-agent`(日本語・英語): 道具の表を 12 に、「表の機能を読む・変える(2.2.0 から)」の節(詳細フィルター・開閉・行の選択・未保存の変更・列の固定と並び)、React のフックが実行の時点で読む値に `columnGroups`、WebMCP の注釈(`revert_changes` も `consequentialHint`)、AI に渡るもの(行グルーピングのグループの名前)、`confirm` と `revert_changes`。
- デモ `ai-agent-demo`: 表に `enableRowSelection` と `enableAdvancedFilter`、道具に `allowColumnLayout`、例の頼みを 4 つ(詳細フィルターの「または」・絞り込んでからチェック・未保存の変更を読んで戻す・品名の列を左に固定)。道具の画面 `agent-tools-console`: 6 つの道具の入力の例、`columnGroups` / `allowColumnLayout` を渡す、結果の要約、`revert_changes` の確認のボタンは「戻す」。プレイグラウンド: 列のグループを入れた表では道具に `columnGroups`、`allowColumnLayout`、コードの例も。
- Skill の `/ai` の段落、CHANGELOG の「## 未リリース」(追加と、`/ai` の道具の大きさの変化)、型のテスト `type-tests/src/agentTools.tsx` と Solid 版(`getCapabilities` / `GridCapabilities`・`allowColumnLayout` / `columnGroups`・`confirm` の `rowKeys`)。

## 段 6(2026-12-20)

### 型の漏れ

- `types:check` の `library`(推論した型を出すライブラリの形)で、core の入口の `readGridAskAnswer` の型に内部の差し込み口 `GridAskExtension` が出ていた。公開の `readGridAskAnswer(answer, state, options)` は内部の `readGridAskAnswerWith(answer, state, options, ext?)` を呼ぶだけにし、core の入口は内部の方を出さない。

### 別視点のレビュー

core(R1)と React 版・Solid 版・ドキュメント・デモ(R2)の 2 系統。高は無し。

| ID | 所見 | 対応 |
| --- | --- | --- |
| R1-01 | ツリーデータの表で絞り込みの間の開閉は絞り込みごとに持つ(`getState().closedTreeRows` は絞り込みの無いときの形)ので、`get_view` の閉じた親の数・`read_rows` の `open`・`open_rows` の `changed` が画面と違った | `read_rows` の `open` は表示から読む(最初の子が表示にあれば開いている)。`get_view` は絞り込みの間 `{ closed: null, note }`。`open_rows` は表示の次の行が変わったかも見て、絞り込みの間にすべてを開閉したときは `changed: null` |
| R1-02 / R2-01 | グリッドで切った絞り込み・並べ替え・検索(`enableColumnFilter={false}` など)でも `get_view` が「使える」と書き、`set_view` が状態だけを書き換えていた | `allowed` の行に「この表には無い」、`set_view` はその条件を `dropped` に入れて表を変えない(`allowFilter: false` と同じ) |
| R1-03 / R1-12 | 道具の説明が頭の付かない道具の名前や、出していない道具(`read_rows` など)を指していた | 名前は頭つき、キーの出どころは出している道具だけを並べる(`keysFrom`)。詳細フィルターと列の固定の決まりの文も `get_view` の頭つきの名前を受ける関数に |
| R1-04 | `revert_changes` で `confirm` を待つ間に人が直した・保存した変更まで戻せた | 聞く前の変更の形(行ごとの列と追加・削除)を控え、答えの後に読み直して違えば何も戻さずに断る |
| R1-05 | 足した行で AI に見せない列に値がある行を戻すと、行ごと消えて見えない値も消えた | `skipped`(`hiddenColumns`)で戻さない |
| R1-06 | `select_rows` の `remove` で閉じた親・グループの中の行のキーを引けなかった | 選んだキーに無い行は `set` / `add` と同じく開いて引く |
| R1-07 | `autoPageSize` の表で `set_page` が渡した `pageSize` でページの数を数え、違うページへ移った | 行の数を替えた後のページの数で確かめ、範囲の外なら行の数とページを戻して断る |
| R1-08 | `open_rows` の行のグループで、AI に見せない列でまとめたグループも `changed` に数えた(数から見せない値が分かる) | 見せるグループだけを数える |
| R1-09 / R1-10 / R2-10 | 低 | 直さずに記録だけ(中身の控えは会話の上限で失ったので、次の点検で見直す) |
| R1-11 | `go_to_row` が、行のキーを見せる道具を許していない設定でも `rowKey` を受けた(成功か失敗かで、あるキーの行が表にあるかを確かめられた。1.14.0 から) | その設定では `rowKey` を断る(CHANGELOG の「修正」) |
| R2-02 | デモの台本が前の頼みの詳細フィルターを残したまま絞り込み、件数が減った | `get_view` で詳細フィルターが掛かっていれば先に外す |
| R2-03 | `/lite` で列フィルターの部品を入れていない表でも `getCapabilities().filterConditions` が 2 | 列フィルターがあるときだけ 2 |
| R2-04 | デモと道具の画面の入力の例に `join` / `pin` / `order` が無く、strict のスキーマと違う | 例に足した(列の固定を許した道具だけ `pin` / `order`) |
| R2-05 | プレイグラウンドのコードの例が、定義していない `columnGroups` を道具に渡していた | 道具も使うときは `const columnGroups` にしてグリッドと道具の両方で使う形に |
| R2-06 | ガイドの「表の機能を読む・変える」の例が React だけ | Solid のタブ(`columnGroups` を signal で持つときは getter で渡す) |
| R2-07 | 「行のデータは渡らない」と書いていたが、行グルーピングの `rowGroups` の道筋はまとめた列の値 | API リファレンスの「AI に渡るもの」と `view` の箇条に書いた |
| R2-08 | `revert_changes` が何も戻さないとき `rowCounts` を返さなかった | いつも返す(`undoable` は戻したときだけ) |
| R2-09 | 外したグリッドのハンドルの `getCapabilities()` が外す前の値を返した | すべて無し・読み取り専用を返す |
| R2-11 | `select_rows` が読む / 書く道具を許すだけで出て、行の選択というアプリの状態を AI が変えられた | 新しいオプション `allowRowSelection`(既定 `false`)で出す。行のキーを見せる道具が無いときは `all` / `none` だけ。2.2.0 で初めて出る道具なので前の版とは変わらない |
| R2-12 | ドキュメントの大きさの数が古い | ビルドの後に測り直して直す |

### 実アプリ 4 本の点検

2.1.0 の上に段 5 までを入れて pack した版を、新しいアプリへ npm から入れて使った(ソースは `audit/dogfood/2026-12-20-agent-tools-2/`)。AI の代わりに Playwright が道具を呼び、画面とハンドルと道具の答えを比べた。

| アプリ | 形 |
| --- | --- |
| D1 | React 19 + Vite。注文の表(列のグループ・ページ送り・詳細フィルター・変更の追跡)。`useGridAgentTools` の 12 の道具をすべて許し、本物の WebMCP(`registerGridAgentTools`)でも呼ぶ |
| D2 | Solid 2.0 + Vite。部品表(BOM)のツリー(列のグループ・変更の追跡・AI に見せない列)。`createGridAgentTools`、`rowSelectionMode: 'single'` と `confirm` なしの形も |
| D3 | Next.js 16(App Router)。売上の報告(行のグルーピング 4 つの設定・展開行・`/lite` のページ)。見せない列でまとめた形も |
| D4 | React 18.3 + serverSide(擬似サーバー 10 万行)。`/lazy` と全部入りで同じ道具の呼び出しの答えを比べる |

所見(高は無し)と対応:

| ID | 所見 | 対応 |
| --- | --- | --- |
| D1-01 / D4-02 | 道具を続けて呼ぶと前の道具を待たずに動き、確認の画面の間に次の道具が表を変えられた(1.14.0 から) | 呼ばれた順に 1 つずつ動かし、確認の間は次も待つ。順番を待つ間に止めた呼び出しは何も変えずに断る(CHANGELOG の「修正」) |
| D1-02 | 詳細フィルターのある表で `applyState` に今と同じ詳細フィルターと列フィルターを渡すと、並べ替えだけの画面が 1 枚挟まり件数が古いままだった(全部入りの本体。1.21.0 から) | core `engine/gridApi` で中身が同じなら今のオブジェクトを渡す(急ぐ印が外れなくなる)。結合テストは直す前に落ちることを確かめた(CHANGELOG の「修正」) |
| D1-03 / D2-05 | `revert_changes` の確認の間に人が同じセルを打ち直すと、その値まで戻した | 戻す変更の今の値も比べ、変わっていれば何も戻さずに断る |
| D1-04 | 列のグループのある表で `get_view` の `allowed` が並べ替えも使えると書いていた(`order` は断る) | 「固定だけ」と書く |
| D1-05 | AI に見せない列を使う詳細フィルターでも `allowed` が変えられると書いていた | 「変えられない(ユーザーに頼む)」と書く |
| D1-06 | `pin` に同じ列を 2 回書くと後のほうを黙って使った | 何も変えずに断る |
| D1-07 / D3-07 | `read_rows` の `start` / `count` の文字の "10" を 0 と読んだ・`go_to_row` が `rowKey` と `index` の両方や整数でない `index` を黙って受けた・`open_rows` の `keys` を省くと「すべて」と読んだ | どれも断る(`open_rows` のすべては `keys: null`)。`go_to_row` と `read_rows` は 1.14.0 からなので CHANGELOG の「修正」 |
| D1-08 / D2-04 / D4-04 | 絞り込み中の `select_rows` の `all` が、前に選んだほかの行を残した・ツリーの当たった行までの親も選んだ・serverSide の絞り込み中は全件を選んだ | 絞り込みに残る行だけに置き換え、当たらずに見せている親は入れない(エクスポートに `treeMatched` を足した = 公開 API の追加)。serverSide の絞り込み中の `all` は断る |
| D1-09 | `useGridAgentTools` の設定を変えても、前に登録した道具は前の設定のまま | ドキュメント(登録し直す) |
| D2-01 | 道具を作るときに options の getter をすべて読み、Solid 版で signal の getter を渡すと作った時点の値で固まった | 使うときに読む |
| D2-02 / D2-03 | `open_rows` で閉じた親の中の行を開くと `changed` が 0・絞り込みの間の比べを描く前にしていた | 親を開く前に形を控え、描き直した後に読む |
| D2-06 / D2-09 | `rowSelectionMode: 'single'` の表の `select_rows`・`set_cells` の確認の前に開いた行は断っても開いたまま | ドキュメント |
| D2-08 | 止めたのに合わせて確認の画面が閉じたとき「断った」と返した | 「止めた」と返す |
| D3-01 / D3-05 | 行のグループで `keys: null` と `column` を渡しても `column` を無視し、見せない列のグループも数えた | その列のグループだけを開閉し、見せない列のグループは開閉したことだけを `note` で添える(数は見せない) |
| D3-02 | `registerGridAgentTools` を同じ名前で 2 回呼ぶと、前の登録を外すときに後の登録も外した | 名前ごとに今の持ち主を控え、自分の登録だけを外す |
| D3-03 | `onColumnsChange` の無いグリッドで `pin` / `order` が `changed: true` を返した | 変わらなければ `dropped` で知らせて `changed` にしない |
| D3-04 | 行のグループにまとめて画面で隠れた列を `read_rows` で読めなかった | 読める |
| D3-06 | 行の並びから見せない列のグループの境が分かる | ドキュメント(位置の箇条) |
| D4-01 | `/lite`・`/lazy` で、表に無い機能のハンドル(`getPageInfo` / `getGroupRows`)を呼んで開発時の警告が出た | `getCapabilities()` で無い機能は呼ばない |
| D4-03 | serverSide で読み込んでいない行のキーを引けず、わけが分からなかった | 見つからないときに理由を添える |
| D4-05 | `/lazy` で機能を読み込む間に呼ぶと「表がページに無い」とだけ返した | 読み込み中の可能性も言う |
| D4-06 | `set_cells` に同じセルを 2 回・`select_rows` の `all` / `none` にキーを渡すと黙って片方を捨てた | 何も変えずに断る(`set_cells` は 1.14.0 から = CHANGELOG の「修正」) |

### 確かめ(直した後)

| 確かめ | 結果 |
| --- | --- |
| ゲート | `tsc -b` 0・`tsc -p tsconfig.vitest.json` 0・eslint 0・`vp test` 396 ファイル / 4,817 件・Solid 版の typecheck / test 67 ファイル 610 件 / test:ssr / test:prod・`build:lib`・`types:check`・`examples:check` 4 つ、すべて通過 |
| ハーネス `t-agent-tools.mjs`(105 項目) | React 版・Solid 版とも Chromium 105 / 105(本物の WebMCP = `--enable-features=WebMCP` を含む)・Firefox と WebKitGTK 101 / 101(本物の WebMCP の 1 項目は Chromium だけなので SKIP) |
| 2.1.0 との `t-diff.mjs`(`SSG_DIFF_HTML=1`、前 = 2.1.0 のタグの作業ツリー、後 = この作業。全部入りの入口) | React 版 39 / 40・Solid 版 36 / 40(既定の 5 シナリオ × 種 8、120 手ずつ)。差の出た 5 つはどれも属性の並び(`aria-readonly` / `aria-invalid` と `aria-controls` の順)か、ある手で作った行とセルの数で、1 つずつ回し直すと 4 つは同じ。残る Solid 版の label 種 7 は、2.1.0 どうし・この作業どうしでも同じ種で 3 回に 1 回ほど出る揺れ(前と後を入れ替えると出ない)。この作業が全部入りで変えたのはハンドルの `getCapabilities()`・`applyState` の詳細フィルターの渡し方(D1-02)・エクスポートの `treeMatched` だけで、どれも `t-diff.mjs` の操作では描き方に届かない |
| 大きさ(`size:check`) | full 295.93 / lite 131.64 / standard 161.54 / lazy 187.25 / solid-full 321.04 / solid-lite 142.66 / solid-standard 178.05 / solid-lazy 204.19KB は上限の中(`getCapabilities()` と `treeMatched` の分 +0.3〜0.4KB)。上限を超えるのは `/ai` の 3 つ: ai 15.66(上限 15.6)/ ai-agent 34.19(18.9。段 7 の直しの後は 34.78)/ solid-ai 16.35(16.3)KB。ドキュメントの数(道具だけで約 34.3KB、`GridAskBar` と一緒で約 38.7KB。段 7 の後は 34.8 / 39.2KB)は利用側で束ねた形で測った。設計の見込み 22〜25KB を約 10KB 外した(うち約 13KB は道具の英語の説明。AI に渡す文なので削ると道具の使われ方が落ちる)。上限は PR のときに聞く |

## 段 7(2026-12-20): 本物の Claude での確かめ

PR #125 を開いた後、ユーザーから「AI 自身が、この道具が出している情報をもとに表を操作できることが大事。そこはどうか(UI SDK のように表の振る舞いを AI に伝えるものがあるか)」と問われた。段 6 の実アプリの点検は Playwright が道具を呼んだもので、AI が説明を読んで道具を選べるかは確かめていなかったので、マージの OK の前に本物の Claude で確かめた。

### やり方

- ページ `audit/agent-eval/2026-12-20/`(1 つの HTML。作り方と中身は同じディレクトリの README)。ユーザーが自分の Claude Console の API キー(Max プランに付く API の利用枠)を、自分の Chrome で開いたページに入れて回す。キーはこのスレッドにもリポジトリにも通さない。確かめが済んだら Console でキーを消す。
- 3 つのモデル(`claude-sonnet-5-5` / `claude-opus-5-5` / `claude-haiku-5-5`)× 29 の日本語の頼み(受注の表 23・部品表の木 4・グループ 2)。考える量は `medium`、道具は `useGridAgentTools` の 12(読む・書く・行の選択も許す)を説明のまま渡す。system はページの短い前置きだけで、表の使い方は書かない(道具の説明だけで使えるかを見る)。
- 判定は頼みの後の表の状態を公開のハンドルで読む(答えの文ではなく表で見る)。偽の API でページを通しで動かす `oracle-test.mjs` で、正しい手順なら 29 / 29、何もしなければ 1 / 29(見せない列の頼みを断る O22 だけ)になることを先に確かめた。

### 1 回目(直す前の d8406bf)

| モデル | 通過 | 道具の呼び出し | 費用 |
| --- | --- | --- | --- |
| Sonnet 5.5 | 29 / 29 | 55 | 約 $0.80 |
| Opus 5.5 | 29 / 29 | 65 | 約 $1.74 |
| Haiku 5.5 | 29 / 29 | 60 | 約 $0.05 |

合計約 $2.6、約 5 分。結果の表は通ったが、道具の呼び出しと考えの要約を読むと、引っかかりが 3 つあった(どれも最後は正しい状態にたどり着いた)。

| ID | 何が起きたか | 直したこと |
| --- | --- | --- |
| E-1 | Sonnet の O11(列を隠す)で `set_view` に `filters: ""` / `hide: ""` を渡し、返ってきたのが画面向けの日本語の文「AI の答えが表への指示になっていませんでした」だけで、どこが違うかが分からず 2 回目で直した。`sort` が配列でない・`search` が文字でないときは黙って捨てて残りを入れていた(1.14.0 から) | `set_view` の入力の形を先に調べ、違えば何も変えずに「どの項目がどう違うか」を英語で返す(`filters must be an array of conditions ([] for none), not the string ""` など)。JSON でない入力も英語の文に。CHANGELOG の「修正」 |
| E-2 | 部品表の木を「ねじ」で絞った T3 で、Haiku と Sonnet が「3 行が表示されています」と答えた。実際は当たった行の親も木の形を保つために出ていて、`rowCounts.shown` は当たった行だけを数える | `read_rows` の木の形に `matched: false`(絞り込みに当たらず、当たった行の親として出ている行)。絞り込んだツリーデータの表では `get_view` / `set_view` / `set_advanced_filter` の結果に `rowCountsNote`(件数は当たった行だけで、親は数えないこと)を添える |
| E-3 | グループの表の G1(大阪のグループだけ開く)で、Haiku が `keys: null` で全部開いてから 4 つ閉じた。Sonnet と Opus は `keys: ["大阪"]` で開いた | `open_rows` の説明を書き直した(`keys` は一部を開くなら並べる・`null` はすべて、グループの `keys` は `view.rowGroups` のとおりの道筋か名前で行のキーではない、`column` は名前の属する列、詳細行はまとめて開けない ほか) |

直した後: 道具の単体テスト(新しく E-1・E-2 の 2 件)、全ゲート(`vp test` 396 ファイル / 4,819 件・Solid 版 610 件・`build:lib`・`types:check`)、ハーネス `t-agent-tools.mjs` は React 版・Solid 版とも Chromium 105 / 105、ページの `oracle-test.mjs` は 29 / 29 と何もしないとき 1 / 29。大きさは説明が増えた分 ai-agent 34.19 → 34.78KB(ドキュメントの数は道具だけで約 34.8KB、`GridAskBar` と一緒で約 39.2KB)、ai 15.66・solid-ai 16.35KB は変わらない。

### 2 回目(直した版)

直した版(11f3300)のページをユーザーが同じ設定(考える量 `medium`)で回した。

| モデル | 通過 | 道具の呼び出し(1 回目) | 失敗した呼び出し | 費用 |
| --- | --- | --- | --- | --- |
| Sonnet 5.5 | 29 / 29 | 55(55) | 0(1 回目は 1 = E-1) | 約 $0.82 |
| Opus 5.5 | 29 / 29 | 66(65) | 0 | 約 $1.76 |
| Haiku 5.5 | 29 / 29 | 57(60) | 0 | 約 $0.05 |

合計約 $2.6(2 回で約 $5.2)。直した 3 つの所:

- E-1: Sonnet の O11 は今回は 1 回目から正しい形で呼んだので、新しい知らせは出番が無かった(知らせの中身は単体テストで確かめている)。
- E-2: T3 で Sonnet は「該当は 17 行中 3 行。木の形を保つため親の行も表示」、Opus は「親の行は 3 件には入っていない」と答えた。Haiku は「該当は 3 件」で、親には触れないが誤りではない。
- E-3: G1 で Haiku も `keys: ["大阪"]` の 1 回で開いた(1 回目は全部開いてから 4 つ閉じた)。

ほかの頼みで呼び出しが増えたのは、書いた後や絞った後に `read_rows` で確かめた分だけ(Haiku・Sonnet の O13、Opus の O15、Sonnet の O23)で、失敗や捨てられた条件(`dropped` / `skipped`)は 3 つのモデルとも 0。気づいた小さなこと(記録だけ): Sonnet が O13 の答えに「ページをまたぐ分もチェック済み」と書いた(この表はページ送りなし。`select_rows` の `all` は絞った行のすべてなので中身は正しい)。Opus は O15 で行を探すために注文番号で絞り込み、そのことを答えに書いた(頼みの外の変更だが言い添えているので直さない)。

### 3 回目(考える量 `low`)

ユーザーの問い「effort low は試さなくても大丈夫か」を受けて、同じ直した版のページを考える量 `low` で回してもらった(`low` は考える量だけでなく道具を呼ぶ回数も減り、確かめを省きがちになるので、Haiku が `medium` で通ったこととは別の確かめになる)。

| モデル | 通過 | 道具の呼び出し(`medium`) | 最初に `get_view` を読まなかった頼み(`medium`) | 失敗した呼び出し | 費用 |
| --- | --- | --- | --- | --- | --- |
| Sonnet 5.5 | 29 / 29 | 53(55) | 10(10) | 0 | 約 $0.81 |
| Opus 5.5 | 29 / 29 | 59(66) | 9(6) | 0 | 約 $1.69 |
| Haiku 5.5 | 29 / 29 | 57(57) | 13(10) | 0 | 約 $0.04 |

合計約 $2.5(3 回で約 $7.8)。費用と時間は `medium` とほとんど変わらない(費用の多くは道具の説明と `get_view` の結果の入力のため)。`low` では表の様子を先に読まずに動く頼みが少し増えたが、どれも結果から立て直した。例: Opus の O15(A-1003 の金額を直す)は最初に全体の検索で探そうとし、見せない列のある表なので検索は使えず `dropped` に「検索の文字は変えない設定です」が返り、`read_rows` で行を見つけて書いた。

記録だけ: `set_view` の `dropped` / `kept` の文は `GridAskBar` と同じ日本語の画面向けの文のまま(1.14.0 から)。3 つのモデルとも読めて立て直したので今は直さない。英語の利用者や小さいモデルで困る例が出たら、道具の結果だけ英語の理由にするのを考える。

結論: 3 つのモデルとも、考える量 `medium` でも `low` でも、道具の説明と結果だけで 29 の頼みを表の操作にできた。道具の説明は今の形で出す。