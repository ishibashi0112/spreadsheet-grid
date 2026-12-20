# AI エージェントの道具を広げる(目標 2)

2026-12-20 開始。2026-12-19 の Headless の調べ(UI SDK のように「部品の今の状態」と「名前の付いた操作」を AI が読んで呼べるようにする考え方)から決めた 3 つの目標の 2 つ目。目標 1(A 案 = `/lite` を core に寄せて小さくする)はパイロットの結果で止めた(`docs/audits/2026-12-19-core-features/README.md` の「決めたこと」)ので、機能ごとの「AI に見せる状態と操作」は機能の部品ではなく `/ai` の道具の中の機能ごとの表に置く。

設計は Claude Doc「AI エージェントの道具を広げる設計(目標 2)」https://claude.ai/artifact/TVxPFFcFnWJLjDyVoMGVfv 。範囲のカードの答えは「中: 開閉・変更まで広げる」(2026-12-20、ことばで)。同じ返事で「大」(行の選択・メモ・行の追加と削除)も何らかの形でやりたいとのことで、調べ直すと行の選択は今のハンドル(`getRowSelection` / `setRowSelection`)で足りるので今回に入れる。メモの書き込みと行の追加・削除はハンドルに新しいメソッドが要るので次の PR(ハンドルの形を見本で選んでもらってから)。

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | 基準のゲート・この記録 | 済み(25d5610 = 2.1.0 と同じ packages/: tsc ×2 0・eslint 0・`vp test` 392 ファイル / 4,705 件) |
| 2 | フィルター: `set_view` の文字の条件の種類と 2 つ目の条件、`set_advanced_filter`、`get_view` の読み取り | 未着手 |
| 3 | ハンドルの `getCapabilities()`・`set_page`・`open_rows`・`get_view` の開閉とページと列の固定・並び | 未着手 |
| 4 | `read_rows` の木の形とグループ行・`read_changes`・`revert_changes`・行の選択 | 未着手 |
| 5 | ドキュメント(API リファレンス 日本語・英語・ガイド・Skill・CHANGELOG)・デモ・プレイグラウンド | 未着手 |
| 6 | 全ゲート・ハーネス `t-agent-tools.mjs`(本物の WebMCP、React 版・Solid 版 × Chromium / Firefox / WebKitGTK)・2.1.0 との `t-diff.mjs`・別視点のレビュー・実アプリ 4 本 | 未着手 |
| 7 | PR とマージの OK | 未着手 |

## 決めたこと

| 場面 | 決まり |
| --- | --- |
| 置き場所 | 道具は core `logic/gridAgentTools` のまま、公開のハンドルだけを使う(React 版の `useGridAgentTools` と Solid 版の `createGridAgentTools` が同じに動く)。機能ごとの「状態・操作・効いているか」は道具の中の表 |
| 大きさ | 全部入り・`/lite`・`/lazy` が増えるのはハンドルの `getCapabilities()` の分だけ(+0.1〜0.3KB の見込み)。`/ai` の `GridAskBar`(構成 `ai`)は変えない |
| 入れないもの | 元に戻す / やり直す(履歴に誰の変更かが無く、利用者の編集まで戻す)・グループにする列の変更(列定義を書き直す)・`GridAskBar` の答えの形(デモの見本の答えを記録し直すことになる) |
| 版 | 2.2.0(minor)。1 つの PR |