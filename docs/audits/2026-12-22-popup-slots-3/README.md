# ポップアップの差し替え口(3 回目): 列の自前のフィルター画面

2026-12-22 開始。Headless 版の検討(Claude Doc「ポップアップの差し替え口」https://claude.ai/artifact/G9Ekojcrw7srqFfVDULkfE の形 A = 中身を描く口、8 か所を 3 回に分ける)の 3 回目で最後。1 回目は 2.3.0(`docs/audits/2026-12-21-popup-slots-1/`)、2 回目は 2.4.0(`docs/audits/2026-12-22-popup-slots-2/`)で公開。見本「ポップアップの差し替え口(3 回目)の見本」https://claude.ai/artifact/W9f9QxRHePLkzJLeLxBJMm の 4 つの選択は、ユーザーの答えが「すべておすすめ(A)で作る」(2026-12-22 のカード)。

## 決めたこと

| 場面 | 決まり |
| --- | --- |
| 口 | 列の項目 3 つ(`filterType: 'custom'` の列だけで効く。ほかの種別に書くと開発時に 1 回警告): `renderFilter(ctx)`(画面の中身。`undefined` / `null` を返すと今の文字の入力欄)・`filterValueFormatter(value)`(条件の文字)・`collectFilterOptions: true`(候補を集めて `ctx.options` へ) |
| Q1(効かせ方) | A: その場で効かせる `apply(next)` と、打ちかけ `draft` / `setDraft` + `apply()` の両方。どちらも画面は開いたまま、閉じるのは `close()` |
| Q2(見出しと「クリア」「適用」の行) | A: 中身はすべて利用側が描き、今の行は `ctx.footer` として置ける |
| Q3(条件の文字) | A: `filterValueFormatter`。チップ・フィルターの管理・見出しのフィルター欄・印刷の要約に出る。無ければ前からの要約のまま(文字列は `"…"`、ほかは「カスタム条件」) |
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
| 6 | 全ゲート・別視点の見直し・ハーネス(3 つのブラウザ)・実アプリ 3 本・2.4.0 との比較・大きさ | 途中(見直しの直しまで済み。大きさは上限超え = マージのときに聞く) |
| 7 | PR | まだ |

## 別視点の見直し

2 系統(R3 = core・React 版 / S3 = Solid 版)。高 1・中 7・低 11。書かない列 10 種類のフィルター画面は、React 版は作る前と DOM に差なし、Solid 版は中身の無いコメントが 1 つ減っただけ。

| ID | 重さ | 内容 | 対応 |
| --- | --- | --- | --- |
| S3-1 | 高 | Solid 版: 画面を閉じた後に(打ち終わりを待つタイマーなどで)初めて `ctx` を読むと例外、別の列を開いていると別の列の値 | 直した。操作は開いた列のものをふつうの値で持ち、値は lazy でない memo。2.4.0 の `renderMenu`(右クリックのメニューと列メニュー)にも同じ例外があり、`createLiveObject` の `eager` で直した。検索バー・メモ・カレンダーは出ないことを確かめた |
| S3-2 / S3-3 | 中 | Solid 版: 候補を集め直すたびに `ctx.options` が別のものになり、描いたボタンを作り直す | 直した(core `reuseFilterOptions`。中身が同じなら前のもの、一部だけ違えば同じ候補は前の要素) |
| S3-4 | 中 | Solid 版: `renderFilter` の本体で `ctx.draft` を読むと 1 文字ごとに作り直す | 文書(API リファレンス・ガイド・Skill)。部品にすれば作り直さない |
| S3-5 | 低 | Solid 版: `renderFilter` を `columns` の memo の中に書くと、列の作り直しで中身も作り直す | 文書 |
| S3-6 | 低 | 開いている列が `columns` から消えて戻ると画面が開き直る(前から。どの種別も同じ) | 記録だけ |
| S3-7 | 低 | 候補が届いて `undefined` から描いた中身に替わるときのフォーカス | ハーネスに 1 項目 |
| S3-8 | 低 | S3-1〜S3-3 のテストが無い | `popupSlotsBehavior.test.tsx` に足した |
| R3-1 | 中 | `filterValueFormatter` が無いときの文字が文書と違う(文書は JSON、実際は「カスタム条件」) | 文書を実際の動きに(見本のページ Q3 もこの動き) |
| R3-2 | 中 | `autoFocus` の要素が描き直しで消えると、フォーカスが画面の外へ落ちる | 直した |
| R3-3 / R3-7 / R3-8 | 中 / 低 | `Tab` の巡回がラジオの組・`<summary>`・`contenteditable`・`visibility: hidden` を数え違える | 直した(core `logic/focusCycle`) |
| R3-4 | 中 | 遅れて呼んだ `apply` が、消えた列や列フィルターを使わない表に条件を入れる | 直した(隠した列には今までどおり効く) |
| R3-5 | 低 | 中身の `<form>` の `Enter` を画面が先に処理する | 直した(form の送信に任せる) |
| R3-6 | 低 | `onBlur` で `setDraft` する欄の値が「適用」に間に合わない | 直した(「適用」の前にフォーカスを外す) |
| R3-9 | 低 | serverSide の候補の決め方が文書に無い | 文書 |
| R3-10 | 低 | 自分自身を指す値の比較が終わらない | 直した(深さの上限) |
| R3-11 | 低 | `body` の下に出した部品の `Escape` で画面も閉じる | 直した |