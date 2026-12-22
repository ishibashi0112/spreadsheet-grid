# 本物の Claude で、カスタムした表を扱えるかを確かめる(2026-12-22)

2.6.0 の「カスタムした表を AI に見せる」(列の `ai` = `hint` / `read` / `filter` と、道具の `actions`)を、本物の Claude が道具の説明だけを読んで使いこなせるかを確かめるページです。作りは PR #126 のときのページ(`../2026-12-20-notes-rows/`)と同じで、ユーザーの Claude Console の API キーで、ユーザーの Chrome から Anthropic の API を直接呼びます(キーはこのページの中だけで使い、ほかへは送りません)。結果は `docs/audits/2026-12-22-ai-custom-tables/README.md` に書きます。

## 中身

- `src/data.tsx` … 経費の承認の表(40 行)。申請者はオブジェクト、タグは配列、状態は値(`waiting`)と画面の文字(承認待ち)が違い、金額とタグは自前の絞り込み(`filterType: 'custom'`)、操作は自分で描いたボタン。
- `src/cases.ts` … 27 の頼み。読む 3(R1〜R3)・自前の絞り込み 7(F1〜F7)・独自の操作 9(A1〜A9)・書く 2(W1 / W2)・`ai` を書いていない同じ表 1(U1)・ことばの絞り込み(`useGridAsk`)5(B1〜B5)。断るべき頼み(A5 = 条件に合わない行、A9 = 確認で「やめる」、W2 = オブジェクトの値、U1 = 読めない列、B5 = 条件をかけられない列)は、表が変わらず、答えに「できない」があれば通る。
- `src/complexCases.ts` … 2 回目の複雑な 15 の頼み(C1〜C15)と、3 回目に足した数える・まとめる 2 つ(C16・C17)。120 行の表で、続けて頼む(`followUps`)・間にユーザーが画面で変える(`before`)・1 つの頼みで絞り込みと書き込みと操作、など。
- `src/main.tsx` … ページ。送る頼みは「複雑な頼み」(C1〜C17 と、1 回目で返事を直した A7 / A8 / U1 の 20 と、3 回目の low で通らなかった C1 / C8 / C9 をあと 2 回ずつ = 26。`effort` の既定は low。既定)・「1 回目の 27 件」・「すべて」から選ぶ。操作の `maxRows` は 120 行の表だけ 10。確認の画面の代わりに、`confirm` は回数を数えていつも「行う」を返す(A9 の表だけ「やめる」)。
- `src/runner.ts` … 前のページの写しに、モデルを Sonnet 5.6 / Opus 5.6 / Haiku 5.5 へ・ことばの絞り込みの構造化出力・断られた答えの記録を足したもの。
- `build.mjs` / `oracle-test.mjs` … 1 つの HTML にまとめる / 偽の API でページを通しで動かす。

## 作り方

```sh
vp run build:lib
mkdir -p /tmp/aedeps && (cd /tmp/aedeps && npm init -y >/dev/null && npm install @anthropic-ai/sdk@1.23.0)
SDK_NODE_MODULES=/tmp/aedeps/node_modules node audit/agent-eval/2026-12-22-custom-tables/build.mjs /tmp/agent-eval-custom.html
node audit/agent-eval/2026-12-22-custom-tables/oracle-test.mjs /tmp/agent-eval-custom.html oracle
```

`oracle` は「すべて」の 50 件が通り(3 つのモデルの表とも)、`noop`(何もせずに「完了しました」と答える)は 1 件も通らない。判定が甘くないことの確かめ。

## 使い方(ユーザー)

1. HTML を Mac に保存して Chrome で開く。
2. API キーを貼り、「実行」。実行中はタブを前に出したままにする(後ろにすると表の描き直しが止まる)。
3. 終わったら「結果を保存」で JSON を落とし、スレッドに付ける。
4. 確かめが済んだら Console でキーを消す。