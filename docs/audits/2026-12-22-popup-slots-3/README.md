# ポップアップの差し替え口(3 回目): 列の自前のフィルター画面

2026-12-22 開始。Headless 版の検討(Claude Doc「ポップアップの差し替え口」https://claude.ai/artifact/G9Ekojcrw7srqFfVDULkfE の形 A = 中身を描く口、8 か所を 3 回に分ける)の 3 回目で最後。1 回目は 2.3.0(`docs/audits/2026-12-21-popup-slots-1/`)、2 回目は 2.4.0(`docs/audits/2026-12-22-popup-slots-2/`)で公開。見本「ポップアップの差し替え口(3 回目)の見本」https://claude.ai/artifact/W9f9QxRHePLkzJLeLxBJMm の 4 つの選択は、ユーザーの答えが「すべておすすめ(A)で作る」(2026-12-22 のカード)。

## 決めたこと

| 場面 | 決まり |
| --- | --- |
| 口 | 列の項目 3 つ(`filterType: 'custom'` の列だけで効く。ほかの種別に書くと開発時に 1 回警告): `renderFilter(ctx)`(画面の中身。`undefined` / `null` を返すと今の文字の入力欄)・`filterValueFormatter(value)`(条件の文字)・`collectFilterOptions: true`(候補を集めて `ctx.options` へ) |
| Q1(効かせ方) | A: その場で効かせる `apply(next)` と、打ちかけ `draft` / `setDraft` + `apply()` の両方。どちらも画面は開いたまま、閉じるのは `close()` |
| Q2(見出しと「クリア」「適用」の行) | A: 中身はすべて利用側が描き、今の行は `ctx.footer` として置ける |
| Q3(条件の文字) | A: `filterValueFormatter`。チップ・フィルターの管理・見出しのフィルター欄・印刷の要約に出る。無ければ文字列と数はそのまま、ほかは JSON |
| Q4(列の値の候補) | A: 頼んだ列だけ集める(`collectFilterOptions: true`)。決め方はほかの列と同じ(`filterOptions` > `getFilterOptions` > 行の値) |
| ctx | `columnKey` / `title` / `value` / `draft` / `setDraft` / `apply` / `clear` / `close` / `footer` / `options` / `texts`(型 `GridFilterContext`) |
| 行を残すか | 列の `filterFn`(前からの項目。`{ kind: 'custom', value }` を受け取る) |
| `apply` の引数 | 省く・イベントが来た(`onClick={ctx.apply}`)= 打ちかけ、打ちかけも無ければ何もしない。`undefined` / `null` / `''` = 条件を外す。空の配列は値 |
| 同じ条件 | 中身で比べ、同じなら絞り直しも通知もしない(core `logic/customFilter` の `isSameCustomFilterValue`)。前は `Object.is` で、custom の値がオブジェクトだと毎回変わったと見なしていた |
| 打ちかけ | core `controllers/filterPopoverController` の `customDraft`。`apply` / `clear` の後は空に戻り、閉じると捨てる。列が替わっても持ち越さない |
| グリッドが持つもの | 枠・位置・開け閉め・`Esc`・外を押したとき・開いたときのフォーカス(最初の入力欄かボタン、タッチは枠)・`Tab` の巡回・閉じた後のフォーカス・1 行の `<input>` の `Enter` で適用(IME の変換中・一覧を開いている入力欄・中身が `preventDefault()` したときを除く) |
| 枠の幅 | 中身に合わせる(`.ssg-filter-popover--custom`。画面の幅 - 16px まで)。書かない列は 240px のまま |
| 見出しのフィルター欄 | この列は欄ではなく条件の文字のボタン(押すと画面を開く) |
| 触れないもの | 詳細フィルター・`/ai` の道具・「値で絞り込む」は custom の条件を作らず、掛かっている条件は残す(前と同じ) |

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | core(型・`logic/customFilter`・打ちかけ・条件の文字・見出しの欄・候補) | 済み(テスト `customFilter.test.ts`) |
| 2 | React 版 | 済み(結合テスト `SpreadsheetGrid.customFilterView.integration.test.tsx`) |
| 3 | Solid 版 | 済み(比較テスト `parity/customFilterView.parity.test.tsx`・`popupSlotsBehavior.test.tsx`) |
| 4 | API リファレンス(日本語・英語)・`docs:api` / `docs:jsdoc` | 済み |
| 5 | 型のテスト・ガイドとデモ・プレイグラウンド・CHANGELOG・Skill | 済み(ガイド `guides/popup-slots` の「列のフィルター画面」・デモ `popup-slots-filter-demo.tsx`・プレイグラウンドの「ポップアップの中身を描く」のカテゴリの列) |
| 6 | 全ゲート・別視点の見直し・ハーネス(3 つのブラウザ)・実アプリ 3 本・2.4.0 との比較・大きさ | まだ |
| 7 | PR | まだ |