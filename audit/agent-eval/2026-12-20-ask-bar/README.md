# 本物の Claude で「ことばで絞り込み」(GridAskBar)を確かめる(2026-12-20)

入口 `/ai` の `GridAskBar` / `useGridAsk`(0.57.0 から)が、今の版でも本物の Claude で使えるかを確かめるページです。本物の Claude で確かめたのは 2026-10-28(0.57.0、サイトのデモの見本の答えを記録したとき)が最後で、その後に 1 つの列に 2 つの条件(1.17.0)・詳細フィルターを残す(1.21.0)・知らせの `kept`(2.0.0)・道具と共通の規則 `gridAskViewRules`(PR #125)で中身が変わったため(ユーザーの依頼「既存の AI 機能についても問題なく機能するのか」)。

作りは道具のページ(`../2026-12-20/`・`../2026-12-20-notes-rows/`)と同じで、ユーザーの Claude Console の API キーで、ユーザーの Chrome から Anthropic の API を直接呼びます(キーはこのページの中だけで使い、ほかへは送りません)。AI へ送るのはガイド(guides/ai-filter の Claude のタブ)のサーバーの例と同じ中身 = `createGridAskRequest` の `system` / `prompt` / `schema` を `output_config.format` の構造化出力で送り、行のデータは送りません。

## 中身

- `src/data.ts` … 在庫の表 30 行(品番・品名・分類・倉庫・在庫数・単価・入荷日・販売状況・製造月・備考・原価)。列の種類はバーが読む種類をひととおり(`text` / `textSet` / `set` / `numberSet` / `number` / `dateSet` / `select` / 日付を文字で書いた `date` / 条件の無い列)。原価は `columnHints` で AI に見せない列。入荷日は開いた日から数えて置く(「先月」「今月」「ここ 1 か月」がいつ開いても同じに確かめられる)。
- `src/cases.ts` … 34 の頼み。サイトのデモの例の文 7(D1〜D7)・列の種類ごとの条件 10(E1〜E10)・続けての頼み 4(R2〜R5。準備で前の条件を入れてから頼む)・AI が変えない条件を残す 2(K1 = 単価に 2 つの条件 / K2 = 詳細フィルター)・許していないこと・無い列 6(P1 = 並べ替えを許さない表 / P2 = 列を隠すのを許さない表 / P3 = 見せない列で並べる / P4〜P6 = 見せない列・無い列で絞る・並べる。P4〜P6 は 1 回目の結果の後に足した)・そのほか 5(X1 英語 / X2 表と関係ない頼み / X3 / X4 条件の無い列 / X5 無い列)。確かめは答えの JSON の形ではなく、バーが反映した後の表(見えている行・並び・隠した列・残した条件)と、利用者へ知らせたか(AI の知らせ `unsupported` か使えなかった部分 `dropped`)で決める。
- `src/main.tsx` … ページ。頼みごとに表とバーを作り直し、本物のバー(`GridAskBar`)の入力欄に文を入れて送る(バーの `ask` が SDK を呼ぶ)。
- `src/runner.ts` … SDK の呼び出し(`messages.create`、`max_tokens` 4096、`output_config` の `effort` と `format`。effort を受け付けないと 400 のときだけ外して送り直す)。
- `build.mjs` … esbuild で 1 つの HTML にまとめる(見た目は `../2026-12-20/src/page.css`)。
- `oracle-test.mjs` … 偽の API でページを通しで動かす確かめ(Playwright)。

## 作り方

```sh
vp run build:lib
mkdir -p /tmp/aedeps && (cd /tmp/aedeps && npm init -y >/dev/null && npm install @anthropic-ai/sdk@1.23.0)
SDK_NODE_MODULES=/tmp/aedeps/node_modules node audit/agent-eval/2026-12-20-ask-bar/build.mjs /tmp/ask-eval.html
node audit/agent-eval/2026-12-20-ask-bar/oracle-test.mjs /tmp/ask-eval.html oracle
```

偽の API の確かめ: `oracle`(正しい答え)は 34 件すべて通る(3 つのモデル)、`alt`(同じ表になる別の書き方の答え = 期間を `between` で・赤を検索で・0 か 1 を `in` で・西日本を `notIn` で・備考はできないと知らせる ほか)も 34 件すべて通る、`noop`(何も変えない答え)は 0 件。判定が書き方ではなく表で決まり、甘くないことの確かめ。作る途中で 1 つ直した: K2 の準備の詳細フィルターは `enableAdvancedFilter` の表でないと効かない(表に付けた。バーの答えの読み方は変わらない)。

## 使い方(ユーザー)

1. HTML を Mac に保存して Chrome で開く。
2. API キーを貼り、「すべて実行」(考える量の既定はガイドの例と同じ low)。実行中はタブを前に出したままにする(後ろにすると表の描き直しが止まる)。
3. 終わったら「結果を保存」で JSON を落とし、スレッドに付ける。
4. 確かめが済んだら Console でキーを消す。

## 結果

1 回目(2026-12-20 12:50Z、ユーザーが回した。31 の頼み・考える量 low・$0.61): Sonnet 5.5 と Opus 5.5 は 31 / 31、Haiku 5.5 は 30 / 31。外れたのは P3(AI に見せない原価の列で並べる頼み)で、Haiku が単価の降順に並べ、知らせに「原価の列はないため、代わりに単価(税抜)の高い順に並べました」と書いた。直したこと(A-1): system の文の最後の決まりに「列を作らないだけでなく、別の意味の列で代わりにしない(売値は原価ではない)」を足した(core `gridAsk.ts`)。同じ形の頼みを 3 つ(P4〜P6)足して 2 回目を頼んだ。

2 回目(2026-12-20 13:00Z、34 の頼み・考える量 low・$0.67): 3 つのモデルとも 34 / 34。P3〜P6 は 3 つとも表を変えずに断り、D1〜D7 の答えは 1 回目と同じ表(Haiku の `sort` の `null` / `[]` と知らせの言い回しだけ違う)。結果の記録は `docs/audits/2026-12-20-agent-tools-3/README.md` の「段 6b」。