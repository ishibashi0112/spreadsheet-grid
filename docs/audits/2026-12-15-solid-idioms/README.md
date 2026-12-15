# Solid 2.0 の流儀の点検(2026-12-15)

対象は 1.21.1 の Solid 版(`packages/solid`)。Solid 2.0 の公式・公式関係者が示す書き方に沿っているかを見た。ユーザー判断(2026-12-15): Solid 版は Solid 2.0 以上だけに対応し(peer は前から `^2.0.0`)、**公式の流儀を最優先**にする(React 版と同じ動きにそろえることより上。CLAUDE.md の「Solid 版」)。

## 根拠にしたもの

- solid-js に同梱の手引き(`node_modules/solid-js/`): `skills/solid-2.0/SKILL.md`・`skills/solid-2.0-cheatsheet/SKILL.md`(= `CHEATSHEET.md`)・`skills/reactivity-diagnostics/SKILL.md`。2.0.0 と 2.0.5 で同じ。
- `eslint-plugin-solid` 0.20.1 の `v2` / `v2-strict`(Solid 2 の公式の lint)。
- 公式のブログ「Solid 2.0 - The Long Hold」、`@solidjs/vite-plugin` 3 の README(start mode = SolidStart の役目を引き継ぐ)、SolidStart v2 の告知(Solid 1 向け)。

## 確かめ方

- `v2-strict` を `packages/solid/src` にかけた(リポジトリの外の一時の設定): エラー 1・`components-return-once` 3・`solid/reactivity` 226(多くは誤検知 = accessor を受けて中で読む作り・関数を返す memo・開発時の警告の表。`customReactiveFunctions` を足しても 174)。ほかの約 30 の規則は 0。
- `flush()` が利用者の effect の例外を投げ直すこと(開発時・本番とも。`REACTIVITY_HALTED` もコンソールに出る)と、反映できない場所の `flush()` が投げる例外(`[FLUSH_IN_ACTION]` / `Cannot call flush() from inside`。開発時だけ)を、2.0.0 と 2.0.5 の実物で確かめた。
- SSR: `@solidjs/vite-plugin` 3.0.1 の start mode(`solidPlugin({ start: { nodeServer: true }, ssr: true })`)の新しいアプリへ pack した Solid 版を入れ、開発サーバーと本番の Node のサーバーの両方で、ハイドレーションの後の `.ssg-root` が 1 つ・コンソールのエラーと警告が 0・セルを編集すると外の合計が変わることを Chromium で確かめた。

## 所見と対応

| ID | 重さ | 所見 | 対応 |
| --- | --- | --- | --- |
| SI-1 | 中 | `primitives/userCallback.ts` の `flushQuietly` が、反映の中で利用者の effect が投げた例外をすべて捨てていた(エラー監視に届かない) | 済(この PR)。反映できない場所の Solid の例外だけ飛ばし、ほかは `reportError` で届ける。`userCallback.test.ts` |
| SI-2 | 中(設計) | 7 つの effect(`autoHeightMeasurer` / `activeRowFollow` / `edit` / `newRow` / `history` / `rowSelectionCommands` / `multiRange`)が自分の読んだ値を書く(`EFFECT_WRITES_OWN_SOURCE`)。README は「害は無い」と書いていた | 1.22.0 で直す: core が後を追う状態(アクティブセル・選択・編集中のセルなど)を行のキーで持ち、番号は描くときに出す(React 版も合わせ直しの描き直しが減る)。設計は見本で見せてから作る。README は今の状態を正直に書いた(この PR) |
| SI-3 | 中(設計) | 行を受け渡す effect(`relayRows`。`latest()` を読む)が利用者の遷移の外へ出る(S4-21 の対策として意図したもの) | 1.22.0 で Solid 版の既定の動きを Solid の流儀(利用者の action・遷移に表も乗る)へ変える。Solid 版はまだ利用者がほぼいない前提で、壊す変更を minor で出す例外(ユーザー判断 2026-12-15)。React 版には影響しない |
| SI-4 | 低 | `primitives/effectApply.ts` の `outsideGraphApply` が、apply の引数の数で「測るだけの effect」とみなされる形をまねて `EFFECT_RELAY_TEAR` を出さないようにしている | SI-2 と同じ根で、同じ変更でなくす。README は正直な書き方にした(この PR) |
| SI-5 | 低(文書) | README とサイトが、custom エディタの始めの値に `untrack(() => ctx.value)` を勧め、`STRICT_READ_UNTRACKED` を避ける方法として書いていた(公式は「知らせを消すために untrack しない」) | 済(この PR)。`ctx.initialText` を勧め、展開行の `untrack` は「意図して 1 度だけ写す」ときだけと書いた(README・サイト・Skill) |
| SI-6 | 低 | 手で組んだ class の文字列(`AdvancedFilterBuilder` の行) | 済(この PR)。配列とオブジェクトの class に。`GridBodyLayer` のセル・行の文字列は速さのための作りで、lint も出ない |
| SI-7 | 低(文書) | README とサイトの SSR が「SolidStart は Solid 1 だけ」で止まっていて、公式の start mode を案内していなかった | 済(この PR)。start mode を先に案内し、確かめたことを書いた |
| SI-8 | 低 | `components-return-once`(`DateTimeCellEditor` の早い return、`GridBodyLayer` の関数の子) | 済(この PR)。部品は 1 度だけ選んで返す形・式の本体に |

## この PR で入れたもの

- `eslint-plugin-solid` の `v2-strict`(`solid/reactivity` だけ外す)を eslint のゲートに。テストは利用者の書き方を再現するので `no-destructure` / `no-unused-signal` も外す。`no-unassigned-vars` の古い disable を消した(プラグインが Solid の `ref` を分かる規則に置き換えるため)。
- 上の SI-1・5〜8 と、SI-2・4 の README の書き方。CLAUDE.md の「Solid 版」。

## 次(1.22.0)

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | SI-2 / SI-4 の設計(行のキーでの持ち方)と SI-3 の新しい既定の動きを見本で見せる | 未着手 |
| 2 | 実装・ゲート・ハーネス・実アプリ | 未着手 |