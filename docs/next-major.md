# 次の major(2.0)の候補

1.0 から、壊す変更は major だけで出します(`website/content/docs/versioning.mdx`「バージョンと互換性」)。ここは、見つけたけれども壊す変更になるので 1.x では直さず、次の major で入れる候補の一覧です。消すものは前の minor で非推奨にしておく(CLAUDE.md「非推奨にする手順」)ので、非推奨を経るものはその版も書きます。

2.0 の作業を始めるときは、この一覧を上から確かめ、入れたものは CHANGELOG の「削除」「挙動の変化」「core の破壊的変更」に書いてから行を消します。

今は候補はありません(2026-12-15 に、それまでの 8 つ(S4-06 / T3-07 / XK-1 / DC-1 / UR-1 / MR-1 / 範囲の外の右クリック / `/ai` の `conditionsKept`)を 2.0.0 に入れて行を消した。中身は CHANGELOG の 2.0.0 と `docs/audits/2026-12-15-solid-idioms/README.md`)。

## 1.x のまま残すと決めたこと(壊す変更ではないので major を待たない)

- Solid 版の開発時の知らせ `EFFECT_WRITES_OWN_SOURCE`(`autoHeightMeasurer` / `activeRowFollow` / `edit` の 3 つ。1.10.0 の点検で `newRow` / `history` / `rowSelectionCommands` も見つかり、同じ扱いで docs/solid/README.md の表に足した): 消すには core がアクティブセル・選択・編集中のセルを位置ではなく行のキーで持つよう作り替える必要があり、React 版の編集と選択の動きに広く触れる。得られるのは開発時の console が静かになることだけなので、今のまま(2026-11-23 の判断。`docs/audits/2026-11-23-solid-speed/README.md` の「1.5.0 の後の残り」)。