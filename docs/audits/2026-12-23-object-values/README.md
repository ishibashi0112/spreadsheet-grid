# 値がオブジェクトのセルを、文字で上書きしない(AI-1)

2026-12-23 開始。セルの値が `{ id, name }` のようなオブジェクトの列で、貼り付け・エディタの確定・フィル・`Ctrl+R` などの人の操作がオブジェクトを文字に置き換え、`id` が消えていた。2.6.0 で AI の道具と `setCellValues` だけ守り、人の操作は 3.0 の候補 AI-1 にしていたもの。ユーザーの依頼「早めに直したい」と「データとして持てることをドキュメントに」で、2.7.0 で直す。決め方のカードの答えは「既定で守る」(2026-12-23)。

## 決めたこと

| 場面 | 決まり |
| --- | --- |
| 止めるもの | 人の操作(貼り付け・エディタの確定・`Delete`・フィルハンドル・`Ctrl+D` / `Ctrl+R` / 一括入力・置換など)で、書いた後の値がオブジェクトでなくなる書き込み。`null` / `undefined` で空にするのは通す |
| 知らせ方 | 前からの `validationMode: 'reject'` と同じ道。エディタは開いたまま理由を出し、貼り付けは `onPasteSkipped` の `reason: 'invalid'`。文言 `objectValue`(「文字では書き換えられません」)。開発時は列ごとに 1 回、直し方を console に出す |
| 列の `validate` との順番 | `validate`(`'reject'`)が先。そのメッセージを優先する |
| 直し方(利用側) | 文字からオブジェクトを作る `setValue` か `parseClipboardValue` を書く。文字のまま入れてよい列は `parseClipboardValue: (text) => text` |
| 対象外 | 空のセル(ただし `[object Object]` という文字だけは書かない)・`Date`・`toString` を持つクラスの値(Decimal / Dayjs など)・複数選択の列・利用側のコードが決めた値(custom エディタの commit・`renderCell` の `setValue`・`fillRow`・`getFillValue`・`applyRows`) |
| `setCellValues` と AI の道具 | 2.6.0 のまま(文字を許した列でも、オブジェクトを文字にはしない) |
| ガイド | `guides/object-values`(日本語・英語、デモつき) |

作り: core `logic/objectValueGuard`・`logic/validation` の `decideCellWrite` / `decideCommitWrite`。

## 別視点の見直し

| ID | 重さ | 内容 | 対応 |
| --- | --- | --- | --- |
| H1 | 高 | `getValue` だけで `setValue` の無い列は、行の下のオブジェクト(`row[key]`)を見ておらず、守りを抜けた | 直した(テスト・比較テスト) |
| M1 | 中 | 結合の列で、利用側のコードが決めた値の写しまで止めた | 直した(テスト) |
| M2・M3 | 中 | 列の `validate` のメッセージより守りが先に出た | 直した(テスト) |
| M4 | 中 | Decimal / Dayjs のように文字に戻せる値まで止めた | 対象外にした(テスト) |
| M5・D1・D2・D4 | 中・低 | ガイドの説明の不足 | 書いた |
| M6 | 中 | チェックボックスの列の値がオブジェクトだと、切り替えは `true` で上書きし、`Delete` は止まる | 記録だけ(列の作りがそもそも合っていない) |
| L1 | 低 | `parseClipboardValue` が 2 回呼ばれることがある | 記録だけ |
| L2〜L4 | 低 | 細かい重複と案内の出方 | 記録だけ |
| L5 | 低 | `setCellValues` と人の操作で決まりが違う | ガイドに書いた |

## 実アプリでの点検

pack した版(中身は 2.6.0 + この変更)を入れた 3 本。ガイドのコードは `gen.cjs` が 1 文字も変えずに写す。ソースは `audit/dogfood/2026-12-23-object-values/`。

| アプリ | 中身 | 1 回目 | 直した後 |
| --- | --- | --- | --- |
| OV1 | React 19。ガイドの列で作った担当の表(同じ名前の人がいる) | 41 / 46 | 46 / 46 |
| OV2 | React 19。直しを書いていないオブジェクトの列(人・ラベルの配列・Date・複数選択)とセル単位・行単位の編集 | 51 / 53 と開発時の知らせ 2 / 2 | 52 / 53 と 2 / 2 |
| OV3 | Solid 2.0。英語。signal と store の行 | 143 / 152 | 152 / 152 |

値の入ったオブジェクトのセルが文字になった例は、1 回目から 0。1 回目の外れで直したもの: ガイドの例に `filterType: 'set'` と `width` が無い・`description` は `search: true` の一覧にだけ出る・並べ替えの順の説明・`[object Object]` が空のセルに入る・英語の文言が狭い列で切れる・下の切り取り。ガイドと合わせて期待を直した所は、`check.cjs` の項目の名前に「ガイドのとおり」と書いた。

- 切り取り(1.10.0 から): 名前でコピーする select(`clipboard: 'label'`)で同じ名前の候補が 2 つあると、切り取って貼ったとき別の候補になり、元のセルも空になった。元のセルを残すように直した(core `controllers/clipboardController` の `cutValuesRoundTrip`)。貼った先が最初の候補になるのは前からの決まり(ガイドに書いた)。

記録だけ:

- OV2 の残り 1 件: 打ってから表の外を押すと、理由を出さずに元の値へ戻る。前からの `'reject'` の列と同じ動き。値は守られる。ガイドに「`Enter` / `Tab` のときに理由が出る」と書いた。
- `onRowsChange` の中で毎回すべての行を作り直す表は、元に戻すの履歴が切れる(前からの制約)。

## 確かめ

| 確かめ | 結果 |
| --- | --- |
| `vp test` | 411 ファイル / 5,037 項目 全通過 |
| tsc 2 つ・eslint | 0 |
| Solid 版 | 型 0・656 / 656(開発の変換)・656 / 656(本番の変換)・SSR 全通過 |
| `examples:check` / `types:check` | 全通過 |
| `audit:test` の全体(47 本。新しい `t-object-values.mjs` を含む)× Chromium | React 版 2,318 / 2,318・Solid 版 2,319 / 2,319 |
| 大きさ | solid-lite だけ上限を 0.13KB 超える(146.03KB / 145.9KB)。ほかは上限の中(full 303.63 / lite 134.88 / lazy 193.59 / solid-full 330.09 / solid-lazy 211.38KB)。solid-lite の上限は 146.6KB へ上げた(2026-12-23 カードでユーザーの OK) |

していないこと: Firefox / WebKit での確かめ(このコンテナに無い。入力や描き方ではなく値の判定の変更)・2.6.0 との `t-diff.mjs`。

`t-cell-span.mjs` の並べ替えの項目は、`applyState` へ間違った形の `sort` を渡していて並べ替えずに通っていたので直した。