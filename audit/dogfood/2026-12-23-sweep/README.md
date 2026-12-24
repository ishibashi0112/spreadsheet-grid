# 2.1〜2.7 の総点検で使ったアプリと台本(2026-12-23)

記録は `docs/audits/2026-12-23-sweep/`。npm の公開版 2.7.0 で作った。node_modules・ビルドの出力・画面の写しは入れていない。

- `L1` / `L2`: `/lazy` を標準(`.`)にできるか(L1 = React、L2 = Solid と Next.js・SSR)。前の点検のアプリ(P1・P3・P4・P5)を両方の入口で比べた
- `C1` / `C2`: 新しい機能の組み合わせ(C1 = React、C2 = Solid)。`C2/min`・`C2/min2` は止まる不具合と元に戻すの不具合のいちばん小さい再現
- `U1`: 2.0.2 からの上げ直し(前の点検のアプリを両方の版で動かした。写しは置いていない)
- `V`: 見つかった不具合を npm の 2.0.2 / 2.6.0 / 2.7.0 で並べて確かめた台本(`?v=202`)。`ssrm.jsx` はサーバーの表の `find_rows`
- `sweepCheck.test.tsx.txt`: AI の道具・`setCellValues`・`deleteRows` の再現(`packages/react/src/ai/` に置いて vitest で動かす)
- `BRIEF.md`: 担当へ渡した説明