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
| 6 | 全ゲート・別視点の見直し・ハーネス(3 つのブラウザ)・実アプリ 3 本・2.4.0 との比較・大きさ | 済み(下の「別視点の見直し」から「大きさ」まで。大きさは上限超え = マージのときに聞く) |
| 7 | PR | 済み。PR #132(2026-12-22 に main へ。2.5.0 で公開)。大きさの上限は 2026-12-22 のカードでユーザーの OK を得て、超えた 7 つを実測 + 0.5KB(切り上げ)にした(full 303.8 / lite 135.0 / standard 167.3 / lazy 193.6 / solid-full 330.4 / solid-standard 184.5 / solid-lazy 211.4KB)。ドキュメントの大きさの数字も新しい値へ(React 版 約 303KB・Solid 版 約 330KB ほか) |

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

## ハーネス

新しい `audit/harness/t-popup-slots-3.mjs`(`?ps=3`。48 項目): すぐ効く画面・打ちかけの画面・`<form>`・候補が届くまで `undefined`・背の高い中身・`undefined` の列・閉じた後に遅れて読む `ctx`・消えた列への `apply`・列の作り直し。

| 対象 | React 版 | Solid 版 |
| --- | --- | --- |
| `t-popup-slots-3.mjs` Chromium 159 / Firefox 162 / WebKitGTK | 48 / 48 × 3 | 48 / 48 × 3 |
| `audit:test` の全体(45 本、Chromium) | 2,265 / 2,265 | 2,266 / 2,266 |

`audit:test` の全体は PF-1(下)を直す前に回し始め、途中で直した。直したファイルの差し替えでページが読み直されて止まった React 版の `t-header-filter.mjs` は回し直した(75 / 75)。PF-1 の後に、口を使う `t-popup-slots-3.mjs` を 3 つのブラウザ × 両版で回し直した。

## 実アプリでの点検

pack した版で 3 本を作り、ライトとダークで回した。ソースと点検のスクリプトは `audit/dogfood/2026-12-22-popup-slots-3/`。すべて通過(104 / 104)、コンソールのエラーは無し。

| アプリ | 中身 |
| --- | --- |
| S1 | React + Tailwind v4 + `style.base.layer.css`。受注の表。状態のチップ(すぐ効く)・単価のつまみ 2 本(打ちかけ)・取引先の検索つきの一覧・見え方の保存と読み直し |
| S2 | Solid 2.0 + ふつうの CSS。設備の点検の表。機械の一覧・稼働時間のつまみ・星・日付の `<form>` |
| S3 | React の `/lazy` + 英語 + serverSide + Mantine 9。`MultiSelect`・`RangeSlider`・`DatePickerInput`(一覧とカレンダーは `body` の下)、候補の取得の失敗と取り直し |

| ID | 重さ | 内容 | 対応 |
| --- | --- | --- | --- |
| PF-1 | 中 | Mantine の `MultiSelect` のように、`preventDefault()` せずに一覧を閉じる部品では、一覧を開いたままの `Escape` で画面ごと閉じて打ちかけが消える | 直した(core `logic/customFilter` の `isExpandedCombobox`。`aria-expanded="true"` の入力欄の `Escape` は、`Enter` と同じく一覧のものとして扱う)。React 版のテストと Solid 版との比較テスト |
| PF-2 | 低 | Mantine の一覧(`z-index` 300)は画面(1000)の後ろに隠れ、画面の中に開くと枠で切れる | 文書(API リファレンスとガイド。`body` の下に出し、`z-index` を 1000 より上に) |

## 2.4.0 との回帰比較

- 口を書かない表のフィルター画面: 9 種類の列(文字・数・日付・候補・自動・custom の文字の入力欄ほか)で、開く・打つ・チェック・適用・`Escape`・解除を、見出しのフィルター欄とチップのバーも含めて、DOM(属性は名前順)・位置と大きさ・色を比べた。React 版・Solid 版 × 日本語・英語 × ライト・ダークの 440 か所で差なし。
- でたらめな操作の列(`t-diff.mjs`、`SSG_DIFF_HTML=1`・`SSG_DIFF_SORT_ATTRS=1`): 5 シナリオ × 種 8 個 × 120 手 = 4,800 手ずつ。両版とも 40 の列で差なし。ほかの重い処理と同時に回した 1 回目は 8 つの列が止まったが、どれも途中で作った行の数・なめらかなスクロールの途中のツールチップの位置など時間で揺れるもので、回し直すと最後まで差なし(grouping の種 8 は 2.4.0 どうしでも同じ所で揺れる)。

## 大きさ

2.4.0 の上限を 7 つの構成で超える(実測 / 上限、KB: full 303.28 / 302.0、lite 134.41 / 134.3、standard 166.73 / 165.4、lazy 193.06 / 191.6、solid-full 329.87 / 328.6、solid-standard 183.99 / 182.5、solid-lazy 210.90 / 209.3。solid-lite 145.62 と `/ai` の 3 つは上限の中)。マージのときにユーザーに聞く。