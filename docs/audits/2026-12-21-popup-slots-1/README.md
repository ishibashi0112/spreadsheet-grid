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
| 6 | 全ゲート・別視点の見直し・ハーネス(3 つのブラウザ)・実アプリ | 済み。見直しの直し(下の「別視点の見直し」)・新しいハーネス `t-popup-slots.mjs` を 3 つのブラウザで・前からのハーネス全体を Chromium で(下の「ハーネス」)・pack した版で実アプリ 3 本(下の「実アプリでの確かめ」)。ゲートは見直しの直しの後に回し直して size:check のほかは通過(vp test 402 ファイル 4,915・Solid 629 と SSR と本番の変換・types:check 21 通り・examples:check 4 つ・website のビルド)。size:check は full 299.01(上限 298.9)・solid-full 324.60(324.0)・solid-lite 145.31(145.3)・solid-standard 180.82(180.6)・solid-lazy 207.44(207.2)で上限を少し超える |
| 7 | PR | 済み。PR #129。大きさの上限は 2026-12-21 のカードでユーザーの OK を得て、超えた 5 つを実測 + 0.5KB(切り上げ)にした(full 299.6 / solid-full 325.2 / solid-lite 145.9 / solid-standard 181.4 / solid-lazy 208.0KB。2.2.0 から full +0.67 / lite +0.42 / standard +0.35 / lazy +0.40 / solid-full +1.13 / solid-lite +0.58 / solid-standard +0.77 / solid-lazy +0.81KB。口は本体の props なので機能なしの構成にも入る)。ドキュメントの大きさの数を直した(React 版の全部入り 約 299KB・Solid 版 約 325KB・Solid 版の `standardFeatures` 約 181KB・Solid 版の後から読む分 約 28KB。`/lite` + `standardFeatures` + `serverSideFeature` は測り直して 169.46KB で約 169KB のまま) |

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

## ハーネス(段 6)

新しいスクリプト `audit/harness/t-popup-slots.mjs`(`?s=basic&ed=1&ps=1`。描く中身はハーネスの `main.tsx` / `solid/main.tsx` の `HarnessCalendar` / `HarnessOption`)。`audit:test` の最後に足した。

| ブラウザ | React 版 | Solid 版 |
| --- | --- | --- |
| Chromium(Playwright) | 37 / 37 | 38 / 38 |
| Firefox 162(geckodriver) | 37 / 37 | 38 / 38 |
| WebKitGTK | 37 / 37 | 38 / 38 |

Solid 版の 1 項目多いのは PS-1(検索つきの select を開いた文字が名前)。前からのハーネス全体(`audit:test` の 43 本、`t-popup-slots.mjs` を含む)は Chromium で React 版 2,153 / 2,153・Solid 版 2,154 / 2,154(案 1 の PR #128 の 42 本 2,116 + この 37 / 38。前からの 42 本に失敗なし)。

ハーネスで見つけたもの:

| ID | 中身 | 直し方 |
| --- | --- | --- |
| PS-2 | Solid 2.0 は `aria-pressed={true}` を `aria-pressed=""` と書き出す(真偽の値の属性は空の文字になる)。描いたカレンダーの「押されている」の印が読み上げで伝わらない | ライブラリのコードは変えない(描く側の書き方)。ハーネスの Solid 版を `'true'` / `'false'` の文字に直し、API リファレンス(日本語・英語)とガイドの「守ること」に「Solid 版では `aria-pressed` などの真偽の値は文字の `'true'` / `'false'` で書く」を足した |

## 実アプリでの確かめ(段 6)

pack した版(core / React 版 / Solid 版、段 6 のコード)を入れた 3 本のアプリを資料だけを見て作り、`npm install` → `npm run build`(tsc + vite build)を通してから Playwright で操作した(ソースと確かめのスクリプトは `audit/dogfood/2026-12-21-popup-slots-1/`)。

| アプリ | 構成 | 描いたもの |
| --- | --- | --- |
| S1 会議室の予約 | React 19 + Tailwind v4 + `style.base.layer.css`(案 1)・Vite 7 | Tailwind で描いた `renderCalendar`(休日と日曜を赤)、時刻・部屋・状態の `renderOption`(状態はハイライトの行だけ「Enter で選ぶ」)、`optionHeight={36}`、date / datetime(30 分)/ time の一覧 / select、ライト・ダーク(`theme="class"`) |
| S2 取引先の連絡予定 | Solid 2.0・Vite 8・既定の `style.css` | `renderCalendarDay`(予定のある日に点)、検索つき select + `loadOptions`(読みの `searchText`・説明でも当たる)の `renderOption` で当たった所を太字、複数選択のチェックと色の点、時刻の一覧(15 分)、`optionHeight={40}`、ダーク |
| S3 Shipments | React 19 の `/lazy` + `localeTextEn`・Vite 7・既定の `style.css` | 素の CSS の `renderCalendar`(年の段に戻るボタン)、運送会社の `renderOption`、datetime の `timeInput`、`optionHeight` なし(既定の 28px)、英語 |

確かめたこと(アプリ × ライト・ダークの 6 通り、S1 は 20 項目・S2 と S3 は 18 項目、計 112 項目すべて通過): セルのエディタのカレンダーが 42 日・`where` が editor・ボタンはフォーカスを取らずフォーカスは入力欄・描いた中身に枠が合う・題名と「今日」が言語どおり(英語の曜日 `Su`〜`Sa`)・↑ で入力欄の日付と押された印が一緒に動く・日を押すと確定して閉じる・題名で月の段(12 のマス)・`Escape` で書かずに閉じる、日時は日を押しても開いたままで `Enter` で確定、時刻の一覧の行が `optionHeight` の高さで切れない・↓ と `Enter` で次の時刻、select の描いた行の高さ・押して確定、複数選択の `Space` で印・`Escape` で書かない・`Space` + `Enter` で書く、検索つきの select で「ひか」が 1 件で当たった所が「ひか」・「名古屋」で説明の当たった所、列フィルターの日付の欄(`Alt+↓` → 「フィルター」)で `where` が filter・ボタンは Tab で届く(入力欄から 2 回目の Tab)・日を押すと欄に入れて閉じフォーカスは入力欄・`Escape` はカレンダーだけ閉じ、もう一度でフィルターの画面も閉じる、コンソールにエラーと警告が無い。スクリーンショットはライト・ダークとも見て、描いた中身がグリッドの色(アクティブな行の色を含む)を受け継いでいるのを確かめた。

実アプリで見つけたもの:

| ID | 中身 | 直し方 |
| --- | --- | --- |
| PS-3 | 「列フィルターの日付の欄」がどの欄かが分かりにくい。`filterType: 'date'` は文字の部分一致の絞り込みでカレンダーが無く、カレンダーがあるのは `filterType: 'dateSet'` の条件の日付の欄(資料だけを見て作ったアプリ 3 本とも最初は `'date'` にしてカレンダーが出なかった) | API リファレンス(日本語・英語)の `renderCalendar` の行と節の表、ガイドの表に「列フィルターの日付の欄(`filterType: 'dateSet'` の条件)」と書き足した(`docs:jsdoc` で型の説明も) |
| 記録だけ | 列フィルターの日付の欄は「入力欄 → カレンダーを開くボタン → パネル」の並びなので、入力欄から描いたボタンへは 2 回目の Tab で届く | 前からの並び。ドキュメントの「Tab で届く」のままでよい |

## 2.2.0 との回帰比較(2.3.0 を出す前。2026-12-22)

main(7f92f2e = 見た目なしの CSS の PR #128 と、この口の PR #129)で、新しい props を書かない表が 2.2.0 と同じに動くかを `t-diff.mjs` の前の版と比べる形(`SSG_DIFF_HTML=1` = 描いた DOM の全体・通知の順番・作った行とセルの数)で確かめた。2.2.0(dc3d041)の作業ツリーのハーネスを 6177 / 6179 で立て、今のハーネス 5177 / 5179 と比べた。ハーネスの表は `?ps=1` のときだけ口を渡すので、既定の表は口を書いていない(候補の行の箱・日付のエディタ・列フィルターの日付の欄の作り替えを通っても 2.2.0 と同じに描くかを見る)。

| 版 | 結果 |
| --- | --- |
| React 版 | 既定の 5 シナリオ × 6 = 30 / 30・追加(groups / tree / autoheight / `basic&tc=1` / `basic&nr=1`)× 3 = 15 / 15・100 万行(`big`。選択の集計を切って 40 手)× 2 = 2 / 2 で差なし |
| Solid 版 | 既定 30 / 30・追加 15 / 15・100 万行 2 / 2 で差なし |

- 1 回目は属性の並びだけの差で止まった: Solid 版の候補の行(`editors/optionRows.tsx` に移したので `class` が `id` / `aria-selected` の後ろ。既定の 30 のうち 7)と、React 版の 100 万行の日付の入力欄(`aria-controls` と `aria-invalid` の並び。カレンダーの部品を後から読み終える時機で付く順が変わる)。属性の集まりは同じで、見た目・読み上げ・セレクタには効かない。`t-diff.mjs` に `SSG_DIFF_SORT_ATTRS=1`(比べる前に要素ごとに属性を名前の順へ並べ替える)を足し、それで回し直した数が上の表。
- 回し直しの 1 回目に Solid 版の label の 1 列(seed 3 の 119 手目の `End`)で作った行の数が違った(60 / 63)。1 本だけで 2 回測り直すと差なし、今どうしでも差なし(前からの記録にある、負荷の下でのフレームの区切りの揺れ)。