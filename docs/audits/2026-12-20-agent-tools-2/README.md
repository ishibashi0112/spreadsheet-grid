# AI エージェントの道具を広げる(目標 2)

2026-12-20 開始。2026-12-19 の Headless の調べ(UI SDK のように「部品の今の状態」と「名前の付いた操作」を AI が読んで呼べるようにする考え方)から決めた 3 つの目標の 2 つ目。目標 1(A 案 = `/lite` を core に寄せて小さくする)はパイロットの結果で止めた(`docs/audits/2026-12-19-core-features/README.md` の「決めたこと」)ので、機能ごとの「AI に見せる状態と操作」は機能の部品ではなく `/ai` の道具の中の機能ごとの表に置く。

設計は Claude Doc「AI エージェントの道具を広げる設計(目標 2)」https://claude.ai/artifact/TVxPFFcFnWJLjDyVoMGVfv 。範囲のカードの答えは「中: 開閉・変更まで広げる」(2026-12-20、ことばで)。同じ返事で「大」(行の選択・メモ・行の追加と削除)も何らかの形でやりたいとのことで、調べ直すと行の選択は今のハンドル(`getRowSelection` / `setRowSelection`)で足りるので今回に入れる。メモの書き込みと行の追加・削除はハンドルに新しいメソッドが要るので次の PR(ハンドルの形を見本で選んでもらってから)。

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | 基準のゲート・この記録 | 済み(25d5610 = 2.1.0 と同じ packages/: tsc ×2 0・eslint 0・`vp test` 392 ファイル / 4,705 件) |
| 2 | ハンドルの `getCapabilities()`・フィルター: `set_view` の文字の条件の種類と 2 つ目の条件、`set_advanced_filter`、`get_view` の読み取り | 済み(下の「段 2」。サイズの上限は PR のときに聞く) |
| 3 | `set_page`・`open_rows`・`get_view` の開閉とページと列の固定・並び | 未着手 |
| 4 | `read_rows` の木の形とグループ行・`read_changes`・`revert_changes`・行の選択 | 未着手 |
| 5 | ドキュメント(API リファレンス 日本語・英語・ガイド・Skill・CHANGELOG)・デモ・プレイグラウンド | 未着手 |
| 6 | 全ゲート・ハーネス `t-agent-tools.mjs`(本物の WebMCP、React 版・Solid 版 × Chromium / Firefox / WebKitGTK)・2.1.0 との `t-diff.mjs`・別視点のレビュー・実アプリ 4 本 | 未着手 |
| 7 | PR とマージの OK | 未着手 |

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