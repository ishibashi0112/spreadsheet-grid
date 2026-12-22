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
| 5 | 実アプリでの点検 | 済み(下。75 / 75) |
| 6 | 本物の Claude での確かめ(ユーザーの API キー) | ページを渡した(下)。結果待ち |
| 7 | 全ゲート・全体のハーネス・2.5.0 との比較 | 済み(下) |
| 8 | PR・大きさの上限(ユーザーの OK) | これから |

## 別視点の見直し

差分を読み直して見つけたもの。

| ID | 重さ | 中身 | 対応 |
| --- | --- | --- | --- |
| R-1 | 中 | 聞いている間に行が変わったかを列の値だけで比べていたので、`ai.read` にだけ出る変化(列に無い項目)では止まらなかった | 直した(`rowSignature` に `ai.read` の文字も入れる。`delete_rows` も同じ) |
| R-2 | 低 | `z.toJSONSchema()` の結果をそのまま渡すと `$schema` が道具の定義に残った | 直した |
| R-3 | 低 | `findAiGaps` は、セルに値(`A`)・AI に候補の名前(`カテゴリ A`)を見せている select の列も出す | そのまま(画面と AI の読む文字が本当に違う)。ガイドに直し方を書いた |

## ハーネス

`t-ai-custom.mjs`(新しい 30 項目)は React 版・Solid 版とも Chromium 159 で 30 / 30、Firefox 162 と WebKitGTK 2.52.6 で 27 / 27(本物のクリップボードと WebMCP は Chromium だけなので飛ばす)。前からの `t-agent-tools.mjs` は Chromium で両版 123 / 123。

## 実アプリでの点検

pack した版で 3 本(`audit/dogfood/2026-12-22-ai-custom-tables/`)をライトとダークで動かし、道具を Playwright から呼んだ。75 / 75。ライブラリの不具合は見つからなかった(落ちた項目はアプリか確かめの台本の側)。アプリを書くときに気を付ける所: 表の上に重ねる自前の画面は表のセルより上の `z-index` が要る・クラスでダークにするページでは `GridAskBar` にも `theme="class"` が要る。

## 本物の Claude で確かめるページ

`audit/agent-eval/2026-12-22-custom-tables/`(作り方と読み方は同じ場所の README)。27 の頼み(読む 3・自前の絞り込み 7・独自の操作 9・書き込み 2・`ai` を書かない同じ表 1・`GridAskBar` の側の構造化出力 5)を Sonnet 5.6 / Opus 5.6 / Haiku 5.5 に送る。偽の API で、正しい呼び出しなら 3 つとも 27 / 27、何もしなければ 0 / 27 になることを先に確かめた。結果は返ってきてからここに書く。

## 大きさ

| 構成 | 2.5.0 の上限 | 実測 |
| --- | --- | --- |
| ai | 16.2 | 17.65 |
| ai-agent | 39.4 | 44.46 |
| solid-ai | 16.9 | 18.36 |

ほかの 8 つは上限の中(full 303.39 / lite 134.72 / standard 166.96 / lazy 193.36 / solid-full 329.81 / solid-lite 145.80 / solid-standard 184.25 / solid-lazy 211.13KB)。ai-agent は約 +5.6KB で、設計のときの見込み(+2.7KB)より大きい。上限の引き上げはマージのときにユーザーに聞く。

## 全ゲートと全体の確かめ

- tsc 2 つ・eslint 0、`vp test` 409 ファイル / 5,009、Solid 版は typecheck 0・開発の変換 649・本番の変換 649・SSR 15、`examples:check` と `types:check` はすべて ok、サイトのビルド 0。`size:check` は上の 3 つが上限を超えて落ちる(ユーザーの OK 待ち)。
- `audit:test` の全体(46 本。Chromium、3 本ずつ並べて実行): React 版 2,295 / 2,295、Solid 版 2,295 / 2,296。落ちた 1 件は `t-popup-slots-2.mjs` の「背の高い列メニュー: 同じ」で、単独で 3 回回すと 3 回とも 59 / 59。並べて回したときの時間の揺れと見ている。
- 新しい設定を使わない表の 2.5.0(e45e976)との比較(`t-diff.mjs`、`SSG_DIFF_HTML=1`、両版 × 5 シナリオ × 種 8 個 × 120 手): 80 通りのうち 76 通りは 1 回目で差なし。残る 4 通り(React 版 grouping 5 / detail 1、Solid 版 detail 8 / rowdrag 3)は回し直すと差が消える回がある。Solid 版 rowdrag 3 は単独でも 3 回に 1 回出た。2.5.0 どうしを比べても 32 通りのうち 4 通りで差が出て、うち 2 つは同じ種の同じ手(grouping 5 の手 52、rowdrag 3 の手 49)だったので、今回の変更ではなく時間の揺れ。