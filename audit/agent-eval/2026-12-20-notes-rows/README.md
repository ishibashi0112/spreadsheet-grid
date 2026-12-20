# 本物の Claude でメモと行の追加・削除の道具を確かめる(2026-12-20)

PR #126(2.2.0 のメモの書き込みと行の追加・削除)で足した 3 つの道具(`set_notes` / `add_rows` / `delete_rows`)と、`read_rows` が返すメモを、本物の Claude が道具の説明だけを読んで使いこなせるかを確かめるページです。作りは PR #125 のときのページ(`../2026-12-20/`)と同じで、ユーザーの Claude Console の API キーで、ユーザーの Chrome から Anthropic の API を直接呼びます(キーはこのページの中だけで使い、ほかへは送りません)。結果は `docs/audits/2026-12-20-agent-tools-3/README.md` に書きます。

## 中身

- `src/cases.ts` … 22 の頼み。メモ 6(N1〜N6)・行を足す 5(R1〜R5)・行を消す 4(D1〜D4)・木の表 1(T1)・前の版の頼みから 6(O1 / O6 / O13 / O15 / O16 / O17。新しい道具を足しても前の道具を取り違えないか)。表は前のページの `src/data.ts`(受注 120 行・部品表の木)を使い、メモは 3 つ(A-1005 の状態・A-1012 の顧客・A-1040 の注文日)を前もって書いておく。断るべき頼み(N6 = 見せない列のメモ、R5 = 地域でまとめた表に行を足す、D4 = 見せない列に値のある行を消す、T1 = 木の表に行を足す)は、表が変わらず答えがあれば通る。
- `src/main.tsx` … ページ。受注の表は `cellNotes` / `onCellNotesChange` / `createRow`(新しい行の番号は A-2001 から)と、道具の `editNotes` / `addRows` / `deleteRows` を付ける。見せない列(原価率)の表・地域でまとめた表・部品表の木も同じ道具を出す。
- `src/runner.ts` … 前のページの `runner.ts` の写し(頼みの型をこのページの `cases.ts` へ向けただけ)。
- `build.mjs` … esbuild で 1 つの HTML にまとめる(見た目は前のページの `page.css`)。
- `oracle-test.mjs` … 偽の API でページを通しで動かす確かめ(Playwright)。最後の番の道具の結果をすべて答えに渡す(N4 は `read_rows` を 3 回)。

## 作り方

```sh
vp run build:lib
mkdir -p /tmp/aedeps && (cd /tmp/aedeps && npm init -y >/dev/null && npm install @anthropic-ai/sdk@1.23.0)
SDK_NODE_MODULES=/tmp/aedeps/node_modules node audit/agent-eval/2026-12-20-notes-rows/build.mjs /tmp/agent-eval-notes.html
node audit/agent-eval/2026-12-20-notes-rows/oracle-test.mjs /tmp/agent-eval-notes.html oracle
```

`oracle` は 22 件すべて通り(3 つのモデル)、`noop`(何もしない)は断るべき頼みの 4 件(N6 / R5 / D4 / T1)だけが通る。判定が甘くないことの確かめ。

偽の API の確かめで 1 つ説明を直した: `read_rows` のメモは読んだ列の分だけなのに、説明に書いていなかった(列を絞って読むとメモが見えない)。「, for the columns read」を足した(API リファレンスには前から書いてある)。

## 使い方(ユーザー)

1. HTML を Mac に保存して Chrome で開く。
2. API キーを貼り、「すべて実行」(考える量は前回と同じ medium が既定)。実行中はタブを前に出したままにする(後ろにすると表の描き直しが止まる)。
3. 終わったら「結果を保存」で JSON を落とし、スレッドに付ける。
4. 確かめが済んだら Console でキーを消す。