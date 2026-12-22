# カスタムした表も AI が扱えるようにする(2.6.0 の候補)

2026-12-22 開始。ユーザーの依頼「カスタマイズできることを強みにしたいので、それで AI が認識できなくなることは避けたい」。設計は Claude Doc https://claude.ai/artifact/QECZgFrCxVkEXkhyLfQCRU 、範囲はカードの答え「3 段すべて作る」(2026-12-22)。最後に、ユーザーの API キーで本物の Claude に聞いて確かめる。

## 決めたこと

| 場面 | 決まり |
| --- | --- |
| 1 段目(黙って壊れる・黙って抜ける所) | 書いた後の値がオブジェクトでなくなる書き込みは `setCellValues` / `set_cells` で飛ばす(`noTextForm`)。判断は「パーサがあるか」ではなく書いた後の値(`setValue` が自分で文字を読む列があるため)。オブジェクトのセルは `valueFormatter` の文字、無ければ空 + `unreadable`。`exportable: false` は `notReadable`。残した自前の条件は文字(`filterValueFormatter`)つきで知らせる |
| 人の貼り付け・フィル | 今までどおり文字で上書きし、開発時に 1 回知らせるだけ(止めるのは 3.0 の候補 = `docs/next-major.md` の AI-1) |
| 2 段目 列の `ai` | `hint` / `read(row)` / `filter: { description, schema, parse }`。`filter` は道具の `set_view` の `customFilters` と `GridAskBar` の両方で効く |
| 2 段目 道具の `actions` | 1 つごとに道具 `<name>_<action.name>`。行う前に必ず `confirm` で聞き、`confirm` が無ければ行わない(`readOnly` / `confirm: false` を除く)。聞く間に行が変わったら行わない |
| `schema` / `input` | JSON Schema か Standard JSON Schema(Zod 4.6.7 で確かめた)。Zod への依存は足さない(テストだけの devDependency) |
| `get_view` に操作の一覧を足さない | 操作は 1 つずつ道具として出るので、AI は道具の一覧で分かる。行ごとに今できるかは `read_rows` の `actions` |
| 3 段目 | `/testing` の `findAiGaps(container, tools)`。1 行も描かれていないときは例外(空の表を「問題なし」にしない) |

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | core・React 版・Solid 版・`GridAskBar`・`findAiGaps` | 済み(テスト `customTables.integration.test.tsx`・`agentTools.parity.test.tsx` ほか) |
| 2 | API リファレンス・ガイド 4 本(日本語・英語)・README・Skill・CHANGELOG・型のテスト | 済み |
| 3 | デモ(`ai-custom-demo.tsx`)とプレイグラウンド | 済み |
| 4 | 別視点の見直し・ハーネス(3 つのブラウザ) | 済み(下) |
| 5 | 実アプリでの点検 | これから |
| 6 | 本物の Claude での確かめ(ユーザーの API キー) | これから |
| 7 | 全ゲート・大きさの上限・PR | これから |

## 別視点の見直し

差分を読み直して見つけたもの。

| ID | 重さ | 中身 | 対応 |
| --- | --- | --- | --- |
| R-1 | 中 | 聞いている間に行が変わったかを列の値だけで比べていたので、`ai.read` にだけ出る変化(列に無い項目)では止まらなかった | 直した(`rowSignature` に `ai.read` の文字も入れる。`delete_rows` も同じ) |
| R-2 | 低 | `z.toJSONSchema()` の結果をそのまま渡すと `$schema` が道具の定義に残った | 直した |
| R-3 | 低 | `findAiGaps` は、セルに値(`A`)・AI に候補の名前(`カテゴリ A`)を見せている select の列も出す | そのまま(画面と AI の読む文字が本当に違う)。ガイドに直し方を書いた |

## ハーネス

`t-ai-custom.mjs`(新しい 30 項目)は React 版・Solid 版とも Chromium 159 で 30 / 30、Firefox 162 と WebKitGTK 2.52.6 で 27 / 27(本物のクリップボードと WebMCP は Chromium だけなので飛ばす)。前からの `t-agent-tools.mjs` は Chromium で両版 123 / 123。