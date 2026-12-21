# ポップアップの差し替え口(1 回目): カレンダー・候補の行・時刻の一覧

2026-12-21 開始。Headless 版の検討(Claude Doc「ポップアップの差し替え口」https://claude.ai/artifact/G9Ekojcrw7srqFfVDULkfE の形 A = 中身を描く口、8 か所を 3 回に分ける)の 1 回目。見本「ポップアップの差し替え口(1 回目)の見本」https://claude.ai/artifact/HQfHzKXK2Y2qUNMRRAqQBk の 3 つの選択は、ユーザーの答えが「すべておすすめ(A)で作る」(2026-12-21 のカード)。案 1(見た目なしの CSS、PR #128。`docs/audits/2026-12-21-style-base/`)と一緒に 2.3.0 で出す。

## 決めたこと

| 場面 | 決まり |
| --- | --- |
| 口 | 表の props `renderCalendar(ctx)`(カレンダーの中身まるごと)・`renderCalendarDay(day, ctx)`(日のマスの中身だけ)・`renderOption(ctx)`(候補の 1 行の中身。選択・検索つき・複数・時刻の一覧で共通、`ctx.list` で見分ける)・`optionHeight`(候補の行の高さ px。既定 28、タッチの端末は 44 以上) |
| どこに効くか | `renderCalendar` / `renderCalendarDay` は date の `picker: 'calendar'` と datetime のセルのエディタ、列フィルターの日付の欄(`ctx.where` が `'editor'` / `'filter'`)。`renderOption` / `optionHeight` は select のエディタ(検索つき・複数を含む)と time の `picker: 'list'` |
| グリッドが持つもの | ポップアップの枠・出す場所・位置・開け閉め・`Esc`・外を押したとき・入力欄のフォーカスと IME・↑ ↓ ・`Enter`・`Tab`・値の読み方と検査・確定・元に戻す・知らせ・日時の時刻の入力欄、候補の行の箱(`role="option"`・`aria-selected`・ハイライト・高さ)と長い一覧の仮想化 |
| 描く側の決まり | 押せる所はボタン。セルのエディタのカレンダーではフォーカスを取らない(`ctx.focusable` が false。グリッドがポップアップの上の pointerdown でフォーカスを入力欄に残す)、列フィルターの日付の欄では Tab で届くボタンでよい(`ctx.focusable` が true)。読み上げの名前は `day.label` と `ctx.texts` |
| 型 | core `model/gridTypes.core.ts` の `GridCalendarContext` / `GridCalendarDay` / `GridCalendarCell` / `GridCalendarTexts` / `GridCalendarDayContext` / `GridOptionContext` / `GridOptionList`。React 版と Solid 版で同じ名前と形。Solid 版の `ctx` の項目は読んだときに今の値(`renderCell` と同じ) |
| 列フィルターの日付の欄 | カレンダーの状態(開閉・段・年月)と打った文字の扱いを画面の中から core `controllers/filterDateFieldController` へ移す(React 版と Solid 版で同じ動き。見た目と動きは変えない) |

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | 型・この記録 | 済み(文言 `calendarDay` を足した。日本語・英語・API リファレンスの表) |
| 2 | 列フィルターの日付の欄の状態を core へ(`filterDateFieldController`)・React 版と Solid 版の欄を載せ替え | 済み(core のテスト 7 件。Solid 版の欄も同じコントローラに載せ、打つたびに日のボタンを作り直さないよう値ごとの memo に) |
| 3 | カレンダーの文脈を作る core `logic/calendarContext`・`renderCalendar` / `renderCalendarDay`(セルのエディタと列フィルターの日付の欄、React 版と Solid 版) | 済み(core のテスト 5 件・React の結合テスト `SpreadsheetGrid.popupSlots.integration.test.tsx`・Solid 版の比較テスト `parity/popupSlots.parity.test.tsx`。Solid 版の文脈は `createLiveObject` で項目ごとに読んだときの値、描く関数は `createMemo` の中で呼ぶ = renderTopBar と同じ形) |
| 4 | `renderOption` / `optionHeight`(select・検索つき・複数・時刻の一覧、React 版と Solid 版) | 済み(同じ結合テストと比較テスト。行の箱は React 版・Solid 版とも `editors/optionRows`、高さは core `resolveSelectOptionRowHeight(optionHeight)`)。Solid 版の比較テストで前からの不具合 PS-1 を見つけて直した(下) |
| 5 | テスト・型のテスト・API リファレンス(日本語・英語)・ガイドとデモ・CHANGELOG・Skill | 済み(型のテスト `type-tests/src/popupSlots.tsx` / `type-tests/solid/src/popupSlots.tsx`、API リファレンスの節「ポップアップの中身を描く」と props の 4 行、ガイド `guides/popup-slots`(日本語・英語)とデモ `popup-slots-demo.tsx`、プレイグラウンドのスイッチ「ポップアップの中身を描く」、Skill の表の 1 行(React 版・Solid 版)、CHANGELOG の「追加」。ゲート: tsc 2 つ・eslint 0・vp test 402 ファイル 4,904・types:check 21 通り・examples:check 4 つ・website のビルドは通過。size:check は full 298.94(上限 298.9)・solid-full 324.27(324.0)・solid-standard 180.64(180.6)・solid-lazy 207.20(207.2)で上限を少し超える = 上限はマージのときにユーザーに聞く) |
| 6 | 全ゲート・別視点の見直し・ハーネス(3 つのブラウザ)・実アプリ | 未 |
| 7 | PR | 未 |

## 途中で見つけて直したもの

| ID | 中身 | 直し方 |
| --- | --- | --- |
| PS-1 | Solid 版で、検索できる select(`search: true`)を F2・`Enter`・ダブルクリックで開くと、`valueFormatter` の無い列では入力欄に候補の名前ではなく値(「u1」)が出ていた(1.7.0 から。React 版は名前)。候補の memo が `CellEditorLayer` に 1 つだけあり、開いた直後のエディタを作る時点では前のセッションの空の候補のままだった(Solid の memo は同じ更新の中で後から計算し直される)。検索できる select のコントローラは作るときの候補で最初の文字を決める | 候補の memo を select / 複数選択のエディタを開くたびに作る(作った memo はその時点の値ですぐ計算する)。比較テスト `popupSlots.parity.test.tsx` の検索つきの場面で開いた文字を確かめる。Solid 版の CHANGELOG の「修正」 |