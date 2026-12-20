# 本物の Claude で AI エージェントの道具を確かめる(2026-12-20)

PR #125(2.2.0 の AI エージェントの道具)の 12 の道具を、本物の Claude が道具の説明だけを読んで使いこなせるかを確かめるページです。ユーザーの Claude Console の API キーで、ユーザーの Chrome から Anthropic の API を直接呼びます(キーはこのページの中だけで使い、ほかへは送りません)。結果は `docs/audits/2026-12-20-agent-tools-2/README.md` に書きます。

## 中身

- `src/data.ts` … 受注の表(120 行。地域・状態・金額・注文日ほか、AI に見せない列「原価率」)と部品表の木、列のグループ。乱数の種は固定。
- `src/cases.ts` … 29 の頼み(受注 23・部品表 4・グループ 2)。日本語の頼み、前もって整える状態、答えの後の表の状態を確かめる関数(公開のハンドルだけで読む)。
- `src/runner.ts` … 道具を使うループ(Messages API。adaptive thinking の要約を残す、`output_config.effort`、上位の `cache_control`、`tool_choice` は auto)。道具の結果は 1 つの user メッセージにまとめて返し、`ok: false` は `is_error`。
- `src/main.tsx` … ページ。モデルごとに表を 1 つずつ置き、`useGridAgentTools` の道具を渡す。頼みごとに表を作り直す。結果の表・詳細(道具の呼び出しと結果・考えの要約)・「結果を保存」(JSON)。
- `build.mjs` … esbuild で 1 つの HTML にまとめる(公開の dist を使うので先に `vp run build:lib`)。
- `oracle-test.mjs` … 偽の API でページを通しで動かす確かめ(Playwright)。

## 作り方

```sh
vp run build:lib
mkdir -p /tmp/aedeps && (cd /tmp/aedeps && npm init -y >/dev/null && npm install @anthropic-ai/sdk@1.23.0)
SDK_NODE_MODULES=/tmp/aedeps/node_modules node audit/agent-eval/2026-12-20/build.mjs /tmp/agent-eval.html
node audit/agent-eval/2026-12-20/oracle-test.mjs /tmp/agent-eval.html oracle
```

`oracle` は 29 件すべて通り、`noop`(何もしない)は O22(見せない列の頼みを断る)だけが通る。判定が甘くないことの確かめ。

## 使い方(ユーザー)

1. HTML を Mac に保存して Chrome で開く。
2. API キーを貼り、「すべて実行」。実行中はタブを前に出したままにする(後ろにすると表の描き直しが止まる)。
3. 終わったら「結果を保存」で JSON を落とし、スレッドに付ける。
4. 確かめが済んだら Console でキーを消す。