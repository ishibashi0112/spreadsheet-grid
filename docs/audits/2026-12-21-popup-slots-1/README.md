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
| 6 | 全ゲート・別視点の見直し・ハーネス(3 つのブラウザ)・実アプリ | 見直しの直しは済み(下の「別視点の見直し」)。ハーネスと実アプリはこれから |
| 7 | PR | 未 |

## 途中で見つけて直したもの

| ID | 中身 | 直し方 |
| --- | --- | --- |
| PS-1 | Solid 版で、検索できる select(`search: true`)を F2・`Enter`・ダブルクリックで開くと、`valueFormatter` の無い列では入力欄に候補の名前ではなく値(「u1」)が出ていた(1.7.0 から。React 版は名前)。候補の memo が `CellEditorLayer` に 1 つだけあり、開いた直後のエディタを作る時点では前のセッションの空の候補のままだった(Solid の memo は同じ更新の中で後から計算し直される)。検索できる select のコントローラは作るときの候補で最初の文字を決める | 候補の memo を select / 複数選択のエディタを開くたびに作る(作った memo はその時点の値ですぐ計算する)。比較テスト `popupSlots.parity.test.tsx` の検索つきの場面で開いた文字を確かめる。Solid 版の CHANGELOG の「修正」 |

## 別視点の見直し(段 6)

2 系統で見た(R = core と React 版、S = Solid 版とドキュメント)。高は 0。

| ID | 中身 | 直し方 |
| --- | --- | --- |
| R-中1 | 列フィルターの日付の欄で `renderCalendar` の日のボタン(Tab で届く)を押す・月を送ると、押したボタンが描き直しで消えてフォーカスが body へ落ち、`Esc` も ↑ ↓ も効かなくなる(React 版・Solid 版) | core `utils/filterDateFocus` の `createFilterDateFocusKeeper`: 描いたパネルの中にフォーカスがあって失われた(null・body・Shadow のホスト)ときだけ欄の入力欄へ戻す。外を押して閉じたときは戻さない。React 版はレイアウト effect、Solid 版は effect の後で `afterRender` |
| R-低1 | `ctx.chooseDay` に読めない文字・`YYYY/M/D` を渡せた、`chooseMonth` / `chooseYear` に NaN、`navigate` に 1 / -1 以外 | core `logic/calendarContext` で日のキーを `YYYY-MM-DD` にそろえ、読めないものは何もしない、月は 1〜12 に収める、`navigate` は ±1 に寄せる |
| R-低2〜低5 | 開く前にも `renderCalendar` を呼んでいた・`Esc` を IME の変換中も見ていた・候補の行のインラインの高さを口を使わない表にも書いていた ほか | 開いている間だけ描く・`isImeComposingKeyEvent` で見る・高さは `renderOption` か `optionHeight` のあるときだけ(行の高さの線 `line-height` は `optionHeight` のときだけ) |
| R-低6 | `optionHeight` に上限が無く、行が 1 画面より高くなりうる | core `resolveSelectOptionRowHeight` で 64 に収める(`SELECT_OPTION_ROW_HEIGHT_MAX`)。ドキュメントにも書いた |
| R-低7 | ドキュメントの `renderOption` の例が時刻の一覧(`option` が時刻の文字)を考えていない、描いたカレンダーに入力欄を置いてよいかが書いていない | 例に `ctx.list === 'time'` の分岐、「描いたカレンダーに入力欄や `<select>` を置かない」を API リファレンス(日本語・英語)とガイドに |
| R-低8 | はみ出した候補の名前を `title` に出す処理が、描いた行にも文字の `title` を付けていた | core `utils/overflowTitle` は描いた行(内部の印のクラス)では `title` を外す。表の `popupSlots` の useMemo がインラインの関数で毎回作り直される点は速さだけの話なので記録だけ |
| S-中1 | Solid 版で、開く前から `renderCalendar` を呼んでいた(列フィルターの日付の欄・セルのエディタ) | 開いた分岐の中で呼ぶ。文脈の memo は `lazy: true` |
| S-中2 | Solid 版で、選んだ日が変わるたびに 42 日のマスのオブジェクトと操作の関数がすべて作り直され、描いたカレンダーが丸ごと描き直されていた | core `buildCalendarContext` の `previous`(中身の同じ日・月・年・文言は前のオブジェクトを使う)と、同じ操作のオブジェクトなら同じ関数(WeakMap)。Solid 版は `createMemo` の前の値を渡す |
| S-中3 | Solid 版で、↑ ↓ でハイライトを動かすたびに `renderOption` の文脈の `option` / `match` が新しいオブジェクトになり、行の中身が描き直されていた | `editors/optionRows` の `OptionRowContent` で中身の同じ `option` / `match` は前のものを使う |
| S-低1〜低5 | 型の注釈・コメントの出典・ガイドの Solid 版の例(時刻の一覧の分岐)・`optionHeight` の上限の書き忘れ ほか | 直した |

足したテスト: core `calendarContext.test.ts`(読めない値・操作の関数が同じ・前のマスを使う)・`selectEditorState.test.ts`(`optionHeight` の丸めと上限)・`overflowTitle.test.ts`(描いた行)、React 版 `SpreadsheetGrid.popupSlots.integration.test.tsx`(日を押した後・月を送った後にフォーカスが入力欄へ戻る・外を押したときは戻さない・開く前に呼ばない・行のインラインの高さ 3 通り)、Solid 版 `popupSlotsBehavior.test.tsx`(開く前に呼ばない・選んだ日が変わってもカレンダーを描き直さず変わらない日のボタンは同じ要素・フォーカスが戻る 2 通り・外を押したとき・↓ で `renderOption` を呼び直さない)。直しを戻すと React 版の 2 件・Solid 版の 4 件が落ちることを確かめた(テストが直しを見ている)。

記録だけ: 候補が無いときの知らせの行(内部の `.ssg-select-editor-empty`)は `optionHeight` に関係なく CSS の 28px(タッチは 44px)。