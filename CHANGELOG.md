# 変更履歴

`@ishibashi0112/spreadsheet-grid`(React 版)と `@ishibashi0112/spreadsheet-grid-core`(フレームワーク非依存のコア。0.39.0 から公開)の変更履歴です。React 版と core の版は常に揃えていて、1.4.0 からは Solid 版(`@ishibashi0112/spreadsheet-grid-solid`)も同じ版です。1.4.0 からのこの履歴の変更は、「React 版だけ」と書いたもの以外は Solid 版にも同じく入ります。Solid 版だけの変更と、版を揃える前の Solid 版(0.1.x)の履歴は [packages/solid/CHANGELOG.md](./packages/solid/CHANGELOG.md) にあります(GitHub の Releases には両方を載せます)。

- **挙動の変化**: 公開 API は変わらないものの、見た目や動きが変わる変更です。上げる前に確かめてください。1.0 からは major でだけ出します(書いたとおりに動くよう直すものは「修正」に書きます)。
- **core の破壊的変更**: core の入口を直接使っている場合だけ影響します。React 版だけを使っている場合は関係ありません。1.0 からは major でだけ出します(core の内部の部品 `internal/` の変更は書きません)。
- **非推奨**: 今は使えますが、後の版で消す予定のものです。代わりに使うものと一緒に書きます。
- **削除**: 前の版で非推奨にして、消したものです。1.0 からは major でだけ消します。

版の上げ方と公開範囲は[バージョンと互換性](https://spreadsheet-grid.dev/docs/versioning)にあります。

詳しい使い方は[ドキュメントサイト](https://spreadsheet-grid.dev)と [API リファレンス](./packages/react/API_REFERENCE.md)を参照してください。

## 未リリース

### 追加

- トークン `--ssg-input-border` を足しました。入力欄と選ぶ欄の枠の色です(上部バーの検索の欄・見出しのフィルター欄・フィルターの画面・検索バー・メモなど)。

### 変更

- **既定の色を、アクセシビリティの基準(WCAG 2.2 の AA)の濃さに合わせました。** 控えめな文字(読み取り専用の列・件数・空の表示・入力欄の案内の文字など)は 4.5:1 以上、入力欄とチェックボックスの枠・並べ替えの矢印・掴み手・メモの印は 3:1 以上です。ライトとダークの両方で、選択範囲や行のホバーの上でも届きます。何も書かなくても効きます。
  - 変わったトークンの既定値は `--ssg-readonly-text` / `--ssg-glyph` / `--ssg-glyph-faint` / `--ssg-checkbox-border` / `--ssg-panel-text-muted` / `--ssg-panel-text-faint` / `--ssg-panel-text-disabled` / `--ssg-danger` / `--ssg-invalid` / `--ssg-save-ok` / `--ssg-note-indicator` と、ダークの `--ssg-panel-text-sub` / `--ssg-invalid-contrast` / `--ssg-save-ok-contrast` / `--ssg-find-mark-bg` / `--ssg-find-mark-current-bg` です。自分で上書きした値はそのまま効きます。
  - 並べ替えの矢印・「今日」のボタン・ツールパネルの番号などのアクセント色の文字は、`--ssg-accent-strong`(パネルの中は `--ssg-panel-accent-text`)で描きます。
  - 非表示の列の条件のチップは、薄くする代わりに点線の枠と塗りなしで見分けます。
  - デザインシステムのテーマ(`themes/*.css`)も、文字と枠を同じ濃さになるように決めます。主の色で塗ったボタンの上の文字は、デザインシステムの組み合わせのままです。
  - 前の色に戻す値は、ガイドの「[テーマ](https://spreadsheet-grid.dev/docs/guides/theming#コントラスト)」にあります。
- 同梱の Agent Skill(React 版と Solid 版)に、見た目と部品の選び方を書きました。特別な理由が無い限り既定の見た目と部品をそのまま使い、デザインの要件などがあるときは必要な所を柔軟に変えます(トークン・デザインシステムのテーマ・`render…`・`style.base.css`)。AI コーディングツールの選び方がそろうようにするためです。

### 修正

- 読み上げの名前が無かった欄に名前を付けました: ツールパネルの「並び替え」の列を選ぶ欄(「並び替え 1 の列」。文言 `sortPanelColumn`)と、列フィルターの `filterType: 'select'` の値を選ぶ欄。
- カレンダーの日のボタンの読み上げの名前を「2026-12-01」から「2026年12月1日」(文言 `calendarDay`)にしました。見えている「1」を名前に含むので、音声入力でも押せます。今日の日には `aria-current="date"` を付け、列フィルターのカレンダーでも選んでいる日を `aria-pressed` で伝えます。テストで日のボタンを名前(`2026-12-01`)で探しているときは、新しい属性 `data-ssg-date="2026-12-01"` で探してください。
- 読み上げソフト(NVDA)で実際に読ませて見つかった所を直しました。
  - 固定列や行番号のある表の行番号が、実際より大きい番号で読まれていました。画面では行が左固定・中央・右固定に分かれているのを、別々の行と数えていたためです。中央の行が `aria-owns` で左右のセルもまとめて持つようにして、1 つの行として読まれます。
  - セルを横に移るたびに、列の名前と一緒に「数量 の列メニュー」まで読まれていました。列の名前だけになります。
  - 行グループの見出しは「グループ」としか読まれず、木の列は「りんご を閉じる りんご」と読まれていました。名前(グループは件数も)と、開いているか閉じているか、2 段目からは深さ(文言 `groupRowLevel` / `treeRowLevel`。「2 階層目」)が読まれます。
  - チェックボックスの列で、チェックが付いているかが読まれませんでした。「チェックあり」「チェックなし」と読まれます(文言 `checkboxOn` / `checkboxOff`)。この列のセルを名前(列の見出し)で探しているテストは、`role="checkbox"` か列の番号で探してください。

## 2.11.0 — 2026-12-29

### 変更

- 入口 `/lazy` の最初に読む JS を小さくしました(後から読む機能を使わない表で約 202 → 約 169KB、Solid 版は約 220 → 約 184KB)。書かなくても効く 9 つの機能(列フィルター / グローバルフィルター・列メニュー・ツールパネル・列幅の自動調整・列のドラッグ並べ替え・Excel のキー・複数の範囲・コピー範囲の点線ほかの動き・選択範囲の集計)も、表を描いてから後で読みます。全部入りの入口と `/lite` の動きは変わりません。
  - ボタンや検索の欄は最初から同じ場所に出ます。届く前に押した列メニュー・フィルター・パネルは、届いたときに開きます。届く前の `Ctrl+R` や `Ctrl+D` は、ブラウザの再読み込みやブックマークになりません。
  - 使わないと分かる prop(`enableColumnMenu={false}` など)を書いた機能は読みません。
  - 初めから絞り込みのある表(`initialState`)と、`showFilterChipBar`・`autoSizeColumns` の表は、その機能が届くまで読み込み中の骨組みを出します。サーバーで描くときも骨組みになり、`ref` は表ができるまで `null` です(2.10 まではすぐ行を描いていました)。すぐに描きたい画面では、先に `preloadGridFeatures(['filtering'])` などで読んでおけます(サーバーで描く HTML は骨組みのままです)。
  - `/lazy` で列フィルターや列メニューを開くテストは、先に `await preloadGridFeatures()` してください。
- 同梱の Agent Skill と README(React 版と Solid 版)に、入口(全部入り・`/lazy`・`/lite`。Solid 版は `createSpreadsheetGrid`)を選ぶ順番を書きました。指定が無ければ全部入りにします。AI コーディングツールの選び方がそろうようにするためです。
- 同梱の API リファレンスと README の大きさの目安(入口ごと・機能ごと)を測り直しました。古いままの値があり、たとえば `/lite` に列フィルターを足したときに増える分は約 17.3KB ではなく約 20.1KB です。

## 2.10.0 — 2026-12-26

### 追加

- **タッチ操作 `touch`** を足しました。スマホやタブレットの指で、範囲を選ぶ・コピーして貼る・元に戻すができます。既定は OFF で、書かない表の動きは変わりません。
  - 指で選んだ範囲の左上と右下に丸いつまみが出ます。引くと範囲が広がり、表の端へ寄せると自動でスクロールします。
  - セルを長押しすると、選択のすぐ上か下に小さなバー(切り取り・コピー・貼り付け・消す)が出ます。「›」で下からシートが開き、右クリックのメニューの残りの項目と、元に戻す / やり直すが並びます。長押しで `contextmenu` を出さない iOS の Safari でも開きます。
  - `fillHandle` の表では、指で引ける大きさのつまみを範囲の左下に出します。
  - 中身は別のファイルで、指で触れる端末でだけ後から読みます(前もって読むなら `preloadGridPopups()`)。
  - `/lite` の `touchFeature`(長押しのバーとシートには `contextMenuFeature` と `standardContextMenuFeature` も要ります。`standardFeatures` には入れません)。`/lazy` は `touch` を書くだけです。
  - 公開クラス `.ssg-root--touch` / `.ssg-touch-bar` / `.ssg-touch-sheet`、トークン `--ssg-touch-sheet-bg`、文言 `touchClear` ほか 11 キー。
  - ガイド「[タッチ操作](https://spreadsheet-grid.dev/docs/guides/touch)」。
- **カード表示 `view="cards"`** を足しました。同じ行を「1 行 = 1 枚のカード」の縦の一覧で見せ、カードを押すとその行の編集画面が開きます(スマホ向け)。書かない表の動きは変わりません。
  - 表の見せ方の切り替えなので、`rows` / `columns` / `onRowsChange` は表のときのまま使えます。並べ替え・絞り込み・検索・行選択・ページ・元に戻す・未保存の印は共通で、いつでも切り替えられます。いつカードにするかはアプリが決めます。
  - 編集画面の欄は列のエディタから作ります。値の検査・`validateRow`・serverSide の書き戻しも表と同じです。「保存して次へ」で次のカードへ進み(後からサーバーへの保存に失敗したカードへは「開いて直す」で戻れます)、左上のボタン・右へのスワイプ・`Esc`・Android の「戻る」で一覧へ戻ります。直しかけがあれば、保存するかを聞きます。
  - `cardView` で、カードに並べる列・カードの中身(`renderCard`)・欄の並びとまとまり(`fields`)・編集画面の出し方(`form`)を決められます。省けば見えている列から選びます。
  - ハンドルの `openCard(rowKey)` / `closeCard()`、型 `GridView` / `GridCardViewOptions` / `GridCardContext` / `GridCardFieldGroup`。
  - 編集画面は別のファイルで、カードを出した画面でだけ後から読みます。`/lite` の `cardViewFeature`(`standardFeatures` には入れません)。`/lazy` は `view="cards"` を書くだけです。
  - 公開クラス `.ssg-root--cards` / `.ssg-card` / `.ssg-card-form` ほか、属性 `data-ssg-card-field`、文言 `cardOpen` ほか(`card` で始まるキー)。
  - ガイド「[カード表示](https://spreadsheet-grid.dev/docs/guides/cards)」。

### 修正

- 見えている端(24px 以内)のセルからまっすぐ下へ(または真横へ)引くと、引いていない向きにも表がスクロールし、範囲が隣の列や行まで広がっていたのを直しました。フィルハンドルでは、埋めるつもりのない右の列に値を書くことがありました(範囲の選択・行番号・フィルハンドル・行と列の並べ替えのドラッグ。前からの不具合で、マウスでも起きていました)。端の向きへ引けば、これまでどおりスクロールします。
- フィルハンドルで埋めた後に出るボタンが、表の右の端の列では枠の外に出たり右固定の列の下に隠れたりして押せないことがあったのを直しました。いつも見えている所に出ます。
- 幅 376px より狭い画面で、ツールパネル(列フィルターと並び替えの画面)が画面の端からはみ出していたのを直しました。画面の幅に合わせて縮みます。

## 2.9.0 — 2026-12-25

### 追加

- 打ちかけの文字を書き込めないまま編集が終わったとき(編集していた行が消えた・書けなくなったなど)に、セルの近くに案内を出します。文言は `localeText` の `editDiscarded` です。
- serverSide の表でも `activeCellFollows: 'row'` が効きます。取り直した後に、読み込んだ行の中で同じ行を探して付いていきます。これまでは書いても効かなかったので、すでに書いている表では動きが変わります。
- 開発時の警告を増やしました: 行のキーの重なり、使えない `width` / `rowHeight` / `headerHeight`、`canEditCell` / `validate` が返した Promise、列の `setValue` の `return` の書き忘れ、`updateRows` の返す行の順の違い、検索の無い select の候補が 1,000 件を超えるとき。
- ガイド「[データの持ち方と保存](https://spreadsheet-grid.dev/docs/guides/data-ownership)」を足しました。

### 変更

- フィルハンドルの続き方を Excel に近づけました。月末の日付(`2026-01-31, 2026-02-28`)は月末のまま続き、「第1回」は「第2回」と続きます。「10kg」のように数で始まる文字は、1 つならコピー、2 つ以上なら続きます(どちらも `Ctrl` / `⌘` で入れ替え)。
- 値がオブジェクト(`{ id, name }`)の列の行グループを、見出しの文字(`groupLabel` か `valueFormatter`)で分けます。これまでは `[object Object]` の 1 つのグループにまとまっていました。

### 修正

- 貼り付けや入力の `0x1F` / `0b11` / `0o17` を、数値の列で 31 などの数に変えていたのを直しました。文字のまま扱います。
- フィルハンドルで、減っていく数字だけの文字(`'2', '1'`)が `'1', '2'` と折り返していたのを直しました。`'0', '-1'` と続きます。
- 17 桁以上の数字の文字や `BigInt` の並べ替えで、下の桁の違いが無視されていたのを直しました。
- 20 万セルを超える範囲を元にフィルすると例外になっていたのを直しました。
- `onActiveCellChange` / `onStateChange` などの通知の中で例外が起きても、表が消えないようにしました。例外はこれまでどおりコンソールやエラーの監視に届きます。
- serverSide で、サーバーの応答の形が壊れているとき(`rows` が配列でない・行の数が `Infinity` など)に表が落ちていたのを直しました。読み込みの失敗として扱います。
- serverSide で、`blockSize × maxCachedBlocks` が見えている行より小さいと、骨組みのままの行が残っていたのを直しました。
- 標準の右クリックのメニューを開いている間に `readOnly` になると、行の挿入と削除ができていたのを直しました。`rowKeyGetter` の無い表では、開いている間に行が動くと別の行に効いていたのも直しました。
- コピーした範囲の点線が、行が動いた後に別のセルに残っていたのを直しました。
- 貼り付けなどで行がすべて絞り込みから外れた後、行が戻ったときに、アクティブセルが別の行を指すことがあったのを直しました。
- `onRowsChange` の中で表を外すと例外になっていたのを直しました。
- 列の `setValue` で `return` を忘れると、行が消えていたのを直しました。書き込まずに、開発時に知らせます。
- select の `options` が `undefined` のときや、`width` / `rowHeight` / `headerHeight` が `NaN` や負の数のときに、表が落ちたり見えなくなったりしていたのを直しました。候補は空、大きさは既定で描きます。
- `renderCell` や展開行の中に置いた別の表への操作(押す・ダブルクリック・キー・貼り付け・右クリック)に、外側の表も反応していたのを直しました。中の表が開くポップアップ(select の候補の一覧・フィルターの画面など)の操作も同じです。
- ページ全体の CSS(`button { min-height: … }` など)で、下部バーのボタンが膨らんでいたのを直しました。
- カレンダーの見出しのボタンの読み上げの名前に、見えている年月を足しました。名前の完全一致でこのボタンを探しているテストは直してください。
- `/lazy` で、いくつかの機能を読んでいる間に 1 つが失敗すると、失敗した機能を何度も読み直していたのを直しました。
- 同梱の Agent Skill(React 版と Solid 版)の早見表に、載っていなかった機能(条件付き書式・フィルハンドル・列幅の自動調整・IME オンのままの直接入力・セル内検索・CSS トークンなど)を足し、`API_REFERENCE.md` の古い行数の表記を消しました。

## 2.8.1 — 2026-12-25

### 修正

- 標準の右クリックのメニュー(`enableContextMenu="standard"`)を開いている間に、削除・絞り込み・グループを閉じるなどで行が減ると、例外で画面が消えていた(Solid 版は表の反応が止まっていた)のを直しました。右クリックした行が無くなったら、メニューを閉じます(2.8.0 から)。
- メモを書いている間に行が減ると、例外になって書いたメモが失われることがあったのを直しました。書いた分を保存して閉じます(1.18.0 から)。
- 数値のエディタの上でホイールを回しながら打つと、数字が落ちることがあったのを直しました(2.8.0 から)。
- `setCellValues` / `applyRows` / `setCellNotes` などを続けて呼ぶ間に、1 秒を超えてページを止める処理があると、先の書き込みが消えていたのを直しました(2.8.0 から)。
- `/lazy` の `onFeatureLoadError` の中ですぐ `retry()` を呼ぶと、読み直さずに骨組みのままだったのを直しました(2.8.0 から)。
- `/lazy` で読み込めなかった機能の prop を外しても、表が読み取り専用のままだったのを直しました(2.8.0 から)。
- セルに打っている途中で、その行が外からの更新で消えたり、取り直しや読み込み(`loading`)が始まったりすると、続きの文字が別の行のセルへ入っていたのを直しました。続きの入力を止めて、セルのそばに案内を出します(文言のキー `typingStopped`)。セルを選び直すか、同じ行のままで手が止まれば、また打てます。
- `imeDirectInput` の表で、日本語の変換の途中に行が増えたり並べ替わったりすると、変換した文字が別の行へ入っていたのを直しました。打ち始めた行へ入れ、その行が無くなったときは入れません。
- フィルハンドルを引いている間に行や列が動くと、引いた先と違う行を書き換えていたのを直しました。引くのをやめて、何も書きません(値だけの更新では続けます)。
- serverSide の表で、標準の右クリックのメニューを開いている間に取り直しで行がずれると、別の行を書き換えていたのを直しました。右クリックした行に効き、その行が無くなったときはメニューを閉じます。
- `onRowsChange` で受け取った `rows` を遅れて入れる表(保存を待ってから入れる・`startTransition` の中で入れる)で、入る前に続けて編集すると、前の編集が消えていたのを直しました。まだ入っていない編集の上に重ねて渡し、元に戻すの履歴と未保存の印も残します。遅れて入れる表かは 1 つ目の編集が入るまで分からないので、その間に続けて直したときは、抜けた編集を足した `rows` で `onRowsChange` をもう 1 回だけ呼びます。その場で入れる表が入れなかった編集(確かめて断ったなど)は、次の入力や貼り付けに重ねません(すぐ後に呼んだ `setCellValues` や、`applyRows` の関数の形の `prev` には、断った値が残っていることがあります)。遅れて入れる表が編集を断ったときは、1 秒以内の次の編集に断った値が入ることがあり、遅れて入れるときにすべての行を新しいオブジェクトにする表では、前の編集が消えることがあります(どちらもガイド「変更の追跡」に記載)。
- 受け取った行を写して入れる表(TanStack Query の既定の `structuralSharing` など)で、編集が未保存に数えられず、元に戻すも効かなかったのを直しました。このため、保存の後に取り直した行を同じように入れるだけでは未保存の印が消えないことがあります。保存したら `markChangesSaved(changes)` を呼んでください。
- 編集が `rows` に入る前に `applyRows(…, { asSaved: true })` で保存の応答を取り込むと、その編集が未保存から消え、値も戻ることがあったのを直しました。取り込んだ行や `{ undoable: false }` の更新が `rows` に入る前に編集したときも、未保存の印と `getChanges()` に残ります。
- 入力行に打っている途中で別の行を消すと、足した行が `getChanges().added` に入らなかったり、消した行が戻ったりしていたのを直しました。
- `readOnly` の間に `applyRows(…, { undoable: false })` や `{ asSaved: true }` で行を入れると、元に戻すの履歴がすべて消えていたのを直しました。
- `enableRangeSelection={false}` の表で、`Ctrl+A` や `Shift+矢印` の後に別のセルを押したり `setActiveCell` で移ったりしても前の範囲が残り、`Delete` で前の範囲がすべて消えていたのを直しました。
- 範囲を選んだまま範囲の外を右クリックして変更を取り消すと、右クリックしたセルではなく前の範囲の変更が消えていたのを直しました(2.0.0 から)。
- 列の `key` が `constructor` / `toString` / `valueOf` などだと、列の幅が壊れて表の列が見えなくなっていたのを直しました。
- AI の道具の `find_rows` が調べている途中で表の行が変わると、前と後の値が混ざった件数や合計を返すことがあったのを直しました。変わったら調べ直します(2.6.0 から)。
- フィルハンドルの小数の連続データに、計算の誤差が残ることがあった(`0.3`, `0.2` の続きの 0 が `5.55e-17` になるなど)のを直しました。元の値の小数の桁にそろえます。
- 前後に空白のある値で「値で絞り込む」を押すと、押した行まで消えていたのを直しました。文字の条件の「等しい」は、前後の空白を区別しません(1.18.0 から)。
- 文字にできない値(`Object.create(null)` など)のあるセルや、`null` の行があると、表が例外で消えることがあったのを直しました。
- `selectCell` などに数でない番号を渡すと、セルの結合のある表でページが固まっていたのを直しました。
- 表を含むページの一部を全画面(`requestFullscreen()`)にすると、メニューや選択の一覧などが見えなかったのを直しました。`popupContainer` の `'auto'` は、全画面の要素の中へ描きます。
- `dir="rtl"` のページで、列の並びと、ドラッグで選ぶ範囲がずれていたのを直しました。表はいつも左から右に並べます。
- メニュー・列フィルター・メモの画面を開いたまま `<Activity>` で隠して見せると、外側を押しても閉じなかったのを直しました。見せたときに閉じます(書きかけのメモは保存します。React 版だけ)。

## 2.8.0 — 2026-12-24

### 追加

- `/lazy` の prop `onFeatureLoadError`。機能を読み込めなかったときに呼びます。知らせの `retry()` で読み直すと、表を作り直さずに機能を差し込みます(型 `GridFeatureLoadError` / `LazySpreadsheetGridProps`)。

### 変更

- 行グループの表の更新を速くしました。変わった行のグループだけを計算し直します(100 万行で、更新のたびの木の作り直しが約 290 → 約 15ms)。平均などの小数の集計は、足す順番の違いで最後の桁が前の版と変わることがあります。
- 100 万行の表で、編集の確定と元に戻すのキーを押した瞬間の処理を約 10ms 短くしました。元に戻すの履歴を小さくする仕事を、手の空いたときへ回します(仕事の合計は変わりません)。
- `/lazy`: 検索・右クリックのメニュー・フィルハンドル・日付や検索できる選択のエディタなど、操作したときに初めて効く 11 の機能を待たずに表を出します。`ref` も最初から使えます(検索を読み込んでいる間の `openFind()` は、届いたら開きます)。
- `/lazy`: 読み込み中の骨組みの高さを `rows` の数に合わせました。表が出たときに、下の中身が動きにくくなります。
- `/lazy`: 読み込みに失敗した機能を、1 秒後に 1 回だけ自動で読み直します(Safari はサーバーがエラーを返したファイルを、ページを再読み込みするまで読み直しません)。

### 修正

ポップアップの中身を描く口

- `renderCalendar` / `renderCalendarDay` / `renderOption` が `undefined` を返したとき、何も出ませんでした。ほかの口と同じく標準の中身を出します(2.3.0 から)。何も出したくないときは `null` を返してください。

表の操作

- 右クリックのメニューを開いている間に行が増減・移動すると、「行を削除」「内容を消す」「行を挿入」「コピー」が別の行に効いていました。右クリックした行に効くようにしました(1.18.0 から)。
- `trackChanges={{ rows: true }}` で、直した行を消し、`revertChanges()` で戻してから元に戻すと、未保存の値が `getChanges()` から漏れていました(1.10.0 から)。
- 親が `onRowsChange` / `onCellNotesChange` で受け取らなかった変更が、次の `setCellValues`・`insertRows`・`deleteRows`・`applyRows`(関数の形)・`setCellNotes` と一緒に入っていました。1 秒たっても描かれない変更は断られたとみなします(行は 1.1.0、メモは 2.2.0 から)。
- `rowKeyGetter` の無い表で変更を 1 回断ると、`deleteRows` と位置つきの `insertRows` がずっと `'busy'` を返していました(2.2.0 から)。
- number のエディタを開いたままホイールを回すと、数が変わってそのまま書かれていました。

値がオブジェクトのセル

- 複数選択の列に `[object Object]` という文字が書かれ、元の値が消えることがありました(貼り付け・`Ctrl/Cmd+R`)。
- フィルハンドルでオブジェクトの列から文字の列へ引くと、オブジェクトが入って打ち直せなくなっていました。写さないようにしました。
- チェックボックスの列の `Delete`、中身の無い `[]` / `{}` のセルへの入力が効かなくなっていました(2.7.0 から)。
- `setCellValues` が、`toString` を持つクラスの値(Decimal など)のセルへの書き込みと、チェックボックスの列への真偽を断っていました。人の操作とそろえて書きます(2.6.0 から)。
- iframe など別のウィンドウで作られたオブジェクトも、文字での上書きから守ります。

`/lazy`

- 使う機能を読み込めなかったとき、行の検査・未保存の追跡・ラベル行などが黙って外れた表をそのまま編集できていました。書く値に関わる機能を読めなかった表は読み取り専用に、サーバーの行(`dataSource`)を読めなかった表は読み込み中のままにします(2.1.0 から)。

`/ai`(AI エージェントの道具)

- `find_rows`: `ai.read` で読み替えた列を元の値で照らし、合計していたのを、AI が読む文字で行うようにしました。その文字を数や日付として読めずに大小を比べられなかったセルの数は `notCompared` で知らせます。
- `find_rows`: サーバーから読む表で、約 2,000 行を超えると断る・表がスクロールする・一部の行を `ai.read` なしの値で数える、を直しました。
- `find_rows`: 500 字を超える文字、品番のような数字の文字(`1` が `001` に当たっていた)、日付の比べ方、とても大きな数の合計を直しました。集計の付いた親の行だけに当たって合計が 0 になるときは `totalsNote` で知らせます。
- `read_changes` が、エクスポートに出さない列(`exportable: false`)の値を返していました。
- `revert_changes`: `rowKeys` を書き忘れた呼び出しで未保存の変更をすべて戻していたのを断ります(すべて戻すのは `null`)。確認の間に人が書き足した行も消しません。
- `set_cells`: `value` を書き忘れた編集でセルを空にしていたのを断ります。確認の間に同じセルが変わったら、上書きせずに断ります。
- 道具を作った後に `confirm` が無くなったとき、聞かずに行わず断ります。
- `$ref` / `$defs` のある JSON Schema を `actions` や `ai.filter` に渡すと、道具の定義が不正になっていました。
- `onToolCall` が例外を投げると、書けているのに失敗と返していました。
- `/testing` の `findAiGaps` の見落とし(画面に何も出していないのに AI が文字を読むセルなど)を直しました。

## 2.7.0 — 2026-12-23

### 追加

- 文言 `objectValue`(「文字では書き換えられません」)。次の修正で止めたときのメッセージです。
- ガイド「[値がオブジェクトの列](https://spreadsheet-grid.dev/docs/guides/object-values)」。`{ id, name }` のような値を行に持ったまま、名前で見せて選択・貼り付け・並べ替えをする書き方です。

### 修正

- 値がオブジェクトのセル(`{ id, name }` など)が、貼り付け・エディタの確定・フィルハンドル・`Ctrl/Cmd+R` などで文字や数に置き換わり、`id` などが消えていたのを直しました。書いた後もオブジェクトになる列(`setValue` か `parseClipboardValue` がオブジェクトを作る)にはそのまま書き、ほかは書かずに元の値を残します。貼り付けで止めたセルは `onPasteSkipped` に `reason: 'invalid'` で届き、開発時は直し方をコンソールで知らせます。
  - `onRowsChange` の中で文字をオブジェクトに直している表や、文字とオブジェクトのどちらも入る列は、列に `parseClipboardValue: (text) => text` を 1 行書くと 2.6 までと同じ動きです。
  - 空(`null` など)のセルは、オブジェクトを入れる列かどうかを表が知らないので対象外です。編集できる列には `setValue` か `parseClipboardValue` を書いてください。オブジェクトのセルをコピーした文字 `[object Object]` だけは、空のセルにも書きません。
  - `Date` と、`toString` を持つクラスの値(Decimal や Dayjs など)は対象外で、2.6 までと同じです。
- 名前でコピーする select の列(`clipboard: 'label'`)で、同じ名前の候補が 2 つあるとき、切り取って貼ると貼った先が別の候補になり、元のセルも空になっていたのを直しました。元のセルを残します(1.10.0 から)。

## 2.6.0 — 2026-12-22

### 追加

- カスタムした表も AI(`/ai` の道具と `GridAskBar`)が扱えるようになりました(React 版・Solid 版で同じ名前と形。画面の動きは変わりません)。詳しくは API リファレンスの「カスタムした表を AI に見せる」節とガイド「AI エージェントに表を操作させる」。
  - 列の `ai.read(row)`: AI が読むセルの文字。`renderCell` で値と違うものを見せている列や、値がオブジェクトの列に書きます。
  - 列の `ai.filter`(`{ description, schema, parse }`): 自前の絞り込み(`filterType: 'custom'`)を AI に使わせます。`schema` は JSON Schema か、Zod 4.2 以降などの Standard JSON Schema に対応した部品です。エージェントの道具と `GridAskBar` / `useGridAsk` の両方で効きます。
  - 列の `ai.hint`: 列の補足(道具の `columnHints` が先)。
  - 道具のオプション `actions`: アプリの独自の操作(「承認する」など)を AI の道具 `<name>_<操作の名前>` にします。行う前に必ず `confirm` で人に聞き、`confirm` が無ければ行いません(`readOnly: true` / `confirm: false` の操作を除く)。
  - 道具 `<name>_find_rows`(`readRows` を許すと出ます): 列の文字で行を探し、数え、合計・平均・最小・最大を出します(まとまりごとにも)。絞り込みの無い列でも使え、画面は変えません。計算は表がするので、AI が行を 1 つずつ読んで数え間違えることがなくなります。
  - `/testing` の `findAiGaps(container, tools)`: 画面に見えているのに AI に伝わっていない所(セルの文字・ボタン・絞り込み)を返します。
  - ハンドルの `getRow(rowKey)`: 行キーから行のオブジェクトを返します。
  - 型 `GridColumnAi` / `GridColumnAiFilter` / `GridAiSchema` / `GridAiReadValue`、`/ai` の `GridAgentAction` / `GridAgentActionContext` / `GridAskCustomFilter`。

### 修正

- AI の道具 `set_cells` とハンドルの `setCellValues` が、値がオブジェクトのセルを文字で上書きし、書けたと返していたのを直しました。書いた後もオブジェクトのままになる列(`parseClipboardValue` か `setValue` がオブジェクトを作る)だけに書き、ほかは理由 `'noTextForm'` を付けて飛ばします。人の貼り付けやフィルの動きは変わりませんが、オブジェクトを文字で上書きしたときは開発時にコンソールで 1 回知らせます。
- AI の道具が、値がオブジェクトのセルを `[object Object]` と読んでいたのを、空にして `unreadable` で知らせるようにしました(`valueFormatter` があればその文字)。
- AI の道具が、`exportable: false` の列を何も言わずに飛ばしていたのを、読めない列として `notReadable` で返すようにしました。
- AI が条件を入れ替えたときに残る自前の絞り込みを、数だけでなく条件の文字(`filterValueFormatter`)と一緒に知らせるようにしました。

## 2.5.0 — 2026-12-22

### 追加

- 列のフィルター画面の中身を自分で描けるようになりました(React 版・Solid 版で同じ名前と形)。`filterType: 'custom'` の列に次の 3 つを書けます。枠・位置・開け閉め・フォーカス・`Tab` の巡回・`Escape` と外側の押下・条件の状態と通知はグリッドのままで、どの行を残すかは今までどおり列の `filterFn` が決めます。詳しくは API リファレンスの「列の自前のフィルター画面を描く」節とガイド「ポップアップの中身を描く」。
  - `renderFilter(ctx)`: 画面の中身。`ctx.apply(値)` ですぐ効かせるか、`ctx.setDraft(値)` で打ちかけを持って `ctx.apply()` で効かせます。`ctx.clear()` / `ctx.close()`、今の「クリア」「適用」の行 `ctx.footer`、列の値から集めた候補 `ctx.options` も使えます。`undefined` を返すと今までの文字の入力欄です。
  - `filterValueFormatter(value)`: 条件の値を文字にします(件数バーのチップ・フィルターの管理・見出しのフィルター欄・印刷の要約)。
  - `collectFilterOptions: true`: 列の値から集めた候補を `ctx.options` で受け取ります(`filterOptions` / `getFilterOptions` があればそれを使います)。
  - 型 `GridFilterContext` / `GridFilterOptions` / `GridFilterTexts`。

### 修正

- `filterType: 'custom'` の列の条件の値が配列やオブジェクトのとき、同じ中身を入れ直しても変わったと見なして絞り直しと `onFiltersChange` の通知をしていたのを、中身で比べるようにしました(`applyState` で入れたときなど)。前の配列やオブジェクトを書き換えて渡すと変わっていないと見なすので、新しく作って渡してください。
- ポップアップの中の `Tab` の巡回が、ラジオボタンの組・`<summary>`・`contenteditable`・`visibility: hidden` の要素を、ブラウザの `Tab` と同じに数えるようにしました。

## 2.4.0 — 2026-12-22

### 追加

- ポップアップの中身を描く口の 2 回目を足しました(React 版・Solid 版で同じ名前と形)。右クリックのメニュー・列メニュー・メモの画面・検索バーの中身を描けます。枠・位置・開け閉め・`Escape` と外側の押下・フォーカスを戻す先・メニューの ↑↓・入力欄(とそのキーと IME)・項目の動き(押せるか・選ばれているか・押したときの操作)・読み上げの知らせはグリッドのままです。描く関数が `undefined` を返すと、そのポップアップ(項目)は今までの中身です。詳しくは API リファレンスの「メニュー・メモ・検索バーの中身を描く」節とガイド「ポップアップの中身を描く」。
  - `renderMenu(ctx)`: 右クリックのメニュー(`ctx.menu === 'cell'`)と列メニュー(`ctx.menu === 'column'`)の中身まるごと。`ctx.items` は出す項目(押せる項目・列の固定の小メニュー `kind: 'submenu'`・区切り・見出し・`getContextMenuItems` の `custom`)で、押せる項目は `<button role="menuitem">`(選ぶ項目は `role="menuitemradio"` と `aria-checked`)で描いて `item.select()` を呼びます。↑↓ / `Home` / `End` はこの役割の要素を回ります。
  - `renderMenuItem(item, ctx)`: 2 つのメニューの押せる項目のボタンの中だけ(アイコン・名前・キー)。ボタン・役割・押したときの動きは今までのメニューのままです。
  - `renderNoteEditor(ctx)`: `cellNotes` のメモの画面の中身。入力欄はグリッドのもの(`ctx.input`)を 1 回置き、`ctx.save()` / `ctx.remove()` / `ctx.cancel()` を呼びます。`Ctrl+Enter` の保存・外を押したときの保存・`Tab` の行き来はグリッドのままです。
  - `renderFindBar(ctx)`: `find` の検索バーの中身。入力欄はグリッドのもの(`ctx.input`)、件数の文字(`countText`)・次へ / 前へ / 閉じる、`find={{ replace: true }}` のときは置換の段 `ctx.replace`(入力欄・置換・すべて置換・「選んだ範囲だけ」・知らせ)。
  - 型 `GridMenuContext` / `GridMenuItem`(`GridMenuActionItem` / `GridMenuSubmenuItem` / `GridMenuSeparatorItem` / `GridMenuLabelItem` / `GridMenuCustomItem`)/ `GridMenuItemName` / `GridMenuKind` / `GridMenuItemContext` / `GridNoteEditorContext` / `GridNoteEditorTexts` / `GridFindBarContext` / `GridFindBarTexts` / `GridFindReplaceContext` / `GridFindReplaceTexts`。

### 修正

- 表の端で切れた行や列のセルを右クリックすると、メニューが出てすぐに閉じていたのを直しました(2.0.0 から)。右クリックは選択をそのセルへ移してから開くので、移したセルを見える所へ出すスクロールが起き、そのスクロールで閉じていました。

## 2.3.0 — 2026-12-22

### 追加

- 表の面の見た目を外した CSS `style.base.css` と、そのレイヤー版 `style.base.layer.css`(全体が `@layer ssg-base`)を足しました(React 版 `@ishibashi0112/spreadsheet-grid/style.base.css`・Solid 版 `@ishibashi0112/spreadsheet-grid-solid/style.base.css`)。`style.css` の代わりに読み込むと、罫線・見出しと合計行の文字の大きさと太さ・表の外枠と角丸と影・見出しにポインタを乗せたときの色・上下のバーとページ送りの線と背景・入力欄の枠の色と背景(枠は透明の線で残るので、フォーカスと条件が掛かっている欄の印は見えます)が外れ、公開のクラスへ自分の見た目を一から書けます。位置と大きさ・見出しや合計行の不透明な背景と文字の色(色はトークン)・アクティブセルの枠や選択の塗りなどの操作の印・条件付き書式・セルとバーの余白・ポップアップの見た目・すべてのトークンは `style.css` と同じです。ガイドは[見た目を一から作る](https://spreadsheet-grid.dev/docs/guides/unstyled)。
- 公開のクラス(API リファレンスの「スタイリング用の状態クラス(公開契約)」)に 11 行を足しました: `.ssg-header-row` / `.ssg-header-cell`(`--hovered` / `--selected`)/ `.ssg-header-label` / `.ssg-header-actions` / `.ssg-corner-cell` / `.ssg-bar-input-group` / `.ssg-bar-input` / `.ssg-group-cell` / `.ssg-detail-band` / `.ssg-label-row`(`--sticky`)/ `.ssg-total-row-header` / `.ssg-pinned-row-header` / `.ssg-col-group-title`。前の版から付いていたクラスで、名前と付き方は変えていません(この版から版を上げても変えません)。
- ポップアップの中身を描く口を足しました(React 版・Solid 版で同じ名前と形)。枠・位置・開け閉め・`Escape` と外側の押下・入力欄のフォーカスと IME・キー・値の検査と確定・元に戻すはグリッドのままで、中身だけを描けます。ガイドは[ポップアップの中身を描く](https://spreadsheet-grid.dev/docs/guides/popup-slots)。
  - `renderCalendar(ctx)`: セルのエディタ(date の `picker: 'calendar'` と datetime)と列フィルターの日付の欄(`filterType: 'dateSet'` の条件)のカレンダーの中身まるごと。`ctx`(型 `GridCalendarContext`)の状態(段・年月・42 日のマス・月と年のマス・文言)を読んで描き、`ctx.chooseDay(key)` / `navigate(1 | -1)` / `drillUp()` などを呼びます。
  - `renderCalendarDay(day, ctx)`: カレンダーの日のマスのボタンの中だけ(並び・ボタン・読み上げの名前・押したときの動きは内製のまま)。
  - `renderOption(ctx)`: select・検索つき(`search`)・複数選択(`multiple`)のエディタと時刻の一覧(`picker: 'list'`)の候補の 1 行の中身。`ctx`(型 `GridOptionContext`)の `list` で一覧を見分け、`option`(渡した候補そのもの。`data` も読める)・`active`・`selected`・`match`(検索で当たった所)を読みます。行の箱(`role="option"`・`aria-selected`・ハイライト・高さ)と長い一覧の仮想化はグリッドのまま。
  - `optionHeight`: 候補の一覧の 1 行の高さ(px。既定 `28`・`16` から `64` まで、タッチの端末は `44` 以上)。
  - 型 `GridCalendarContext` / `GridCalendarDay` / `GridCalendarCell` / `GridCalendarTexts` / `GridCalendarView` / `GridCalendarDayContext` / `GridOptionContext` / `GridOptionList` と、文言 `calendarDay`(日のマスの読み上げの名前。既定 `{year}年{month}月{day}日`、英語 `December 5, 2026` の形)。

### 修正

- 列のグループの見出しの右端にある幅を変える把手が、隣の列がグループに入らない列(上の段まで伸びる列見出し)のとき、半分がその列見出しの下に隠れて押しにくくなっていました(1.6.0 から)。把手を右端の内側に寄せました。

## 2.2.0 — 2026-12-20

### 追加

- AI エージェントの道具(`/ai` の `useGridAgentTools` / `createGridAgentTools`。React 版・Solid 版で同じ)が、表の機能を読んで変えられるようになりました。どの機能が効いているかを道具が実行の時点で確かめ、表に無い機能の道具は `{ ok: false }` で断ります。
  - いつも出す道具に `<name>_set_advanced_filter`(詳細フィルターを書く・外す)・`<name>_set_page`(ページと 1 ページの行の数)・`<name>_open_rows`(ツリーの行・行のグループ・展開行・列のグループの開閉)を足しました。
  - 許したときだけ出す道具に `<name>_read_changes`(未保存の変更を読む。`readRows`)・`<name>_revert_changes`(未保存の変更を戻す。`editCells`、`confirm` を通る、元に戻す 1 回)・`<name>_select_rows`(行の選択のチェックボックス。新しいオプション `allowRowSelection: true` のとき。行のキーを見せる道具が無ければすべて選ぶ・すべて外すだけ)を足しました。
  - いつも出す道具が増えたので、AI に使わせたくない道具は `tools` / `definitions` から名前で外して渡してください(例: `definitions.filter((tool) => !tool.name.endsWith('_set_page'))`)。
  - `<name>_get_view` が、表にある機能の状態(ページ・ツリーと行のグループと展開行と列のグループの開閉・列の固定と並び・未保存の変更の数・行の選択・詳細フィルターの中身)と、効いている機能 `features` を返します。
  - `<name>_set_view` で、文字の列の「等しい」「で始まる」「で終わる」「空白」「空白でない」と、1 つの列の 2 つ目の条件(`join`)を書けます。新しいオプション `allowColumnLayout: true` で列の固定(`pin`)と並び(`order`)も変えられます(グリッドに `onColumnsChange` が要る)。
  - `<name>_read_rows` が、ツリーの行の深さ・親・子の有無・開閉(`tree`)と、行グルーピングのグループの道筋(`group`)を返します。絞り込んだツリーデータの表では、当たった行の親として見せているだけの行に `matched: false` を付け、`<name>_get_view` / `<name>_set_view` / `<name>_set_advanced_filter` は件数(`rowCounts.shown`)が当たった行だけであることを `rowCountsNote` で添えます。
  - 新しいオプション `columnGroups`(列のグループを名前で開閉させるときに、グリッドと同じ値を渡す)。`/ai` の `localeText` に `agentRevertSummary`(`revert_changes` の確認の文)と、2 つ目の条件を断るときの文 `secondConditionUnavailable` / `secondConditionNeedsFirst` / `oneSecondCondition` / `secondConditionNoValues` を足しました。
- ハンドルに `getCapabilities()` を足しました。今の表で効いている機能(列フィルター・詳細フィルター・ページ送り・ツリーデータ・行グルーピング・展開行・列のグループ・変更の追跡・行の選択・serverSide ほか)を型 `GridCapabilities` で返します(`/lite` で部品を入れていない・`/lazy` でまだ読んでいない機能は `false`)。
- AI エージェントの道具に、許したときだけ出す書く道具を 3 つ足しました(どれも `confirm` があれば書く前に通ります)。
  - `<name>_set_notes`(新しいオプション `editNotes`。画面で書けるメモ `cellNotes` を書く・直す・消す。既定で 1 回 100 まで。メモは元に戻すの履歴に入らないので、`confirm` を付ける書き方を勧めます)。
  - `<name>_add_rows`(新しいオプション `addRows: true | { maxRows }`。値を入れた行を足す。既定で 1 回 100 行・最大 1,000 行。グリッドに `onRowsChange` と `createRow` が要る)。
  - `<name>_delete_rows`(新しいオプション `deleteRows: true | { maxRows }`。今の表示にある行を消し、消した行の値を返す。既定で 1 回 50 行)。
  - 行を足す・消すのは 1 回の `onRowsChange` で、`Ctrl/Cmd+Z` 1 回で戻ります。`<name>_read_rows` は、メモのある表では読める列の画面で書いたメモ(`notes`)も返します。`/ai` の `localeText` に確認の文 `agentNotesSummary` / `agentAddRowsSummary` / `agentDeleteRowsSummary` を足しました。
- ハンドルに `insertRows(options?)` / `deleteRows(rowKeys, options?)` / `getCellNotes()` / `setCellNotes(edits, options?)` を足しました。行を足す・消すのは右クリックの標準の項目「行を挿入」「行を削除」と同じ表で使え(`/lite` で部品を足さなくても使えます)、メモを読む・書くのはメモの機能(`cellNotes`。`/lite` では `cellNotesFeature`)のある表で使えます。どれも `dryRun: true` で書かずに結果だけを返します。`getCapabilities()` に `insertRows` / `deleteRows` / `cellNotes` / `editNotes` と、行のキーが行を足す・消すで変わらないか(`rowKeyGetter` があるか)の `stableRowKeys` を足しました。`rowKeyGetter` の無い表では行のキーが行の位置なので、AI の道具は位置を指定して足した・消した後、行を読み直すまで行のキーを受け取る道具を断ります(結果に `keysNote`)。
- `getExportData` の戻り値に `treeMatched` を足しました。ツリーデータを絞り込んで、当たらない親も出したときだけ付き、`rows` と同じ長さで当たった行は `true`、当たった行までの親は `false` です(当たった行だけを選ぶ・数えるときに使えます)。

### 変更

- `/ai` のエージェントの道具の大きさ(gzip)が約 18.3KB から約 38.9KB になりました(`GridAskBar` と一緒に使うと約 43.3KB)。全部入り・`/lite`・`/lazy` は、`getCapabilities()` と、行を足す・消すハンドルのメソッドの分(約 2.3〜2.8KB)増えました。`GridAskBar` だけを使うときは文言の表と AI へ送る文の 1 文の分(約 0.3KB)増えました。
- ことばで絞り込み(`GridAskBar` / `useGridAsk`)が AI へ送る文(`gridAskSystemPrompt`)に、頼みが指すものを持たない列で代わりにしない決まり(「売値は原価ではない」)を 1 文足しました。本物の Claude 5.5 で確かめたとき、AI に見せない原価の列で並べる頼みに Haiku 5.5 が単価で並べていました(知らせは出していた)。

### 修正

- AI エージェントの道具の `<name>_go_to_row` が、行のキーを見せる道具(`readRows` / `readSelection` / `editCells`)を許していない設定でも `rowKey` を受けていました(成功か失敗かで、あるキーの行が表にあるかを AI が確かめられた。1.14.0 から)。その設定では `rowKey` を断り、位置(`index`)だけを受けます。
- AI エージェントの道具の `<name>_set_view` に形の違う入力(配列でない `filters` など)を渡すと、画面の文言「AI の答えが表への指示になっていませんでした」を返し、どこが違うかが AI に分かりませんでした。配列でない `sort` と文字でない `search` は黙って捨て、ほかの部分を変えていました(どちらも 1.14.0 から)。何も変えずに、どの欄がどう違うかを返します。
- AI エージェントの道具を 1 つの返事で並べて呼ぶと、前の道具が終わるのを待たずに次が動いていました(`confirm` で利用者に聞いている間に次の道具が表を変えるなど。1.14.0 から)。呼ばれた順に 1 つずつ動きます。
- AI エージェントの道具の `<name>_go_to_row` に `rowKey` と `index` の両方を渡すと黙って `rowKey` を使い、整数でない `index` は切り捨てていました。`<name>_read_rows` の `start` / `count` に整数でない値(`"10"` や `-1`)を渡すと黙って先頭から読んでいました(どちらも 1.14.0 から)。断って書き方を返します。
- AI エージェントの道具の `<name>_set_cells` に同じセルを 2 回渡すと、どちらの値が残るかが AI に分かりませんでした(1.14.0 から)。何も書かずに断ります。
- 詳細フィルターのある表で、中身の同じ詳細フィルターと一緒に列フィルターや並べ替えを `applyState` で渡すと、並べ替えだけの画面を一度挟み、絞り込みが遅れて出ていました(AI の道具で条件を変えた直後の件数が古いこともあった。1.21.0 から)。

## 2.1.0 — 2026-12-18

### 追加

- 新しい入口 `/lazy`(React 版 `@ishibashi0112/spreadsheet-grid/lazy`、Solid 版 `@ishibashi0112/spreadsheet-grid-solid/lazy`)。全部入りと同じ props・`ref` ハンドル・型の `SpreadsheetGrid` が、props が使う機能のコードだけを後から読み込みます。全部入りから移るときは import の行を書き換えるだけで、後から読む機能を使わない表の初期 JS は約 305KB → 約 196KB(Solid 版は約 330KB → 約 213KB。どちらも esbuild の gzip)です。後から読む 33 の機能(検索・ページ送り・合計行・条件付き書式・フィルハンドル・SSRM など)を使う表は、読み込むまで読み込み中の骨組みを出します(`ref` は `null`)。表ができた後に props で足した機能は、表を作り直さずに差し込みます。先に読んでおく `preloadGridFeatures(names?)` と型 `GridFeatureName` も `/lazy` から公開します。全部入りの入口(`.`)と `/lite` の使い方は変わりません。使い方は[使う機能だけを後から読む](https://spreadsheet-grid.dev/docs/guides/lazy)。
- core: `GridEngine` の型に `setFeatures`(機能セットを後から差し替える。`/lazy` が使い、それ以外で作ったエンジンでは `undefined`)と `getFeaturesVersion` を足しました。

### 変更

- ドキュメントサイトを独自のドメイン https://spreadsheet-grid.dev へ移しました(Google の検索結果で、vercel.app のサイトの名前が「Vercel」と出てしまうため)。README・npm のページ・同梱の API リファレンスと Skill のリンクも新しい URL です。前の URL(spreadsheet-grid.vercel.app と datasheet-grid.vercel.app)は、同じページの新しい URL へ自動で転送します。
- 100 万行ほどの表で、行を書き換えるたびに合計行の組み込みの集計(合計・平均・最小・最大・個数)・条件付き書式の最小 / 最大・並べ替えのキーをすべての行で計算し直していたのを、変わった行の分だけにしました(並べ替え・絞り込みだけが変わったときは今までどおりすべて計算し直します)。並べ替えた 100 万行の表で毎秒 50 行を書き換え続けると、1 回の更新が約 1.2 秒かかって表がほぼ止まっていたのが約 0.2 秒になります(手元の計測)。前と同じオブジェクトの行は読み直さないので、値を変えた行は新しいオブジェクトにして新しい配列で渡してください(`onRowsChange` が返す配列はこの形)。配列が新しくてもどの行も前と同じオブジェクトのとき(行をその場で書き換えたとき)はすべて計算し直しますが、一部の行だけをその場で書き換えてほかの行を新しいオブジェクトにした配列では、その場で書き換えた行が計算に入らないことがあります(React 版はもともとその行を描き直しません)。合計行の合計は 256 行ずつの合計を足すので、小数の合計の最後の桁が前の版と違うことがあります(表示は小数 4 桁までなので見た目は同じ)。
- 元に戻すの履歴が、変更の前と後の `rows` の配列をそのまま持たず、いちばん新しい配列との違い(変えた行)で持つようにしました。100 万行の表ではセルの編集 1 回ごとに約 4MB ずつ増え、既定の 100 回で約 400MB になっていたのが、セルの編集・貼り付けのように行の数が変わらない変更では変えた行の分だけになります(100 回の編集で約 14MB。手元の計測)。行を足す・消す変更は今までどおり配列をまるごと持ちます。元に戻す・やり直すの動きは変わりません。
- 依存から `@tanstack/virtual-core` を外しました。列の横の仮想化とフィルターの候補の一覧に使っていた部品を、同じ計算を写した自前の小さな部品に替え、React 版・Solid 版のランタイムの依存はこのグリッドのコア `@ishibashi0112/spreadsheet-grid-core` だけになりました(行の縦の仮想化は前から自前)。描く列・スクロールの動き・大きさの読み方は前と同じで(下の「修正」の隠した表を出し直したときの 1 つだけ変えました)、前の部品と並べてでたらめな操作で比べるテストで確かめています。初期読み込みの JS はどの入口も約 9.6KB 小さくなります(全部入り 約 305 → 約 296KB、Solid 版 約 330 → 約 321KB。gzip)。

### 修正

- 列を横にスクロールした直後に、タブの切り替えや `<dialog>` を閉じるなどで表を隠し(`display: none`)、また出すと、次にスクロールするまで中央の列が空のままになることがあったのを直しました(列の仮想化に `@tanstack/virtual-core` を使っていた頃から。React 版・Solid 版)。隠した表の横の位置を 0 と読んで覚えていたためで、隠れている間は位置を読み直さず、また見えたときに表の本当の位置に合わせます。
- 行のある読み込み中(`loading`)に、読み込みが始まる前から開いていたエディタを確定すると、元に戻すの履歴がすべて消えていたのを直しました(1.15.0 から)。読み込み中は今までどおり元に戻す・やり直すを止めますが、その間に確定した変更も履歴に積み、読み込みが終わった後に元に戻せます。

## 2.0.2 — 2026-12-17

### 追加

- 文言のキー `editCanceledWhileLoading`(既定「行を読み込んでいるため、入力を取り消しました」。英語 `The rows are loading, so the input was canceled.`)。行を読み込んでいる間に始めた入力を取り消したときに、セルの近くに出します。

### 修正

- 100 万行ほどの表で、縦に少しずつスクロールしたときの JS の時間が 1.15.0 の約 3 倍になっていたのを直しました(1.16.0 から。React 版だけ)。セルの結合の写しの位置を行ごとの値で渡していて、スクロールのたびにすべての行を描き直していたためです。今は表の層の CSS 変数で渡します(本番のビルドで 1 回のスクロールの JS 約 19ms → 約 6ms)。
- 2 セル以上の貼り付けを元に戻してからやり直すと、貼った範囲ではなく左上の 1 セルだけを選んでいたのを直しました(2.0.0 から)。やり直すの後は、変更の直後に選んでいた範囲(貼った範囲など)を選びます。元に戻すの後は今までどおり変更の前の選択です。
- 列のグループの開閉のボタン(またはハンドルの `setColumnGroupOpen` / `applyState`)で編集している列を隠すと、打ちかけの値が書かれずに消えていたのを直しました(1.6.0 から)。隠す前の列へ確定します。
- `trackChanges` を `{ rows: true }` から `{ baseline }` へ替えてまた戻すと、グリッドで直して保存していない変更の印と `getChanges()` が消え、保存済みとして扱われていたのを直しました(1.13.0 から)。`baseline` を付けている間もグリッドの変更の控えを続け、外した後は付ける前と付けている間の未保存の変更を見せます(比べた結果は今までどおり消えます。`baseline` を新しい行に替えて保存したセルは、外した後も保存済みです)。
- serverSide の `serverSideRefetch="keep"` で、編集中に取り直し(並べ替え・絞り込み・`refreshServerSide()` など)が始まると、エディタが開いたままで確定しても書かず、打った値が知らせなく消えていたのを直しました(1.5.0 から)。取り直しが始まったときにセルのエディタを閉じ、セルの近くに「行を読み込んでいるため、入力を取り消しました」と出します(行単位の編集の欄は今までどおり下書きへ書き、保存は取り直しの後)。
- serverSide の `serverSideRefetch="keep"` で保存に失敗したとき、失敗の印(チップ)が取り直しの後もしばらく別の行の上に残っていたのを直しました(1.5.0 から)。チップを出したセルが動いた・表から外れた・別の行に使い回されたら消します。
- 見出しのフィルター欄の入力欄と条件のボタンの文字が、タッチの端末でも 12px のままで、iOS の Safari では押すと画面が拡大されていたのを直しました(1.17.0 から)。タッチの端末(`pointer: coarse`)では、ほかの入力欄と同じく 16px にします。
- 時刻・日時のエディタと貼り付けで、`9 : 30` のように `:` の前後に空白をはさんだ時刻を読めなかったのを直しました(1.11.0 から)。
- `trackChanges` の `changedOnly` / `showRemoved` / `showOriginal` を `baseline` なしで書くと、何も起きずに黙って無視されていました(1.13.0 から)。開発時に 1 回だけ警告します(どれも `baseline` と比べるときだけ効きます)。
- `editMode="row"` で、検査を通らない行を編集中に見出しのフィルター欄(または上部バーの検索の欄など、文字を打つ欄)を押すと、押したことにならずにエラーの欄が開き、絞り込むつもりで続けて打った文字がそのセルに入って `Enter` で保存されていたのを直しました(1.20.0 から)。文字を打つ欄を押したときは、欄は開かずに帯を光らせて「保存」へフォーカスを移します(ほかの行やボタンを押したときは今までどおり最初のエラーの欄を開きます)。

## 2.0.1 — 2026-12-17

React 版と core の変更はありません(Solid 版だけの変更は [Solid 版の変更履歴](./packages/solid/CHANGELOG.md)の 2.0.1)。

## 2.0.0 — 2026-12-16

### 追加

- `/ai`: `onApply` の知らせに `kept`(AI では変えずに残した条件の文)を足しました。

### 変更

- 行の型の型引数を、グリッドの部品と同じ `T extends object` にそろえました: `SpreadsheetGridProps<T>` と、同じ `T` を受ける公開の型(`GridColumn<T>` / `SpreadsheetGridHandle<T>` / `CellRenderContext<T>` / `GridContextMenuParams<T>` / `GridChanges<T>` / `ServerSideDataSource<T>` など、行の型を受ける型すべて。React 版・Solid 版・core とも)。行にオブジェクトを使う普通の書き方では何も変わりません。グリッドを包む汎用の部品を `<T>` のまま書いていたときは `<T extends object>` にしてください(1.x は `SpreadsheetGridProps<T>` だけ制約が無く、グリッドへ渡す所で TS2322 でした。今は宣言の所で TS2344)。`ScrollHintOptions` の型引数の既定は `unknown` から `object` へ(S4-06)。
- 右クリックメニューの `params`(型 `GridContextMenuParams`)の `revertItems` / `defaultItems` / `selectionRanges` を、省略可から必須の項目にしました(グリッドは 1.x からいつも入れていたので、読むコードの `?? []` は要らなくなります。テストなどで `params` を自分で作っているときは 3 つを足してください)。下部バーなどのスロットの文脈(`SpreadsheetGridSlotContext`)の `selectionRanges` などは省略可のままです(T3-07)。

### 挙動の変化

- やり直す(`Ctrl+Y` / `Ctrl+Shift+Z` / `redo()`)の後は、やり直した変更のセルを選びます(Excel と同じ。ページ送りの表ではそのセルのページへ替わる)。やり直した後の元に戻すも、やり直すを押した所ではなく変更のセルへ戻ります。1.x は、やり直すの後は元に戻すを押したときの選択へ、やり直した後の元に戻すはやり直すを押したときの選択へ戻っていたので、変更の後に別の所へ動いてから元に戻す / やり直すと、見えない所で値が戻ったり、ほかのページへ替わったりしていました(UR-1)。
- Excel のキー(`Ctrl+X` / `Ctrl+D` / `Ctrl+R` / エディタの `Ctrl+Enter` / `Ctrl+;` / `Shift+Space` / `Ctrl+Space`)が、`excelShortcuts` を書かない表でも 7 つとも効きます(1.x の既定は `Ctrl+X` の切り取りだけ)。グリッドにフォーカスがある間は `Ctrl+D` / `Ctrl+R` がブラウザのブックマーク / 再読み込みの代わりにグリッドの操作になります。止めるときは `excelShortcuts={false}`(切り取りも止める)、1.x と同じ形にするときは 6 つのキーを `false` と書きます(`{ fillDown: false, fillRight: false, fillSelection: false, today: false, selectRow: false, selectColumn: false }`)。自分でこれらのキーを処理している表は、グリッドが受けたキーの `event.defaultPrevented` が `true` なのでそれを見て止めてください。`/lite` は `excelShortcutsFeature` を入れたときだけ 6 つが効きます(XK-1)。
- date のエディタの既定がカレンダーになります(`picker` を書かない date。セルがそのまま文字の入力欄になり、下にグリッドの見た目のカレンダーが出る。`2026/3/15`・`3/15`・`315` も読む。`↑` / `↓` は日付を 1 日ずつ動かす)。1.x の既定のブラウザの `<input type="date">` は `editor: { type: 'date', picker: 'native' }` と書けば使えます。タッチが主の端末で値から開いたとき、`/lite` で `dateTimeEditorsFeature` を入れない構成は今までどおりブラウザの日付の入力欄です(`picker` を書かない date では開発時の警告も出ません)。テストで date のセルの入力欄を `'YYYY-MM-DD'` で書いていたものはそのまま動きますが、`input[type="date"]` で探していたものは文字の入力欄を探すように直します(DC-1)。
- 複数の範囲の選択(`Ctrl` / Mac は `⌘` を押しながらセル・行番号・列見出しを押す・ドラッグして範囲を足す)が、`multiRangeSelection` を書かない表でも効きます(1.x は書いた表だけ。1.x の既定では `Ctrl+クリック` は普通のクリックと同じで、範囲は 1 つ)。足した範囲は 1px の枠で残り、下部バーの番地と数・選択範囲の集計・`Delete`・コピー(行か列がそろうとき)・標準の右クリックの項目はすべての範囲に効きます。チェックボックスの列のセルを `Ctrl` を押しながら押したときも、値を切り替えずに範囲を足します(1.x は値を切り替えていた)。`onCellClick` で `ctrlKey` / `metaKey` を見て自分の操作に使っている表や、範囲を 1 つに保ちたい表は `multiRangeSelection={false}` と書けば 1.x と同じです。`/lite` は今までどおり `multiRangeSelectionFeature` を入れた構成だけで効き(入れない構成は書かなければ警告しません)、Mac の `Ctrl+クリック`(右クリック)とタッチでは足しません。
- 右クリックメニュー(`enableContextMenu`)を、選んだ範囲の外(足した範囲のどれにも入らない所)で右クリックして開くと、選択とアクティブセルをそのセル(行番号ならその行)へ移してから開きます(Excel・Google スプレッドシートと同じ。1.x は選択を動かさず、メニューの対象だけをそのセルにしていた)。範囲の中の右クリックは今までどおり範囲のまま、キー(`Shift+F10` / メニューキー)で開くときと編集中は移しません。そのため `params.isTargetSelected` は、マウスの右クリックではいつも `true` になり、`params.selection` / `activeCell` / `selectionRanges` は移した後の選択で、通知は `onActiveCellChange`(移したセル)→ `getContextMenuItems` → `onContextMenuOpen` の順です。標準の項目(`enableContextMenu="standard"`)の効く範囲は 1.x と同じ(外ならそのセルだけ)です。
- `/ai`(`GridAskBar` / `useGridAsk` / `readGridAskAnswer` とエージェントの道具の `set_view`): replace の答えで、AI が変えない条件の列(2 つ目の条件のある列・「含む」以外の列)を触れずに残したことの知らせ(文言 `conditionsKept`)を、使えなかった部分(`dropped`)ではなく残した条件(`kept`)に入れます(詳細フィルターと同じ。1.x は使えなかった部分の枠に出していた)。バーでは使えなかった部分の枠ではなくチップの下に出します(列の条件そのものは今までどおりチップにも出て、× で外せます)。`dropped` を「AI が失敗した数」として記録しているときは、`kept` を数えないようにしてください。

### core の破壊的変更

- `createGridEngine` と型 `GridEngine` / `GridEngineInit` の型引数を `T extends object` にしました(行はオブジェクト)。
- 行の並びが変わったときの状態の合わせ直し(消えた行を指すアクティブセル・選択・編集の付け替え・行選択・展開行・入力行・元に戻した行・ページの寄せなど)を、描いた後に store へ書き戻す形から、描くときに導く形へ変えました。core を直接使って表を組むときは、`createGridStore` の 4 つ目の引数 `present` を渡し、描くたびに `engine.alignPageState`(1 段目)と `engine.alignUiState`(2 段目。入力の型 `GridAlignInputs`)で今の状態を導きます。store の `getState()` は合わせ直した値、新しい `getRawState()` は持っている値そのものです。編集と履歴のコントローラはエンジンが持ちます(`engine.edit` / `engine.history`)。
- `GridCoreFeatures` の機能の部品に足したもの(機能の部品を自分で書いているときは足してください): 検索と置換の `resolveScope`(スナップショットの `scope` は `scopeAnchor` に)、変更の追跡の `align`(描くときに未保存の印を導く)、行の編集の `noteUiState`。
- `GridViewState` に `viewportClientHeight`(スクロールの入れ物の高さそのもの。scrollSyncController が書く)を足しました。

## 1.21.1 — 2026-12-15

React 版と core の変更はありません(Solid 版だけの変更は [Solid 版の変更履歴](./packages/solid/CHANGELOG.md)の 1.21.1)。

## 1.21.0 — 2026-12-15

### 追加

- 詳細フィルター。`enableAdvancedFilter` で、ツールパネルの「フィルター」のタブに組み立ての画面を出し、いくつかの列の条件を「すべて(かつ)」「いずれか(または)」でつないで絞り込めます(「地域が東京 または 金額が 30 万以上」のように、列どうしがいつも「かつ」の列フィルターでは書けない条件)。
  - 「+ 条件」で「列・条件の種類・値」の行を足し、「+ まとまり」で 1 段だけ中にまとまりを作れます(まとまりのつなぎは外と逆で始まる)。条件の種類は列フィルターと同じで、詳細フィルターの画面だけ「を含まない」「等しくない」「のどれでもない」の否定もあります。選ぶ型の列の候補は列の `filterOptions`、無ければ行の値(先頭の 50,000 行)から 100 件まで。値の欄の `Enter` は「適用」と同じ(IME の変換中と、読めない値の欄では何もしない)で、足した行・消した行の近くへフォーカスが移ります。読めない値の欄は赤い枠で、説明を読み上げます。
  - 「適用」を押すまで表は変えません。下書きはタブやツールパネルを閉じても残り、「元に戻す」「すべて消す」があります。ほかの所で詳細フィルターが変わったら下書きを捨てます。画面の 1 行で表せない条件(`applyState` で入れた 2 つ目の条件・3 段目のまとまりなど)は要約と × で見せ、そのまま残します。
  - 列フィルター・見出しのフィルター欄・全体の検索とは「かつ」で効きます。チップバーに「詳細: …」のチップを 1 つ出し(押すと組み立ての画面、× で外す)、上部バーの要約・ツールパネルのタブの数にも 1 つとして入ります。チップバーの「すべてクリア」は詳細フィルターも外します(ツールパネルの「フィルター」のタブの「すべてクリア」は列フィルターだけ)。
  - 状態は `GridState.filters.advancedFilter`(型 `GridAdvancedFilter` / `GridAdvancedFilterGroup` / `GridAdvancedFilterItem` / `GridAdvancedFilterCondition`。掛けていないときはキーが無い)。`applyState` は `advancedFilter` を渡せばそれに(`null` で外す)、`columnFilters` だけを渡すと外し、どちらも渡さなければそのまま。`onFiltersChange` / `onStateChange` も呼びます。`columns` から外した列の条件は詳細フィルターから外れます(開発時に警告。残すときは `visible: false` で隠す)。読めない形の条件を `applyState` / `initialState` で渡したとき・`openAdvancedFilter()` が何もしないときも開発時に警告します。
  - serverSide では `query.advancedFilter`(型 `ServerSideQuery`)。`manualFiltering` では行を絞らず状態と通知だけ。serverSide の選ぶ型の列の条件は `kind: 'set'` の記述子で載ります。ことばで絞り込み(`/ai`)は詳細フィルターを変えずに残し、あるときはチップの下に「詳細フィルターは残しました…」を出します(文言 `advancedFilterKept` / `allRemovedAdvancedFilter`。`readGridAskAnswer` の結果と `session` の `kept`)。エージェントの道具の `get_view` は `otherConditions.filters` に 1 つと数え、`set_view` は結果の `kept` に入れます。
  - ハンドルの `openAdvancedFilter()`、文言(組み立ての画面 31 キー・チップ 6 キー・条件の種類 4 キー・ことばで絞り込み 2 キー)、`/lite` の `advancedFilterFeature`(`filteringFeature`・`toolPanelFeature` も要ります。`standardFeatures` には入れません)、core `GridCoreFeatures.advancedFilter`。組み立ての画面は後から読みます(画面を出したときに読み、`preloadGridPopups()` にも入ります)。
- 印刷。ハンドルの `print(options?)` で、表を印刷用の表にしてブラウザの印刷の画面を開きます(PDF は送り先の「PDF に保存」)。
  - 印刷の表は書式つきのコピーと同じ作り(画面と同じ文字・寄せ・罫線・条件付き書式の色・セルの結合・列のグループの段)で、ラベル行・小計の行・固定行・合計行も入れ、木の列は字下げします。色は表がダークでもライトの色で、地の色も印刷します(`print-color-adjust: exact`)。
  - 列の見出しは各ページの上に繰り返し、行の途中でページを分けません。縦に結合したセルは 8 行ごとに分けて値を書きます(長い結合でもページを分けられ、次のページにも値が出るように)。表は紙の幅に収めます(文字の列は折り返し(数・日付の列と集計の値は折り返さない)、入らなければ文字を 12px から 7px まで小さくし、さらに入らなければ縮める)。
  - オプションは `scope`(`'view'` = 絞り込みの後のすべての行(既定)/ `'selection'` / `'page'`)・`title`・`summary`(題名の下の要約の行 = 絞り込みの条件・全体の検索・行の数・印刷した日時。`false` で出さない)・`orientation`(`'portrait'` / `'landscape'`)・`columns`・`includeColumnGroups`・`includeTotalRow`。
  - 5,000 行を超えると確かめの画面(確かめた後、印刷の画面が開くまでセルの近くに「印刷の準備をしています…」)、50,000 行を超えると印刷せずに案内を出します。結果は `Promise<{ status, rowCount }>`(`status` は `'opened'` / `'cancelled'` / `'tooMany'` / `'empty'` / `'unavailable'`)。serverSide は読み込んだ行だけで、読み込んでいない行の数を要約に書きます。
  - `printShortcut` で、表のセルとエディタの `Ctrl+P`(Mac は `⌘P` だけ)も表の印刷になります(見出しのフィルター欄・上部バーの検索・ツールパネルの中、書いていない表とグリッドの外は今までどおりブラウザのページの印刷)。
  - 型 `GridPrintOptions` / `GridPrintScope` / `GridPrintStatus` / `GridPrintResult`、文言 13 キー、`/lite` の `printFeature`(`standardFeatures` には入れません)、core `GridCoreFeatures.print`。

## 1.20.0 — 2026-12-13

### 追加

- 行ごとの高さ。`getRowHeight={(row, ctx) => number | undefined}` で、データの行ごとに高さ(px)を決められます(`undefined` / `null` / 0 以下は `rowHeight`。`ctx` は `{ rowIndex, rowKey, pinned? }`)。
  - 行の数の上限はありません。高さの合計が 15,000,000px(Firefox は 8,000,000px)を超える表も、高さのそろった 100 万行の表と同じようにスクロールの位置を縮めて写します(見えている行の位置・キー操作・`scrollToRow` はずれません)。画面より上の行の高さが変わっても、見ている行は動きません。
  - 高さは `rows` か関数が変わったときに引き直し、前と同じ行のオブジェクトは呼び直しません(1 つのセルを書いた後は変わった行だけ)。グループ行・ラベル行・合計行・入力行は今の高さのまま、固定行(`pinnedTopRows` / `pinnedBottomRows`)にも使います(`ctx.pinned`)。`autoHeight` の列と一緒なら関数の値を下限に伸びます。`rowHeight` より高い行の縦の揃えは `verticalAlign` のとおりです。
  - 列の `wrapText: true` で、その列の文字を改行と幅で折り返し、セルの高さで切ります(入りきらない最後の行は「…」。行の高さは測りません)。公開の CSS `.ssg-body-cell--wrap`。
  - 型 `GridRowHeightContext`、`/lite` の `rowHeightsFeature`(`standardFeatures` には入れません。`wrapText` は本体にあります)。
- 行単位の編集。`editMode="row"` で、1 つの行の欄をまとめて直し、保存か取消でまとめて決められます(既定は `'cell'` = 今までどおり)。始め方はセル単位と同じで、`Tab` / `Shift+Tab` で欄を移り(編集できない欄は飛ばす)、`Enter` か行の下の帯の「保存」で保存、`Esc` か「取消」で取り消します。最後の欄の `Tab` は「保存」→「取消」→ 最初の欄。ほかの行・表の外を押したときも保存します。
  - 保存するまで `rows` は変えず、保存は `onRowsChange` 1 回・元に戻す 1 回(serverSide は `updateRows` 1 回)。値が変わっていなければ書きません。直した欄だけを重ねるので、編集の間に外から変わった欄は外の値のまま残ります。
  - `validateRow(row)` が「列のキー → 文」か文字(行の全体のエラー)を返すと保存せず、帯にメッセージ(押すとその欄へ)、欄に赤い枠(`.ssg-body-cell--row-edit-error`・`aria-invalid`)を出して行に留まります。列の `validate`(`validationMode: 'reject'` の列)も保存のときに見ます。
  - `validateRow` はセル単位の表でも、貼り付け・`Delete`・フィルハンドル・置換・Excel のキー・`setCellValues`・セルの確定で見ます。書いて新しくエラーが出る行は書かず、セルの近くに案内を出します(`setCellValues` は `skipped` の `'invalid'`、セルの確定はエディタを開いたまま)。
  - エディタの中で Excel の 1 行(タブ区切り)を貼ると右の欄へ分けて入れ、編集中の行への貼り付け・`Delete`・`setCellValues` はその行の下書きに入ります。編集中の `Ctrl+Z` は行の編集を取り消し、保存した後の `Ctrl+Z` は行ごと戻します。
  - 編集中の行が並べ替え・上に行を足したなどで動いたら付いていきます(`rowKeyGetter` の無い表では行のオブジェクトで行を追います)。絞り込み・ページ送り・`rows` の差し替えで表から外れたら、検査が通れば保存し、通らなければ取り消してセルの近くに案内を出します(serverSide は取り消します。どちらも `onRowEditStop` を呼びます)。グリッドの上下のバーとページ送りのボタンは、押した時点で保存してから動きます(通らなければ押したことになりません)。
  - props `onRowEditStart` / `onRowEditStop`(`reason` は `'save'` / `'cancel'`、`changed`)、ハンドルの `stopRowEdit({ cancel? })`(自前の保存のボタンの前に呼ぶ)、型 `GridEditMode` / `GridRowValidationResult` / `GridRowEditParams` / `GridRowEditStopParams` / `GridStopRowEditOptions`、公開の CSS `.ssg-body-row--row-editing` / `.ssg-row-edit-strip` / `[data-ssg-row-edit-strip]` / `[data-ssg-row-edit-button]`、文言 `rowEditSave` ほか 5 キー、`/lite` の `rowEditFeature`(`standardFeatures` には入れません。部品が無い構成で `editMode="row"` などを渡すと、セル単位のままで開発時に 1 回警告します)。

### 変更

- 展開行(`detailRow`)は、`rows × rowHeight + 展開中の帯の合計` が 15,000,000px(Firefox は 8,000,000px)を超える表でも、スクロールの位置を縮めて写して帯を描き、展開のトグル(▸)も出すようにしました(1.19.0 までは帯を描かず、行だけで上限を超える間はトグルも出さず、開発時に警告していました)。
- ラベル行の `labelRow.height` も、論理全高が上限を超える表で `rowHeight` に戻さず、指定の高さで描くようにしました。

### 修正

- 列の `validate` が `undefined` / `null` を返す(型の外ですが、`if` の外で何も返さない関数など)と、確定・貼り付けで例外になり表が止まっていました。通ったものとして扱います。

## 1.19.0 — 2026-12-12

### 追加

- 複数の範囲。`multiRangeSelection` で、`Ctrl`(Mac は `⌘`)を押しながらセル・行番号・列見出し・列のグループの見出しをクリック・ドラッグすると、今の範囲を残したまま範囲を足せます(Excel の `Ctrl`+クリックと同じ操作。Mac の `Ctrl+クリック` は今までどおり右クリック、タッチでは足せません)。チェックボックスの列のセルを `Ctrl` で押したときは値を切り替えず、範囲を足します。範囲は 100 まで、`enableRangeSelection` の表だけです。
  - 最後に足した範囲は今までどおりの枠、前に足した範囲は 1px の枠(`.ssg-selection-overlay--extra`)で、塗りは重なった所が濃くなります。アクティブセルとフィルハンドルは最後の範囲にあり、`Shift`+クリック・`Shift`+矢印・`Shift+Space` / `Ctrl+Space` は最後の範囲だけを広げます。足した範囲は普通のクリック・矢印キー・`Tab`・`Ctrl+A`・ページ替えで外れ、並べ替え・絞り込み・列の移動や隠し方・`rows` の差し替え(範囲の端の行が変わったとき)では最後の範囲だけが残り、`Esc` ですべての範囲を外します。
  - `Delete`・1 つのセルをコピーした貼り付け・`Ctrl+Enter`(`excelShortcuts`)・右クリックの「内容を消す」はすべての範囲に効き、元に戻す 1 回で値と範囲が戻ります。コピーは範囲の行がそろう(または列がそろう)ときだけ 1 つの表につなぎ(重なる範囲はつながない)、つなげないとき・切り取り・2 つ以上のセルの貼り付けはアクティブセルの下に案内を出して何もしません。`Ctrl+D` とフィルハンドルは最後の範囲です。
  - 下部バーは「範囲 B3:D5, F2:F8, A10 ほか 2」とすべての範囲の和のセル・行・列の数、選択範囲の集計も和(重なったセルは 1 回)。検索と置換の「選んだ範囲だけ」・右クリックの標準の項目(範囲の中で開いたとき。コピーはつなげるときだけ押せ、切り取りと行の挿入は押せない形)・変更の取り消し・AI の道具の `read_selection` / `get_view`(`ranges`)もすべての範囲を読みます。入力行(`newRow`)のある表では、前に足した範囲は入力行の手前で切り、入力行のセルを足すと前に足した範囲は外れます。
  - ハンドルの `getSelectionRanges()`(足した順。最後が `getSelection()`)と `selectRanges(ranges, { scrollIntoView? })`、`getSelectedRows()` はすべての範囲に交差する行、`getExportData({ scope: 'selection', rangeIndex? })`(`rangeIndex` で 1 つの範囲だけ。省くとコピーと同じ規則でつなぐ)、`slotContext.selectionRanges`、右クリックの `params.selectionRanges`(`params.isTargetSelected` はどれかの範囲の中か)。
  - 文言 `selectionMore` ほか 3 キー、`/lite` の `multiRangeSelectionFeature`(`standardFeatures` には入れません。部品が無い構成で `multiRangeSelection` を渡すと、範囲は 1 つのままで開発時に 1 回警告します)。

### 変更

- セルの近くに出る案内(右クリックの「貼り付け」でクリップボードを読めなかったときの「Ctrl+V で貼り付けてください」など)は、4 秒たつ前でも、次のキー・クリック・ホイール・スクロールで消えるようにしました(前の操作の案内が次の操作の後まで残らないように)。案内の文が長いときは、表の右の端からはみ出さないように左へ寄せます。
- ドキュメントサイトの URL を、ライブラリの名前に揃えて https://spreadsheet-grid.vercel.app へ移しました。README・npm のページ・同梱の API リファレンスと Skill のリンクも新しい URL です。前の URL(datasheet-grid.vercel.app)は、同じページの新しい URL へ自動で転送します。
- GitHub のリポジトリの名前も、同じく https://github.com/ishibashi0112/spreadsheet-grid へ変えました。前の URL(ishibashi0112/datasheet-grid)は、Web も git の clone / pull も GitHub が新しい URL へ転送します。

## 1.18.0 — 2026-12-08

### 追加

- 右クリックの標準の項目。`enableContextMenu="standard"` で、`getContextMenuItems` を書かなくても表計算ソフトと同じ右クリックのメニューを出します: 切り取り・コピー・貼り付け / 上に行を挿入・下に行を挿入・行を削除・内容を消す / メモ / 「値」で絞り込む・昇順で並び替え・降順で並び替え / 変更の取り消し(`trackChanges`)。
  - どの項目も今あるキーの操作と同じ規則で動き(切り取り・コピー・貼り付け = `Ctrl+X` / `Ctrl+C` / `Ctrl+V`、内容を消す = `Delete`、並び替え = 列メニュー)、書き換えは元に戻す 1 回です。右クリックしたセルが選んだ範囲の中なら範囲に、外ならそのセル(結合したセルは結合の全体)だけに効き、選択は変えません。
  - 表として使えない項目は出さず(書けない表の切り取り・貼り付け・内容を消す、`createRow` の無い表・ツリーデータ・行グルーピングの行の挿入 など)、対象や今の状態で使えない項目は押せない形にします(読み込み中・serverSide の取り直し中の書き換え、`filterType` の無い列の絞り込み など)。
  - 行の挿入は対象のデータの行の数だけ `createRow()` の行を足し(1 回に 1,000 行まで)、行の削除は確かめずに消します(元に戻すで戻せます)。「この値で絞り込む」はその列の条件を「この値に等しい」で置き換えます。貼り付けは `navigator.clipboard.readText()` で読み、読めないとき(クリップボードが無い環境・ブラウザに断られた)は対象を選んでからセルの近くに「Ctrl+V で貼り付けてください」の案内を出します。
  - `getContextMenuItems` の `params.defaultItems`(この表とこの対象で使える標準の項目の名前)で自分の項目と混ぜられ、返す配列に名前(`'copy'` / `'separator'` など。型 `GridContextMenuItemName`)を直接書けます(配列の 1 つの型は `GridContextMenuEntry`、`readonly` の配列も返せます)。項目の右にキーの表示(`Ctrl+C`、Mac は `⌘C`)を出し、自分の項目にも `shortcut` で出せます。
  - 文言 `contextMenuCut` ほか 19 キー、`/lite` の `standardContextMenuFeature`(`contextMenuFeature` も要ります。`standardFeatures` には入れません)。
- 画面で書けるメモ。prop `cellNotes`(`{ rowKey, columnKey, text, readOnly? }[]`。型 `GridCellNote`)と `onCellNotesChange(next, change)`(型 `GridCellNoteChange`。`type` の `'add'` / `'edit'` / `'delete'` で分かれる)で、利用者がセルにメモを書けます(Excel のメモと同じ)。
  - 右クリックの「メモを追加 / 編集 / 削除」、アクティブセルの `Shift+F2`(開くまでに打った文字もメモに入ります)、ハンドルの `openCellNote(viewRowIndex?, colIndex?)`(渡したセルへアクティブセルも移します)で、セルの横にメモの画面を開きます。`Ctrl+Enter`(Mac は `⌘+Enter`)で保存、`Esc` でやめ、外を押したり表をスクロールしたり、並べ替え・絞り込み・取り直しでその行が動いたりしたら書き換えた文を保存して閉じます(ページのスクロールではセルについていきます)。空にして保存するとメモを消します。
  - メモのあるセルは列の `cellNote` と同じ右上の印とツールチップです(列の `cellNote` の後ろに改行でつなぎます)。`onCellNotesChange` の無い表と `readOnly` のメモは見るだけで、`readOnly` の表でもメモは書けます。メモの変更は元に戻すの履歴に入りません。`rowKeyGetter` が要ります(無ければ開発時に 1 回警告)。
  - `getExportData({ includeNotes: true })` の `notes`(`{ row, col, text }[]`。型 `GridExportNote`)。列の `cellNote` のメモも入ります。
  - 文言 `noteEditorTitle` ほか 8 キー、`/lite` の `cellNotesFeature`(メモの画面は初めて開くときに読み込みます。`standardFeatures` には入れません)。

### 修正

- Mantine の Modal を開いてからグリッドを描いたとき(Modal の中で行を読み込んでから出す表など)、グリッドが使う `Esc`(編集の取り消し・範囲の選択を外す・右クリックのメニューやフィルター画面を閉じる)で Modal まで閉じていたのを直しました(1.0.1 から。Mantine の Modal は開いたときに window の capture で `Esc` を聞くので、後から描いたグリッドより先に動いていました)。グリッドが `Esc` を使う間は、フォーカスのある要素に Mantine が見る `data-mantine-stop-propagation` を前もって付けます。

## 1.17.0 — 2026-12-07

### 追加

- 見出しのフィルター欄。prop `headerFilters` で列見出しの下に 1 段足し、列ごとにフィルターの欄を置きます。欄は列フィルターの状態をそのまま読み書きします(フィルター画面・チップ・`applyState`・`onFiltersChange`・serverSide の `query` とそろいます)。
  - 文字の列は打った文字を含む行、数の列は `>1000`・`10..20`・`!=0` などの式(先頭の `$` `¥` `€` `£` と末尾の「円」も読みます)、`dateSet` の列は `>=2026-12-01`・`12/1..12/31`・`12/1〜12/31` などの式(欄の全体が 1 つの日付の形のときだけ読みます。`12/1-12/31` は読めない式)で、打ち終えて 300ms 後か `Enter` で絞ります。読めない式は適用せず、赤い枠と書き方の例を出します(例は欄にフォーカスがある間に出し、`aria-describedby` でも読ませます)。select / set の列は選んだ値を出すボタン(1 つだけ選んだらその名前)で、押すとフィルター画面を開き、もう一度押すと閉じます。複合(`numberSet` / `textSet` / `dateSet`)の列は条件だけを書き、選んだ値は残します(条件が無く選んだ値だけのときは欄にその要約を薄く出します)。
  - 打ちかけの文字は、同じ列の条件がほかの所(フィルター画面・チップ・`applyState`)で変わったら捨てます(IME の変換中は残します)。欄を押すと、開いているフィルター画面を閉じます。
  - 欄で表せない条件(2 つ目の条件・日付のプリセットなど)は読み取り専用の要約にし、押すとフィルター画面、× か `Delete` で条件を外します。`headerFilters={{ operators: true }}`(列ごとには列の `headerFilter`)で欄の左に条件のボタン(以上・含む・で始まる など)を出します。記号や範囲を打つと(`>1000`・`10..20`)ボタンもその条件に替わり、ボタンを替えると打った記号を外して値だけを使います。
  - 欄はタブの順に入らず(グリッドの `Tab` の止まりは 1 つのまま)、表の 1 行目の `↑` で入ります(絞り込みで行が 0 件のときも、表の `↑` で最後にいた欄へ)。欄の中は `Enter`(すぐ絞る)/ `Esc`(表へ)/ `↓`(表の 1 行目へ)/ `Tab` / `Shift+Tab`(隣の欄へ。条件のボタンも止まり)/ `Alt+↓`(フィルター画面)。要約と選ぶ型のボタンの `Delete` / `Backspace` は条件を外します。段は `role="row"`、欄のセルは `role="gridcell"` で、表の行の `aria-rowindex` は 1 つ後ろへずれます。`filterType: 'auto'` の列は、欄を初めて描くときに種類を決めます(フィルター画面と同じ結果を使います)。
  - prop `headerFilterHeight`、列の `headerFilter`(`false` で欄を出さない / `{ operators }`)、型 `GridHeaderFiltersOptions`、文言(`headerFilterLabel` ほか 13 キー)、公開の CSS `.ssg-header-filter-row` / `.ssg-header-filter-cell` / `.ssg-header-filter-input` / `.ssg-header-filter-summary` / `.ssg-header-filter-operator` / `.ssg-header-filter-clear` と属性 `data-ssg-header-filter-key` / `data-ssg-filter-active`、`/lite` の `headerFiltersFeature`(`filteringFeature` も要ります。`standardFeatures` には入れません)。`enableColumnFilter={false}` の表には段を出しません(開発時に 1 回警告)。
- 1 つの列に 2 つの条件。prop `filterConditions={2}`(列ごとには列の `filterConditions`)で、フィルター画面の条件の下に「＋ 条件を追加」を出し、2 つ目の条件を「かつ」「または」でつなげます(number / numberSet / textSet / dateSet / text / date の列。select / set / custom の列では効かず、開発時に 1 回警告)。
  - 判定は「(1 つ目 かつ / または 2 つ目) かつ 選んだ値」で、つなぎの既定は「かつ」、空の 2 つ目は保存しません。チップとツールパネルは「1000 未満 または 50000 以上」とつなぎます(文言 `conditionAnd` / `conditionOr`。選んだ値もある列の「または」だけ括弧)。
  - text / date の列は、フィルター画面で条件の種類(含む / 等しい / で始まる / で終わる / 空白 / 空白でない)も選べます。
  - 文言 `filterAddCondition` / `filterSecondCondition` / `filterJoin` / `filterJoinAnd` / `filterJoinOr` / `filterRemoveCondition` / `conditionAnd` / `conditionOr` / `conditionGrouped`。
  - 列フィルターの記述子に `second?: { join, condition }`(型 `ColumnFilterJoin` / `ColumnFilterSecond`)と、text / date の `mode?` が加わります。1 つ目だけの「含む」の条件は今までと同じ形です(serverSide のサーバーで 2 つ目と `mode` を読むときは API リファレンスの wire format)。
  - ことばで絞り込み(`/ai`)は、2 つ目の条件のある列と「含む」以外の text / date の条件の列を変えません(今の条件は AI に渡さず残します。AI がその列を変えようとしたら文言 `conditionsFixed`、replace で残したら `conditionsKept` をバーに出します)。

### 修正

- 列フィルターの画面を開いたとき、5 万行を超える表の列で候補を集めている間はフォーカスが画面の外へ落ち、`Esc` で閉じませんでした(列メニューの「フィルター…」から開いたときも)。集めている間は画面にフォーカスを置き、候補が出たら選ぶ欄へ移します。`filterType: 'auto'` で select と決まった列も、開いたときに選ぶ欄へフォーカスを入れます。

## 1.16.0 — 2026-12-06

### 追加

- セルの結合。列の `spanRows: true`(か `(params) => boolean`)で、今の並び(並べ替え・絞り込み・開閉の後)で値が同じ隣り合う行を縦に 1 つのセルにし、列の `colSpan: (ctx) => number` で、そのセルが右の列も使います。行のデータは変えず、見え方だけを変えます。
  - 空の値は結ばず、グループ行・ラベル行・入力行の前後、展開行を開いた行の下、ツリーデータで深さが変わる所、ページの境で切れます。`colSpan` は見えている列で数え、固定の境と合成列は越えず、縦の結合と重なったら縦が勝ちます。
  - 文字は結合の上に寄せ、縦にスクロールしても結合の見えている所の一番上に留まります。結合のどこを押しても左上のセルがアクティブになり、範囲の選択は結合を含むように広がり、キーで結合を出るときは入った行(列)から動きます(Excel と同じ)。
  - エディタは結合の見えている一番上の 1 行に開き、確定・チェックボックス・貼り付け・切り取り・`Delete`・置換は結合したすべての行へ同じ値を書きます(`onRowsChange` も元に戻すも 1 回)。1 つの結合のコピーは 1 つの値として貼り(ほかの結合へははみ出さない)、横の結合に隠れた列の値は書きません。値が変わって結合が伸びたら、隠れたアクティブセルを左上へ寄せます。変更の追跡の「このセルの変更を取り消す」は結合のすべての行を取り消します。
  - ふつうのコピー・CSV / TSV・`getExportData` は行ごとに同じ値を出し、書式つきのコピーは `rowspan` / `colspan` で書きます。`getExportData({ includeCellSpans: true })` の `cellSpans` に結合の位置(Excel の結合セルに渡せる。ページの境と開いた展開行では切らない)。検索とすべて置換は結合のセルを 1 つと数えます。
  - serverSide(`dataSource`)では効かず(開発時に 1 回警告。ツリーデータの木の列に書いたときも)、行をドラッグしている間は結合を外します。結合がある間は `animateRows` が止まります。
  - 型 `GridSpanRowsParams` / `GridColSpanContext` / `GridExportCellSpan`、公開の CSS `.ssg-body-cell--spanned` / `.ssg-cell-span-content` と属性 `data-ssg-row-span` / `data-ssg-col-span`(`aria-rowspan` / `aria-colspan` も付けます)、`/lite` の `cellSpanFeature`(`standardFeatures` には入れません)、core の `GridCoreFeatures.cellSpan`。

## 1.15.0 — 2026-12-06

### 追加

- 読み込み中の表示。prop `loading` を `true` にすると、行が無い間は本体に骨組みの行を出し(空の表の文は出しません)、行があるときは見えている所を薄くして列見出しの下に動く線を出します(`serverSideRefetch="keep"` と同じ見た目)。行がある間は編集・貼り付け・`Delete`・フィルハンドル・置換を止めます(読み込みが始まったときに開いていたエディタは、確定すると書きます)。表に `aria-busy`、ルートに `.ssg-root--loading`、既定の上部バーと下部バーの件数の所(行が無いときはページ送りの行の範囲も)に「読み込み中」(文言 `loadingRows`)。本体の機能で、`/lite` でも使えます。
- ページ送り。prop `pagination`(`true` か `{ pageSize, pageSizeOptions, autoPageSize }`。既定は 1 ページ 50 行・表示件数 `[20, 50, 100]`)で、見た目の行をページに区切って 1 ページずつ見せ、既定の下部バーの右にページ送り(行の範囲・ページの番号・「表示件数」)を出します。
  - 絞り込み・並べ替えを変えると 1 ページ目へ戻り、行が減って今のページが無くなったら最後のページへ寄せます。キー操作・範囲の選択・コピー・貼り付け・フィルハンドルは今のページの中、セル内検索と置換・元に戻す / やり直す・変更を回る ▲ ▼ はすべてのページから探してそのページへ替えます。
  - ハンドル・通知・`renderCell` などの行の番号と行番号・`aria-rowindex` は全ページの通し番号で、ほかのページの行を指すハンドルのメソッド(`scrollToRow` / `selectCell` / `revealRow` など)はそのページへ替えてから動きます。
  - `onPageChange`、ハンドルの `setPage` / `setPageSize` / `getPageInfo`、状態の `page` / `pageSize`(`getState` / `applyState` / `initialState`)、エクスポートの scope `'page'`(今のページだけ。`'view'` は全ページ)、`renderBottomBar` の `ctx.pagination` / `ctx.loading`。
  - 下部バーを出さない表(`showBottomBar={false}`)は表の下の帯にページ送りを出し、ページを替えても幅は変わらず、下部バーに収まらなければバーの次の段へ折り返し、狭い表では番号のボタンを「3 / 25」に替えます。serverSide(`dataSource`)でも使えます(今のページのブロックだけを頼みます)。
  - 型 `GridPaginationOptions` / `GridPageInfo` / `GridPaginationContext`、公開の CSS `.ssg-pager` ほか、文言 8 キー、`/lite` の `paginationFeature`(`standardFeatures` には入れません)、core の `GridCoreFeatures.pagination`。

## 1.14.0 — 2026-12-04

### 追加

- AI エージェントの道具。入口 `/ai` の `useGridAgentTools({ grid, columns, ... })`(React 版のフック)/ `createGridAgentTools`(Solid 版・コンポーネントの外・サーバー)で、AI エージェントがグリッドを操作する道具(ツール)を作れます。道具は名前・説明・入力の JSON Schema(strict の制約に合わせた形)と、グリッドのハンドルで動かす `execute` の組で、`registerGridAgentTools(agentTools, { signal })` でブラウザのエージェント(WebMCP の `document.modelContext.registerTool`)へ登録するか、`definitions` を自分のチャットの AI(Vercel AI SDK のクライアント側の道具・Claude / OpenAI のツール呼び出し)に渡して `execute(name, input)` で動かします。グリッドは AI を呼びません。React 版と Solid 版の両方です([ガイド](https://spreadsheet-grid.dev/docs/guides/ai-agent))。
  - 道具は `<name>_get_view`(列・今の条件・件数・選択。行のデータは返さない。道具で表せない条件 = 見せない列や道具の外の条件が掛かっていれば `otherConditions` で伝える)/ `<name>_set_view`(見え方。`/ai` の答えと同じ形と検査)/ `<name>_go_to_row`(その行へ移ってセルを選ぶ)の 3 つと、許したときだけの `<name>_read_rows`(`readRows`。今の並びの行を文字で読む、既定 50 行まで)/ `<name>_read_selection`(`readSelection`。選んだセルを読む、既定 500 セルまで)/ `<name>_set_cells`(`editCells`。セルに書く、既定 500 セルまで)。
  - 書く規則は貼り付けと同じで(読み取り専用・`canEditCell`・候補に無い値・`validationMode: 'reject'` の検査を守る)、書いたセルは 1 回の変更として `Ctrl/Cmd+Z` で戻せ、`trackChanges` なら未保存の印が付きます。serverSide の表は書き戻しで、保存の決着を待って結果を返します(失敗したら表は元の値)。書く前に聞くときは `confirm`(書けるセルだけを渡し、書けるセルが無ければ聞かない。`summary` は文言のキー `agentEditSummary`)。`columnHints` で `false` の列はどの道具にも見せず、見せない列がある表では `set_view` の検索(`search`)を使わせません(検索は見せない列の中身にも当たるため)。行の位置(`read_rows` の `start`・`go_to_row` の `index`)は今の並びのデータの行で数え、閉じたツリーの親・閉じたグループの中の行も数えます。serverSide で読み込み中のときは読み終わるまで待ちます。失敗は throw せず `{ ok: false, error }` を返します。
  - WebMCP の道具には `annotations`(`readOnlyHint`、書く道具は `consequentialHint`)が付きます。`registerGridAgentTools` は 1 つでも登録に失敗したら(同じ名前の表がもう登録しているなど)それまでに登録した道具も外して `false` を返します(`signal` で止めたときは警告しない)。
  - React 版の `useGridAgentTools` は列定義と設定が変わったときだけ新しい道具を返し、`grid` / `confirm` / `onToolCall` は実行した時点の最新を使います(型 `UseGridAgentToolsOptions`)。
  - 型 `GridAgentTools` / `GridAgentTool` / `GridAgentToolDefinition` / `GridAgentToolsOptions` / `GridAgentTarget` / `GridAgentToolOutput` / `GridAgentToolCall` / `GridAgentConfirmRequest` / `GridAgentExecuteOptions` / `GridAgentToolAnnotations`。core の入口からも使えます。
- ハンドルの `setCellValues(edits, options?)`。行キー × 列キーでセルの値をまとめて書きます(貼り付けと同じ規則。文字でない値は、組み込みのエディタの列では打った文字として読む。clientSide は 1 回の `onRowsChange` = 元に戻すも 1 回、serverSide は書き戻し)。返り値は `{ written, skipped, marked, saved? }` で、書かなかったセルは理由(`notShown` / `noColumn` / `readOnly` / `notOption` / `invalid` / `unchanged`)つき、`marked` は書いたが入力の検査(`validationMode: 'mark'`)に掛かったセル、`saved` は serverSide の書き戻しの決着(`Promise<boolean>`)です。`options.dryRun: true` は書かずに同じ結果を返します(確認の前に)。型 `GridCellValueEdit` / `GridSetCellValuesOptions` / `GridSetCellValuesResult` / `GridCellValueSkip` / `GridCellValueSkipReason` / `GridCellValueMarked`。
- ハンドルの `getRowKey(viewRowIndex)`(表示位置 → 行キー。`getViewRowIndex` の逆。グループ行・入力行・serverSide の読み込んでいない行は `null`)と `getRowCounts()`(下部バーと同じ `{ shown, total }` と、serverSide で読み込み中か の `loading`。型 `GridRowCounts`)。
- `getExportData` の `rows: { start, count }`(出すデータの行を絞る。大きな表から一部の行だけを読む)と `includeRowKeys`(`rowKeys` に各行の行キー)。serverSide で読み込んでいない行は出さずに数を `unloadedRows` に返します。
- ハンドルの `revealRow(rowKey)` が、行グルーピングで閉じたグループの中の行もそのグループ(と上のグループ)を開いて見せます(これまでは何もしませんでした)。

### 修正

- ハンドルの `applyRows` に関数の形で同じ配列(`prev`)を返したとき、何も変わらない 1 回が元に戻すの履歴に積まれ、`onRowsChange` も呼ばれていました(1.1.0 から)。何もしないようにしました。
- ツリーデータと入力行(`newRow`)を一緒に使う表で、入力行にいるときに「すべて開く」(`expandAllTreeRows()` など木の開閉)をすると、アクティブセルが入力行から外れて途中の行へ移っていました(1.10.0 から)。開閉の後の入力行に付いていくようにしました。

## 1.13.0 — 2026-12-04

### 追加

- 差分の表示。`trackChanges={{ baseline }}` に前の版の行(先月の表・サーバーの値・取り込む前のデータなど)を渡すと、今の `rows` と行のキーで比べ、変更のセルを黄、追加の行を緑で塗ります(既定の `trackChanges` は今までどおり)。保存済みの値が baseline の値になり、セルの左上の三角・行番号の点・ツールチップ(「変更(前: 120)」)・`getChanges()`(`added` / `removed` も入る)・右クリックメニューの `params.revertItems`・`revertChanges()`(baseline の値へ戻す)はそのまま使えます。React 版と Solid 版の両方です([ガイド](https://spreadsheet-grid.dev/docs/guides/diff-view))。
  - `showRemoved: true` で、baseline にあって今は無い行を元の場所(baseline の並びですぐ前にあった今もある行の次)に赤の取り消し線で出します。表示だけで、アクティブセル・選択・編集・コピー・件数・集計・エクスポートは飛ばし、並べ替えと絞り込みは baseline の値で通します。行のグループ化・ラベル行・ツリーデータと一緒のときは出しません(開発時に警告)。
  - `changedOnly: true` で変更のある行だけ(行のグループ化とラベル行では当たりのあるグループ / 節、ツリーデータでは変更のある行と上の親)、`showOriginal: true` で変更のセルに前の値も並べます。`changedOnly` の表では `activeCellFollows` の既定が `'row'` です(編集で行が外れてもアクティブセルが同じ行に付いていく)。変更が無いときの空の表は「変更はありません」。
  - 下部バーに「追加 1 行・削除 2 行・変更 3 セル(2 行)」と、変更を順に回る ▲ ▼ のボタン。ハンドルの `goToNextChange()` / `goToPrevChange()` も同じ動きです(表示の順に変更のセル・追加の行・削除の行。端から反対の端へ。たたんだグループと閉じた木の中へは行きません)。回った先は読み上げます(`aria-live`)。
  - `onRowsChange` が無い表でも比べます(見比べるだけの表)。`markChangesSaved()` は何もせず、`applyRows` の `asSaved` は効きません(ふつうの `applyRows` として行を反映します。どちらも開発時に警告。保存したら、送った時点の行を新しい baseline にする)。大きな表は時間分割で比べます。
  - 公開の CSS: `.ssg-root--diff` / `.ssg-body-row--removed` / `.ssg-row-header-cell--removed` / `.ssg-body-row--change-target` / `.ssg-diff-original` / `.ssg-bar-chip--diff` / `.ssg-bar-diff-nav-btn`、トークン `--ssg-diff-changed` / `--ssg-diff-added` / `--ssg-diff-removed`(テーマの CSS では配分で決めます)。文言のキー 12 個(`diffChanges` / `diffComparing` / `diffPrevChange` / `diffNextChange` / `diffChangedCell` / `diffChangedRow` / `diffAddedRow` / `diffRemovedRow` / `diffNavCell` / `diffNavRow` / `diffNoChanges` / `dragRowDisabledRemoved`。英語の `localeTextEn` にも)。
  - `/lite` の機能の部品 `diffViewFeature`(`changeTrackingFeature` も要ります。Solid 版は本体の入口から。`standardFeatures` には入れていません)。無い構成では `baseline` は比べず(開発時に警告)、`trackChanges` は 1.8.0 の動きです。core の `GridCoreFeatures.diffView`。
- 範囲の飾り。`rangeDecorations={[{ id, rowKeys, columnKeys, color?, label?, labelColor?, fill?, lineStyle? }]}` で、行のキー × 列のキーの範囲に色の枠と名札を描きます(型 `GridRangeDecoration`)。見せるだけで、ポインタを受けず、選択・編集・コピー・エクスポートには関わりません。React 版と Solid 版の両方です([ガイド](https://spreadsheet-grid.dev/docs/guides/range-decorations))。
  - 並べ替え・絞り込み・列の入れ替えに付いていき、隣り合う行と列は 1 つの枠、離れたら分けます。固定列のペインごとに分けて境目に線を引かず、展開行の帯は避けます。絞り込みで消えた行・閉じた中の行・隠した列・読み込んでいない行は描かず、ラベル行・グループ行・合計行・固定行・入力行は対象外です。
  - 名札は見えている最初の枠にいつも出し、上の線にまたがせて上の行の文字を隠さない側へ寄せます(一番上の行・列見出しのすぐ下では枠の内側、範囲の上がスクロールで隠れたら見えている一番上の行へ)。名札の文字の色は `color` の上で読める白か濃い色を選びます(`labelColor` で決めることも)。同じ `id` の範囲が変わると枠が滑ります(`motion` の決まりに従う)。アクティブセルの読み上げの説明に名札を足します(エラー → メモ → 未保存 → 名札)。
  - 1,000 個を超えると開発時に警告します。飾りを変えても行やセルは描き直さず、描くたびに作り直す配列は中身で比べます。
  - 公開の CSS: `.ssg-range-decoration`(`[data-ssg-range-decoration]`)/ `.ssg-range-decoration--fill` / `.ssg-range-decoration--dashed` / `.ssg-range-decoration-label`、トークン `--ssg-range-decoration` / `--ssg-range-decoration-contrast`。
  - `/lite` の機能の部品 `rangeDecorationsFeature`(Solid 版は本体の入口から。`standardFeatures` には入れていません)。無い構成では何も描かず、開発時に警告します。core の `GridCoreFeatures.rangeDecorations`。

### 修正

- 変更の追跡(`trackChanges`)で、`Date` の値を別の `Date` に作り直すと(サーバーの応答で行を作り直したときなど)、同じ日時でも未保存の変更になっていました(1.8.0 から)。`Date` は時刻で比べます(差分の表示と変更のハイライト `highlightChanges` も同じ)。

## 1.12.0 — 2026-12-03

### 追加

- 検索と置換。`find={{ replace: true }}` で、検索バーに置換の段が付きます(既定は今までどおり検索だけ)。検索バーの左端の ▸ で開閉し、`Ctrl+H`(Mac も `Ctrl+H`。グリッドにフォーカスがあるときだけ)で置換の段を開いた形で開きます(`Ctrl/Cmd+F` は閉じた形)。**置換**は今の当たりのセルを置換後の文字で置き換えて次の当たりへ(置換後の欄の `Enter` も同じ)、**すべて置換**は今の当たりをすべて置き換えます(検索の 10,000 件の上限に関係なく全部の行を時間で分けて調べ、1 回の `onRowsChange` = 元に戻すも 1 回)。1 つのセルの当たりはすべて置き換え、大文字と小文字は検索の `caseSensitive` のまま、正規表現は使いません。React 版と Solid 版の両方です([ガイド](https://spreadsheet-grid.dev/docs/guides/find))。
  - 置き換えるのは文字の列(値が文字で画面の文字が値と同じ列)と選択(`select`)の列(画面の名前を置き換え、結果が候補の名前か値になるときだけ書く。`allowFreeText` の列は文字を書く)。書く値は貼り付けと同じ規則(`parseClipboardValue`・`validationMode: 'reject'` の検査)です。変更できないセル・数値 / 日付 / 時刻 / 日時 / チェックボックス / 自作のエディタ / 複数選択の列・`valueFormatter` で表示を変えた列・計算の列・断られる値・候補に無い名前になる選択の列・置き換えても値が変わらないセルは飛ばし、「4 件を置換、1 件は置換できないため飛ばしました」のように数を出します(飛ばした当たりは同じ印のまま残ります。1 件ずつの置換は飛ばした理由を出します)。
  - 「選んだ範囲だけ」: チェックを入れた時点の選択(2 つ以上のセル)の中だけを探して置き換えます(件数・印・↑↓ も範囲の中だけ)。範囲を選んでから探す文字を打った後(当たりへ移って選択が 1 セルになった後)でも、打つ前の範囲を使います。範囲は行で覚え(置き換えた行が絞り込みから外れても、範囲の外の行は入らない)、薄い色(公開の CSS `.ssg-find-scope-overlay`)で見え、並べ替え・絞り込み・列などで見え方を変えると外れます。
  - 読み取り専用の表(`readOnly`・`onRowsChange` が無い)では置換の段を出さず、`serverSide` の表では使えません(開発時に警告)。
  - ハンドル: `openFind` が `{ query?, replace? }`(型 `GridFindOpenOptions`)も受け、`replaceNext(text)` / `replaceAll(text)`(戻り値 `GridFindReplaceResult` = `{ replaced, skipped }`。`replaceAll` は Promise)を足しました。
  - 文言のキー 20 個(`findReplaceShow` / `findReplaceHide` / `findReplaceToggleHint` / `findReplacePlaceholder` / `findReplaceInput` / `findReplace` / `findReplaceHint` / `findReplaceAll` / `findInSelection` / `findReplacing` / `findReplaced` / `findReplacedSkipped` / `findReplaceNothing` / `findReplaceCellSkipped` / `findReplaceCellUnsupported` / `findReplaceCellNotOption` / `findReplaceCellInvalid` / `findReplaceCellUnchanged` / `findInSelectionNeedsRange` / `findReplaceInterrupted`。英語の `localeTextEn` にも)。
  - `/lite` の機能の部品 `findReplaceFeature`(`findFeature` も要ります。Solid 版は本体の入口から。`standardFeatures` には入れていません)。無い構成では `find={{ replace: true }}` でも検索だけです(開発時に警告)。core の `GridCoreFeatures.findReplace`。
- 書式つきのコピー。`copyFormat="rich"` で、コピー(`Ctrl/Cmd+C`)と切り取り(`Ctrl/Cmd+X`)が TSV(text/plain)と一緒に罫線・寄せ・色の付いた表(text/html)もクリップボードへ書きます(既定 `'text'` は今までどおり TSV だけ)。Excel・Google スプレッドシート・Word・Gmail・Outlook に貼ると表の形になり、このグリッドへの貼り付けは今までどおり TSV を読みます。ガイドは[書式つきのコピー](https://spreadsheet-grid.dev/docs/guides/rich-copy)。
  - 行と列は文字のコピーと同じ(合成列なし・`isRowExportable`)。表のセルは画面と同じ文字(`valueFormatter` / エディタの種類で決まる文字)で、すべてのセルに罫線、見出しは太字で地の色、寄せは列の `align`。色は状態チップ(`conditionalFormat.chips`)とカラースケール(`colorScale`)だけを、コピーした時点の色(`#rrggbb`)で背景と文字の両方に書きます(表の地と文字の色は書かない)。表がダークのときもライトのときの色です。データバーと `renderCell` の列は文字だけ。数値・日付・時刻・日時・チェックボックス以外の列は、Excel が数や日付に読み替えないよう「文字列」の書式で書きます。
  - 20,000 セルを超える範囲は TSV だけ書きます。`navigator.clipboard.write`(`ClipboardItem`)が無いブラウザ(Firefox 126 まで)は `copy` イベントで書き、どちらも書けなければ TSV だけ(今までどおり)。
  - `copyHeaders`: コピーの先頭に列の名前の行を入れます(列のグループ `columnGroups` があればその段も。`copyFormat="text"` でも効きます)。切り取りと 1 セルだけのコピーには入れず、このグリッドでコピーした見出しつきの文字をそのままこのグリッドへ貼ったときは、見出しの行を飛ばします(点線が消えた後も)。
  - `/lite` の機能の部品 `richCopyFeature`(Solid 版は本体の入口から。`standardFeatures` には入れていません)。無い構成では `copyFormat="rich"` は TSV だけで、開発時に 1 回警告します。`copyHeaders` は本体にあります。

### 修正

- セルを編集している間に、外で同じセルの値が変わった(`applyRows`・親の `rows` の差し替え・すべて置換)とき、エディタで何も変えずに確定すると、開いたときの値で書き戻していました(外の変更が消えていた)。開いたときの値のまま確定したときは書かず、外の値を残します。打ち直した値は今までどおり書きます。
- 検索バー(`find`)のボタン(↑ ↓ ×)にフォーカスがあるときの `Esc` で検索バーが閉じませんでした。入力欄と同じく検索バーを閉じます(置換の段の「選んだ範囲だけ」のチェックボックスとボタンも同じ)。
- 検索バー(`find`)を開いたままグリッドへ戻った後の `Ctrl/Cmd+F`・`openFind()` で、検索の欄へフォーカスが戻りませんでした(キーは横取りして何も起きなかった)。開いたままでも検索の欄へフォーカスを移します。
- 外したグリッドのハンドル(変数に残したもの)の `commitNewRow()` が `false` ではなく `undefined` を返していました(1.10.0 から)。

## 1.11.0 — 2026-12-03

### 追加

- 行ごとのエディタ。列の `editorForRow: (row) => GridColumnEditor | undefined` で、同じ列でも行ごとにエディタを変えられます(項目の種類ごとに値の型が違う設定値の表など)。返したエディタが `editor` に勝ち、`undefined` を返した行は `editor` です。開くエディタ・既定パーサ(確定・貼り付け・`Delete`)・number の組み込みの検査・チェックボックスのセルの描画と `Space`・`imeDirectInput`・select の `clipboard: 'label'`・フィルハンドルの既定・検索の対象・`Ctrl+;` を行のエディタで決めます。フィルハンドル・`Ctrl+D` / `Ctrl+R`・一括入力(`Ctrl+Enter`)で、写す元と写す先の行のエディタの種類が違うとき(数値の行の値をチェックボックスの行へ など)は、貼り付けと同じく文字にしてから写す先の行のパーサで読みます。行の無い所(列フィルターの `filterType: 'auto'` の推定など)は `editor` を使います。関数は描く途中で呼ばれるので純粋で軽くしてください。編集の間に外から行が変わってエディタの種類が替わったら、編集を取り消します。`editor` の型は今までと同じです(関数は入らないので、`column.editor?.type` を読むコードはそのまま通ります。行ごとのエディタも見たいときは `column.editorForRow?.(row) ?? column.editor`)。
- 時刻・日時のエディタと、日付のカレンダー。`editor: { type: 'time' }`(値は `'HH:mm'`)/ `{ type: 'datetime' }`(値は `'YYYY-MM-DDTHH:mm'`。タイムゾーンなし・秒なし)/ `{ type: 'date', picker: 'calendar' }`。どれもセルがそのまま文字の入力欄になり、`930`・`9時30分`・`3pm`・`12/5`・`1205`・`2026年12月5日`・全角の数字も読みます(年が無ければ今年)。date と datetime は下にグリッドの見た目のカレンダー(日を押すと date は確定、datetime は日付だけ変えて編集を続ける)、time は `picker: 'list'` で下に `step` 分(既定 15 分)ごとの時刻の一覧、datetime は `timeInput: true` でカレンダーの下に時刻の入力欄。`↑` / `↓` で 1 日 / `step` 分ずつ動き(`↑` が後。時刻の一覧では一覧の向きで `↓` が後)、読めない文字は「時刻で入力してください(例: 9:30)」などを出して編集を続けます。datetime の日付だけの文字は `defaultTime`(既定 `'00:00'`)、時刻だけの文字はセルの日付のその時刻です。タッチが主の端末では、値から開いたときブラウザの入力欄で開きます。React 版と Solid 版の両方です([ガイド](https://spreadsheet-grid.dev/docs/guides/date-time-editors))。
  - date の既定(`picker` 無し = `'native'`)は今までどおりブラウザの `<input type="date">` です。
  - 貼り付けと既定のパーサ: time は `9:30`・`09:30:00`(秒は 0 だけ)・`9:30 PM`・`9時30分`、datetime は日付と時刻を `T` か空白でつないだ文字(日付だけなら `defaultTime`)を読み、読めない文字はそのまま入れます(`strict: true` で印。数字だけの「930」とタイムゾーン付きの文字は読まない)。datetime のセル・コピー・CSV の文字は `'YYYY-MM-DD HH:mm'`(`valueFormatter` が無いとき)。
  - 列フィルターの `filterType: 'auto'` は、datetime の列が日付の値の一覧(`dateSet`)、time の列は値から決めます。`excelShortcuts` の `Ctrl+;` は datetime の列に今日の日付と `defaultTime` を書き、time の列には書きません。フィルハンドルで引くと、時刻は 1 時間ずつ(2 つ以上なら分の間隔で)、日時は 1 日ずつ続きます。グローバルフィルターは datetime の列の画面の文字(`2026-12-05 09:30`)でも当たります。
  - 文言のキー `enterTime` / `enterDateTime` / `dateEditorCalendar` / `timeEditorList` / `dateTimeEditorTime`(英語の `localeTextEn` にも)。カレンダーの部品は開いたときに読み込みます(`preloadGridPopups()` でも先に読む)。
  - `/lite` の機能の部品 `dateTimeEditorsFeature`(Solid 版は本体の入口から。`standardFeatures` には入れていません)。無い構成では time / datetime は文字の入力欄、`picker: 'calendar'` の date はブラウザの日付の入力欄で開きます(開発時に警告)。
- 複数選択。select エディタの `multiple: true` で、1 つのセルに候補をいくつでも選べます(担当者・タグ・スキルなど)。値は候補の `value` の配列(`string[]`。何も選んでいなければ `[]`、`null` / `undefined` は `[]` と同じ)で、並びは候補の並びにそろえます。セルは選んだ候補の名前のチップ(切れるときはポインタを乗せると全部の名前)、エディタは下に候補の一覧(チェックつき)で、`Space` で印を付け外し、`Enter` で確定、`Escape` で取り消し、候補を押すと印が切り替わるだけ(確定しない)、フォーカスが外れたら確定します。`search: true` / `loadOptions` の列は打って絞れます(打った直後の `Space` は文字、`↑` / `↓` の後は印。文字を打ってあるときの `Enter` はハイライトの候補を足して打った文字を消し、もう一度 `Enter` で確定)。React 版と Solid 版の両方です([ガイド](https://spreadsheet-grid.dev/docs/guides/multi-select))。
  - コピー・CSV・エクスポートの文字は値を「、」(英語の `localeTextEn` は「, 」。文言のキー `multiSelectSeparator`)でつなぎ、貼り付けた文字は区切りで分けて候補の名前か値に当てます。値の一覧の列フィルターは、選んだ値のどれかを含む行を残し、文字の条件(含む / 等しい など)は値ごとの名前と値で比べます。セル内検索は名前に(値どうしの区切りには当たりません)、グローバルフィルターは名前と値に当たります。並べ替えは候補の順に並べた名前をつないだ文字で比べ(何も選んでいない行は末尾)、`rowGroup` は値の集まりで分けます(並びの違う配列も同じグループ)。固定行(`pinnedTopRows` / `pinnedBottomRows`)のセルもチップで描きます。フィルハンドル・`Ctrl+D`・一括入力では行ごとに別の配列を書きます。何も変えない確定は書かず、変更の追跡と変更のハイライトは中身で比べます。
  - この版では `allowFreeText`・`fillRow`・選べる数の上限・値ごとの行のグループ化は使えません(書くと開発時に警告。`rowGroup` は値の組み合わせごとのグループ)。
  - 公開の CSS `.ssg-multi-select-chips` / `.ssg-multi-select-chip`・トークン `--ssg-multi-select-chip-bg` / `--ssg-multi-select-chip-text`(テーマでは今のセルの色から決まります)、文言のキー `multiSelectSeparator` / `multiSelectHint` / `multiSelectSearchHint` / `multiSelectLoading` / `multiSelectFailed` / `multiSelectNoMatch`(英語にも)。
  - `/lite` の機能の部品 `multiSelectFeature`(Solid 版は本体の入口から。`standardFeatures` には入れていません)。無い構成ではエディタは文字の入力欄、セルは名前をつないだ文字です(開発時に警告)。値の形・コピー・貼り付け・フィルターは本体にあります。

### 修正

- 表の右の余白(最後の列の右)を押した後に、セルを押して `Ctrl+V` を押しても貼り付けられませんでした。ブラウザが文書のキャレットを最後の列の見出しのボタン(列メニュー)に残すため、貼り付けをそのボタンからのものとして無視していました。貼り付けを無視するかはフォーカスのある要素で決めます(前の版から)。
- `installJsdomLayoutStubs()` を使った jsdom のテストで、select エディタの候補の一覧が `visibility: hidden` のままになり、`getByRole('listbox')` で取れませんでした(1.7.0 から)。すべての要素が同じ矩形のときは、エディタが見えている範囲から外れたとみなさないようにしました。
- ハイコントラスト(`forced-colors`)で、列フィルターの日付のカレンダーの選んだ日・今日・月の外の日が太字だけで見分けにくかったのを、システムの強調色・枠・薄い文字の色で描くようにしました。
- ツリーデータの木の列で、メモや入力エラーのあるセルの名前の上にポインタを乗せても、その文言のツールチップが出ませんでした(名前が切れていないとき。名前の外の余白では出ていた。1.9.0 から)。

## 1.10.0 — 2026-12-02

### 追加

- 入力行。`newRow` を付けると、表の最後に空の入力行(行番号は「＊」)を出し、そこに打つと行が増えます(Excel のテーブル・Airtable の最後の行と同じ)。入力行で編集を始めたときに `createRow` を 1 回呼んで行を作り、値を書くと下書き(行番号は「✎」)になって、下書きのエディタの `Enter`・最後の列の `Tab`・アクティブセルがほかの行へ移る・フォーカスがグリッドの外へ出る のどれかで `rows` の末尾へ 1 行足します(`onRowsChange` 1 回・元に戻す 1 回。下書きの間は `onRowsChange` を呼ばず、履歴にも積みません)。編集していない入力行の `Escape` は下書きを捨てます。clientSide(`rows` + `onRowsChange`)で `createRow` と `rowKeyGetter` があり `readOnly` でないときだけ出ます(足りないとき・serverSide・行のグループ化の間は出さず、開発時に警告)。React 版と Solid 版の両方です([ガイド](https://spreadsheet-grid.dev/docs/guides/new-row))。
  - 入力行は件数・選択範囲の集計・合計行・コピー・検索・エクスポート・範囲の選択・全選択・行のチェックボックス・フィルハンドル・行ドラッグに入りません(入力行に置けるのはアクティブセルだけ)。並べ替えと絞り込みの間もいつも最後の行で、足した行はふつうの行として並べ替えの順に並びます。
  - 入力行から貼り付けると、貼った行の数だけすぐ行になります(末尾より下へはみ出した貼り付けと同じ)。最後の列の `Tab` は、空の入力行ではグリッドの外へ出ます。
  - 下書きの変化は `newRow={{ onDraftChange }}`(下書きの行か `null` を描いた後に。下書きは未保存の件数に入らないので、保存ボタンを押せるようにする・ページを離れる前に確かめるのに使う)。
  - 空の入力行の文字は `newRow={{ placeholder }}`(文字は最初の編集できる列だけ、関数は列ごと、`''` で出さない。既定は文言 `newRowPlaceholder` の「ここに入力して行を追加」)。値を書く前の空の入力行では `renderCell` / `cellClassName` / `cellNote` / `getRowClassName` / `validate` / 条件付き書式を呼びません。
  - ハンドルの `focusNewRow()`(入力行の最初の編集できるセルへ移って見える所へスクロールし、フォーカスをグリッドへ。移れたら `true`)と `commitNewRow()`(下書きがあれば、入力行のエディタの打ちかけも含めて今すぐ行にする。保存の前に呼ぶ。行にしたら `true`)。
  - `excelShortcuts` の `Ctrl+D` / `Ctrl+R` / `Ctrl+;` は入力行でも効き、下書きに書きます(`Ctrl+D` は最後のデータの行から写す)。
  - 公開の CSS: `.ssg-body-row--new` と `[data-ssg-new-row]`(`"empty"` / `"draft"`)/ `.ssg-row-header-cell--new` / `.ssg-new-row-placeholder`。
  - 型 `GridNewRowOptions`、文言のキー `newRowPlaceholder` / `newRowHeader` / `newRowDraftHeader`(英語の `localeTextEn` にも)、`/lite` の機能の部品 `newRowFeature`(Solid 版は本体の入口から。`standardFeatures` には入れていません)。core は `GridCoreFeatures` に `newRow`(`fullCoreFeatures` に含む)。
- 変更の追跡で行の追加と削除も追う `trackChanges={{ rows: true }}`。入力行で足した行・末尾より下へはみ出した貼り付けで足した行・ハンドルの `applyRows` で足した行と消した行(とその元に戻す / やり直す)を数えます。外から `rows` を差し替えて増えた行と減った行は数えません。`trackChanges` の `true` の表の動きと `getChanges()` の形は変わりません([ガイド](https://spreadsheet-grid.dev/docs/guides/change-tracking#行の追加と削除も追う))。
  - `getChanges()` に `added`(足した行。`{ rowKey, row }`)/ `removed`(消した行。消す前の保存済みの値の行)/ `addedCount` / `removedCount`、`onChangesChange` と `slotContext.unsavedChanges` に `addedCount` / `removedCount`。既定の下部バーは「未保存 2 行・3 セル・追加 1 行・削除 1 行」(セルが無ければ「未保存 追加 1 行」)。足した行のセルは未保存のセルに数えません(行ごと「追加」)。
  - 足した行は行番号の左に縦の線(色は `--ssg-unsaved-indicator`)、行番号の読み上げの説明は「追加した行(未保存)」。
  - `markChangesSaved(changes)` は送った `added` / `removed` も保存済みにし、`revertChanges()` は足した行を消して消した行を元の場所へ戻します(1 回の変更)。`applyRows(next, { asSaved: true })` は、届いた行に無い足した行(まだ保存していない行)と、届いた行にある消した行(まだ消したまま)を残します。
  - 公開の CSS `.ssg-body-row--added` / `.ssg-row-header-cell--added`、型 `GridTrackChangesOptions` / `GridAddedRow` / `GridRemovedRow`(`GridChanges` / `GridChangesSummary` / `GridChangesSavedTarget` に省略可の項目)、文言のキー `unsavedAddedRows` / `unsavedRemovedRows` / `unsavedRowChanges` / `unsavedSeparator` / `unsavedAddedRow`(英語の表にも)。
- Excel と同じキー `excelShortcuts`。`Ctrl` / `⌘+X` の切り取りは既定で効きます(今までは何も起きなかったキー): 選んだ範囲をコピーして点線で囲み、このグリッドへ同じ文字を貼ったときに貼り付けと一緒に元のセルを空にします(1 回の変更・元に戻す 1 回。間に元のセルの値が変わっていたら、ふつうの貼り付けにして消しません)。`excelShortcuts` に書いた表だけで、`Ctrl+D`(下へコピー)/ `Ctrl+R`(右へコピー)/ エディタの `Ctrl` / `⌘+Enter`(選んだ範囲すべてへ同じ値)/ `Ctrl+;`(今日の日付)/ `Shift+Space`(行を選ぶ)/ `Ctrl+Space`(列を選ぶ。Mac も `Ctrl`)も効きます。`true` で 7 つすべて、`false` で切り取りも止め、オブジェクトは書かなかったキーが効いて `false` を書いたキーだけ外します(`{ fillDown: false }`)。書き込みは貼り付けと同じ規則(編集できないセル・reject・変わらない値は飛ばす。1 回のキー = 1 回の `onRowsChange` / `updateRows`)。React 版と Solid 版の両方です([ガイド](https://spreadsheet-grid.dev/docs/guides/keyboard#excel-のキーexcelshortcuts))。
  - 1.9 までに自分で `Ctrl+X` / `Ctrl+D` などを処理していた表は、グリッドと自分の処理の両方が動きます。グリッドが受けたキーは `event.defaultPrevented` が `true` なので、それを見て止めるか、自分の処理を外してください(切り取りだけ止めるなら `excelShortcuts={{ cut: false }}`)。
  - 切り取りの点線は `showCopyRange={false}` でも、`/lite` で `motionExtrasFeature` を入れていなくても出ます(コピーの点線は今までどおり)。
  - 型 `GridExcelShortcutsOptions`、`/lite` の機能の部品 `excelShortcutsFeature`(切り取りは本体。Solid 版は本体の入口から。`standardFeatures` には入れていません)。core は `GridCoreFeatures` に `excelShortcuts`(`fullCoreFeatures` に含む)。

### 修正

- 変更の追跡(`trackChanges`)の `applyRows(next, { asSaved: true })` で、渡した行のうち今の行と同じもの(`===`)をサーバーの値として扱わないようにしました。保存の応答で返った行だけを今の行に重ねて渡す(`applyRows((prev) => prev.map(...), { asSaved: true })`)と、保存を待つ間に直したセルまで保存済みになり、未保存の印が消えて `getChanges()` から漏れていました(1.8.0 から)。

## 1.9.0 — 2026-12-02

### 追加

- ツリーデータ。`treeData={{ getParentKey, column }}` で、平らな `rows` を `getParentKey(row)` が返す親の行のキー(`rowKeyGetter` の値)で木にし、開閉できる階層の表にします。`column` の列のセルを深さぶん字下げして開閉の印を出し、印・木の列のセルの `Alt+Shift+↓` / `Alt+Shift+↑`(Mac は `Option`)・ハンドルで開閉します。最初に開く深さは `defaultOpenDepth`(既定 `'all'`)。親のキーが `rows` に無い行と循環する行は一番上に置きます(開発時に警告)。clientSide で `rowKeyGetter` があるときだけ効き、`rowGroup` / `labelRow` / `enableRowDrag` とは一緒に使えません(ツリーデータが勝ち、開発時に警告)。React 版と Solid 版の両方です([ガイド](https://spreadsheet-grid.dev/docs/guides/tree-data))。
  - 親の行の値: 既定は親も自分の値で、`aggFunc` を書いた列だけ、子を持つ行のセルに下にある末端の行の集計を出します(行グルーピングと同じ集計と書式。そのセルは読み取り専用で、コピーとエクスポートは集計値。木の列は `aggFunc` を書いても自分の値)。合計行(`totalRow`)は末端の行だけを集計します。
  - 並べ替えは同じ親の下のきょうだいの中で(集計のある列では子を持つ行を集計値で比べる)、列フィルターと全体フィルターは当たった行とその下の行すべてを当たった行として出し、そこまでの親も出します(部の名前で探すとその部の課もすべて出る = AG Grid の既定と同じ。当たっていない親は薄い文字 = 行に `.ssg-body-row--tree-unmatched`。件数と親の集計は当たった行だけ。絞り込みを外すと絞り込む前の開閉に戻る)。行選択の全選択は当たった行の全部(閉じた中の行も入れる)です。
  - 開閉の後もアクティブセルと選択は行に付いていき、閉じて隠れた行にあったものは閉じた親へ移ります。セル内検索(`find`)は閉じた中の行にも当たり、その結果へ移るときに親を開きます。木の列のセルの編集の入力欄は字下げと印の右から、列幅の自動調整は字下げと印の幅を足します。
  - ハンドルの `setTreeRowOpen(rowKey, open)` / `expandAllTreeRows()` / `collapseAllTreeRows()` / `revealRow(rowKey, { columnKey? })`(閉じた親を開いてその行までスクロール。`columnKey` でそのセルも選ぶ)、開閉の通知 `onTreeRowOpenChange({ rowKey, open })`、状態の `closedTreeRows`(`getState` / `applyState` / `initialState`。開閉でも `onStateChange` を呼びます)。
  - `renderCell` の `ctx.tree`(`{ level, hasChildren, open, aggregate, setOpen }`)と `cellClassName` / `cellNote` の `ctx.tree`(`{ level, hasChildren, open, aggregate }` = 型 `CellTreeState`)。子を持つ行の集計のセルでは `aggregate` が `true` で `ctx.value` が集計値、セルに `.ssg-body-cell--tree-aggregate`(見た目は変えない目印)が付きます。
  - 変更の追跡(`trackChanges`)と一緒に使うと、閉じた親の中に未保存の行があるとき、その親の行番号にも未保存の点を出します(読み上げは「閉じた中に未保存の変更あり」= 文言のキー `unsavedInClosedTreeRow`)。
  - エクスポート: scope `'view'` は開閉に関わらず見せる行を親から順に出し、`getExportData` の `treeLevels` に行ごとの深さ、CSV の `treeIndent`(`true` で深さ 1 つに全角の空白 1 つ、文字列ならその文字)で木の列を字下げします。
  - 読み上げ: 表本体は `role="treegrid"`、行に `aria-level` / `aria-expanded` / `aria-setsize` / `aria-posinset`、開閉の印は「(行の名前)を開く / 閉じる」の名前のボタン(`Tab` の順番には入れない。名前の空の行は「行 3 を開く」)。ハイコントラスト(`forced-colors`)では当たっていない親の文字を `GrayText` に。
  - 公開の CSS: `.ssg-tree-cell` / `.ssg-tree-toggle` / `.ssg-body-row--tree-unmatched` / `.ssg-body-cell--tree-aggregate` / `[data-ssg-tree-level]`、トークン `--ssg-tree-indent`(既定 `16px`)/ `--ssg-tree-unmatched-text`(デザインシステムのテーマ `themes/*.css` ではテーマの控えめな文字を本文へ少し寄せた色)。
  - 開発時の警告: `column` が `columns` に無いとき、親のキーが行のキーと型だけ違う(数の `1` と文字列の `'1'`)とき。
  - 型 `GridTreeDataOptions` / `GridTreeRow` / `CellTreeContext` / `CellTreeState` / `TreeRowOpenChangeParams` / `GridRevealRowOptions`、文言のキー `expandTreeRow` / `collapseTreeRow` / `treeRowNumber` / `unsavedInClosedTreeRow`(英語の `localeTextEn` にも)、`/lite` の機能の部品 `treeDataFeature`(Solid 版は本体の入口から。`standardFeatures` には入れていません)。core は `GridCoreFeatures` に `treeData`(`fullCoreFeatures` に含む)。

### 修正

- 元に戻す / やり直す(`Ctrl+Z` / `Ctrl+Y`)の後のアクティブセルと選択を、行のキーで今の並びの行へ付け替えます。並べ替え・絞り込み・行グルーピングの開閉の後に戻すと、同じ番号の別の行を指していました。`activeCellFollows="row"` では別の行へ付いていっていました(1.8.0 から)。
- タッチの端末(`pointer: coarse`)で、行グループと展開行の開閉の印の押せる範囲を、見た目の大きさのまま上下左右に広げました(18px のままでした)。
- 外したグリッドのハンドルの開発時の警告の文の余計な空白を消しました。

## 1.8.0 — 2026-12-01

### 追加

- 変更の追跡。`trackChanges` を付けると、グリッドの上で直したセル(編集・貼り付け・`Delete` のクリア・フィルハンドル・チェックボックス・`renderCell` の `setValue`・元に戻す / やり直す・ハンドルの `applyRows`)を保存済みの値と比べ、違うセルの左上に三角、その行の行番号の左上に点、既定の下部バーに「未保存 2 行・3 セル」を出します。元の値へ打ち直したセルは印が消えます。セルのツールチップと読み上げの説明は「未保存(変更前: 120)」(変更前の値は `valueFormatter` を通した文字)、行番号の読み上げの説明は「未保存の変更あり」です。clientSide(`rows` + `onRowsChange`)で `rowKeyGetter` があるときだけ効き、serverSide と `rowKeyGetter` が無いときは何もせず開発時に警告します。追うのはセルの値の変更だけで、行の追加・削除と計算列(`getValue` だけの列)は数えません。`onRowsChange` で渡した `rows` を親が採らなかった変更は数えません。
  - 保存の応答の行・ほかの人の更新・取り直した行を取り込む `applyRows(next, { asSaved: true })`(`GridApplyRowsOptions.asSaved`)。渡した値が保存済みの値になり、直している途中のセルは今の値を残して未保存のまま(取り消すと渡した値へ戻る)、今の値が渡した値と同じセルは印が消えます。元に戻すの履歴には積まず、今の履歴も消しません。
  - 親の `setRows` で `rows` を差し替えても保存済みの値は変えません(未保存の行の直していない列は外の値がそのまま見え、直した列は保存済みの値と比べ続ける)。`applyRows(next, { undoable: false })`(`asSaved` なし)も外からの差し替えとして扱います。
  - ハンドルの `getChanges()`(未保存のセルがある行だけの `{ rows, rowCount, cellCount }`。行ごとに `rowKey` / `row`(今の行)/ `original`(未保存の列を保存済みの値に戻した行)/ `columnKeys`)、`markChangesSaved(target?)`(省略ですべて、行のキーの配列でその行、`getChanges()` の結果で送った値だけ = 保存を待つ間に直したセルは未保存のまま。行を絞った一覧や、`row` をサーバーの行にした一覧(その値を保存済みの値にする)も渡せる)、`revertChanges(rowKeys?)`(保存済みの値へ戻す。1 回の変更として元に戻すの履歴に積み、`onRowsChange` は 1 回)。
  - 未保存の行とセルの数が変わったときの `onChangesChange({ rowCount, cellCount })`(グリッドを外したときは 0 件)、右クリックメニューの `params.revertItems`(「このセルの変更を取り消す」「この行の変更を取り消す」「選択範囲の変更を取り消す」。対象に未保存のセルがあるときだけ入り、`readOnly` の間は空。使うときは `getContextMenuItems` が返す配列に入れる)、自前のバーの `slotContext.unsavedChanges`。
  - 公開の CSS: `.ssg-body-cell--unsaved` / `.ssg-unsaved-mark` / `.ssg-body-row--unsaved` / `.ssg-row-header-cell--unsaved` / `.ssg-bar-chip--unsaved`、トークン `--ssg-unsaved-indicator`(既定はアクセント色)。Windows のハイコントラストでも印はシステムの強調の色で出ます。
  - 型 `GridChanges` / `GridChangedRow` / `GridChangesSummary` / `GridChangesSavedTarget`、文言のキー `unsavedChanges` / `unsavedCell` / `unsavedEmptyValue` / `unsavedChecked` / `unsavedUnchecked` / `unsavedRow` / `revertCellChanges` / `revertRowChanges` / `revertSelectionChanges`(英語の表 `localeTextEn` にも)。
  - `/lite` の機能の部品 `changeTrackingFeature`(`standardFeatures` には入れていません)。core は `GridCoreFeatures` に `changeTracking`(`fullCoreFeatures` に含む)。

### 修正

- 空(`null`)の選択(select)の列のセルで `Delete` を押すと `''` が書かれ、`onRowsChange` が呼ばれて元に戻すの履歴に積まれていました。空(`null` / 未設定 / `''`)のセルは書きません(serverSide の書き戻しも同じ)。
- 左右に固定した列の入力エラーのセルで、横に流した中央の列の文字が半透明の背景から透けていました。エラーの色はセルの背景の上に重ねます。
- 列の多い行への貼り付け・フィルハンドル・`Delete` のクリアが、書くセルごとに行全体を写していて遅かったのを、行ごとに 1 回だけ写すようにしました(200 列 × 5,000 行の表で 10 万セルを埋める 約 1.5 秒 → 約 0.4 秒。手元の計測)。
- `themes/mantine.css` を Mantine 8 で使うと、serverSide の保存できた印の色(`--ssg-save-ok`)が空になっていました(Mantine 8 に無い `--mantine-color-success` を読んでいた)。無いときは Mantine 9 と同じ teal-8 を使います。

## 1.7.0 — 2026-12-01

### 追加

- 検索できる選択エディタ。select エディタの `search: true` で、セルがそのまま入力欄になり、打った文字で下の候補の一覧を絞り込みます。探すのは候補の `label` / `description` / `searchText` / `value` で、全角と半角・大文字と小文字・ひらがなとカタカナ・空白を区別しません(「ﾎﾞﾙﾄ」「ぼると」「ボルト」は同じ)。打った文字と同じ候補を一番上、先頭が一致する候補をその下、途中が一致する候補をさらに下に並べ、一致した所を太字にします(長音の「ー」とハイフン・ダッシュの類も同じとみなすので、IME をオンのまま打った「BLTーS」でも品番の「BLT-S」に当たります)。一覧は見えている分だけ描くので、候補が数千件でも重くなりません。ダブルクリック / `Enter` / `F2` では今の値の名前を全部選んだ状態で開き、印字キーと IME の確定(`imeDirectInput`)ではその文字で絞った一覧から開きます。`search` の無い列は今までどおりです。React 版と Solid 版の両方です([ガイド](https://spreadsheet-grid.dev/docs/guides/select-search))。
  - 候補に無い文字も入れられる `allowFreeText`(打っている間はハイライトを付けず `↓` で候補へ入る。合う候補が無い文字では一覧を出さない。`Enter` / `Tab` とフォーカスが外れたときは打った文字を書き、全部消せば空を書く)。
  - 候補をサーバーから取る `loadOptions({ query, row, rowKey, column, signal })`(開いたときに 1 回、打つたびに約 200ms 待ってから。前の要求は `signal` で中断し、古い応答は捨てる)。読み込み中・失敗と再試行(`Enter` でも取り直す)・一致なしの知らせを一覧に出します。読み込み中の `Enter` / `Tab` は届いた一覧の 1 件目で確定し、その間に続けて打った文字は動いた先のセルの打ち始めになります(速い入力で文字を落としません)。
  - 候補を選んだときにほかの項目も同じ 1 回の編集で書く `fillRow(option, { row, rowKey })`(品番を選ぶと品名と単価も入る。`onRowsChange` は 1 回、serverSide は `updateRows` 1 回、元に戻すも 1 回。読み取り専用の列の項目も書き、`validationMode: 'reject'` の検査に通らない値と今の行と同じ値は書かない)。検索の無い select の列でも使えます。
  - 名前や補足が切れている候補は、ポインタを乗せると全文を `title` で出します。
  - 候補の `description`(一覧で右に薄く出す補足)/ `searchText`(探すときだけ使う文字。読みや別名)/ `data`(`fillRow` で使う好きな値)、型 `GridSelectLoadOptionsParams` / `GridSelectFillRowContext`、文言のキー `selectSearchLoading` / `selectSearchFailed` / `selectSearchNoMatch`(英語の `localeTextEn` にも)、`/lite` の機能の部品 `selectSearchFeature`(Solid 版は本体の入口から)。
  - 読み上げ: 入力欄は `role="combobox"` + `aria-autocomplete="list"`、候補は `aria-setsize` / `aria-posinset` で全体の数と位置を伝えます。

### 修正

- select エディタの一覧が止まったマウスの下に開いたとき、マウスの下の候補がハイライトされ、そのまま `Enter` を押すとその候補が書かれていたのを直しました(`F2` → `Enter` で値が変わっていた。一覧をホイールでスクロールしたときも同じ)。ポインタを動かして乗せた候補だけをハイライトします。
- select エディタの列でフィルハンドルを上下へ引くと、値の末尾の数字を連続データとして進め、別の候補(別の得意先)や候補に無いコードを書いていたのを直しました。select の列の既定は元の値のコピーです(`Ctrl` / `⌘` を押しながら引くか、埋めたあとのボタンで連続データにできます)。
- select エディタの `clipboard: 'label'` の列で、label の重なる候補(`description` だけが違う候補など)をコピーして貼り直すと、同じ label の最初の候補の値に変わっていたのを直しました。貼った文字が今の値の label と同じなら今の値のままにします(ほかのセルへ貼ると、これまでどおり同じ label の最初の候補になります)。
- select エディタを開いたまま表をスクロールして編集中のセルが見えなくなると、候補の一覧だけが列見出しやページのボタンの上に浮いていたのを直しました。セルが見えている範囲から外れている間は一覧を隠します。
- Windows のハイコントラスト(強制カラー)で、select エディタの一覧のハイライトした候補がほかの候補と見分けられなかったのを直しました(システムの選択の色で出します)。

## 1.6.0 — 2026-11-29

### 追加

- 列のグループ(多段の列見出し)`columnGroups`。列見出しの上に、いくつかの列をまとめた見出しの段を足します。グループは列の `key` で書き、`columns` はそのまま使えます。段の数は一番深いグループで決まり、グループに入らない列・浅いグループの列・グリッドが足す列(行番号など)の見出しは上の段まで伸びます。左右の固定列の境目をまたぐグループはペインごとに分けて名前を出し、横にスクロールしても名前は見えている所に留まります(グループの `headerAlign` で中央 / 右にも寄せられます)。グループの見出しを押すと中の列をまとめて選び(`Shift` で広げる)、右端を引くと中の列の幅を今の比のまま変えます。列を動かせるのは同じグループの中だけになり、グループの見出しの掴み手でグループごと動かせます(`onColumnsChange` を渡したとき)。React 版と Solid 版の両方です([ガイド](https://spreadsheet-grid.dev/docs/guides/column-groups))。
  - 開閉できるグループ `collapsible`(`true` か、閉じても見せる列を書く `{ keep: [...] }`)、ハンドルの `setColumnGroupOpen(groupKey, open)`、開閉の通知 `onColumnGroupOpenChange`、状態の `closedColumnGroups`(`getState` / `applyState` / `initialState`。開閉でも `onStateChange` を呼びます)。列メニュー(`Alt+↓`)の一番上にもその列のグループの「… を閉じる」/「… を開く」を出すので、キーボードだけでも開閉できます。開閉してもアクティブセルと選択は列に付いていきます。
  - 同じ名前の列が並ぶ表では、並べ替えとフィルターのパネル・フィルターのチップ・上部バーの並べ替えの文・フィルターのポップオーバーの見出しで、見分けられるところまでグループの名前を前に付けます(「Q1 › 差」)。
  - 段 1 つの高さ `columnGroupHeaderHeight`(既定は `headerHeight`)、グループの `className` / `renderHeader`。
  - ツールパネルの「列」タブはグループごとにまとめて並べ、グループごとにまとめて表示 / 非表示にできます(列のつまみで動かせるのは同じグループの中だけ)。
  - エクスポートの `includeColumnGroups`(`exportCsv` は見出しの行の前に段ごとに 1 行、`getExportData` は `columnGroups` に段ごとの `{ key, title, start, span }`)。
  - 読み上げ: 段ごとに `role="row"`、グループの見出しは `role="columnheader"` + `aria-colspan`、開閉のボタンは `aria-expanded`。列のグループがある表では、列見出しの行とデータ行の `aria-rowindex` が段の数だけ後ろになります。
  - 文言のキー `expandColumnGroup` / `collapseColumnGroup` / `dragColumnGroup` / `columnsToggleGroup` / `columnsDragWithinGroup`(英語の `localeTextEn` にも)、公開の CSS のクラス `.ssg-col-group-cell`(閉じているグループは `--closed`、寄せは `--align-center` / `--align-right`)と属性 `data-ssg-col-group`、型 `GridColumnGroup` / `ColumnGroupHeaderRenderContext` / `ColumnGroupOpenChangeParams`、`/lite` の機能の部品 `columnGroupsFeature`(Solid 版は本体の入口から)。

## 1.5.1 — 2026-11-28

### 変更

- 約 200 列の表で横に大きく飛ぶときの JavaScript の時間を約 2 割短くしました(本番ビルドの Chromium で 1 回あたり約 19 → 15ms。Solid 版も同じぶん短くなります)。行が現れたときのフェードインのための DOM の見張りが、横のスクロールで入れ替わるセルの記録を 1 つずつ調べていたのをやめました。見た目と動きは変わりません。

### 修正

- Firefox で、行の多い表(行の高さ 36px で約 25 万行より多い)を下の方までスクロールすると、列見出しの行が上へ流れて消えていたのを直しました(Firefox 159 / 161 で確認)。Firefox は `position: sticky` の要素を約 895 万 px より先へ追わないので、Firefox だけ、縦のスクロールを縮めて写し始める高さを 15,000,000px から 8,000,000px に下げました(行の高さ 36px なら約 22 万行から)。Chrome と Safari は変わりません。Firefox で約 22 万〜41 万行の表は、これまでの 41 万行より多い表と同じく、ホイールで進む行が増え、展開行(`detailRow`)とラベル行の高さの指定(`labelRow` の `height`)は使えなくなります([大量データ](https://spreadsheet-grid.dev/docs/guides/large-data))。

## 1.5.0 — 2026-11-23

### 追加

- サーバーサイドの行モデル(`dataSource`)の取り直しの間の見せ方 `serverSideRefetch`(`'skeleton'` / `'keep'`。既定 `'skeleton'` = これまでどおり)。`'keep'` にすると、並べ替え・絞り込み・`refreshServerSide()` / `serverSideRefreshToken` の後、新しい行が届くまで前の行を薄くして見せ続け、列見出しの下に流れる線を出します。見えている範囲の新しい行がそろったら一度に差し替えます(一部だけ新しい行が混ざりません)。前の行を見せている間は編集・貼り付け・削除・フィルハンドルをせず、表に `aria-busy="true"` を付けます。公開の契約にクラス `.ssg-root--refetching` / `.ssg-refetch-bar` とトークン `--ssg-refetch-row-opacity` / `--ssg-refetch-bar` / `--ssg-refetch-bar-track` を足しました([サーバーサイド行モデル](https://spreadsheet-grid.dev/docs/guides/ssrm))。

### 修正

- 行のドラッグ中に、表の端へ寄せたときのスクロールで掴んだ行が描く範囲から出て戻ると、掴んだ行の淡い表示(`data-ssg-row-dragging`)が消えていたのを直しました。

## 1.4.1 — 2026-11-23

### 修正

- custom エディタを開いたまま、グリッドの中の別のセル・行番号・列見出し・見出しの角・行の掴み手・展開トグル・表の余白を押したとき(タッチのタップも)、グリッドが編集を終えてエディタを閉じるようにしました(動きが変わる修正です)。これまでは入力欄の `onBlur` で `ctx.commit` / `ctx.cancel` を呼ばないエディタが開いたまま残り、別のセルをダブルクリックするまで矢印・文字・`Escape` などのキー操作が効きませんでした。`onBlur` で `ctx.commit(value)` を呼ぶエディタ(ドキュメントの書き方)は今までどおりその値を編集していたセルに書き、呼ばないエディタは打ちかけを書かずに閉じます(開いたまま残って押し直せば確定できた、ということは無くなります)。編集していたセルの中の、エディタの部品が覆っていない所を押したときは閉じません。`onBlur` でサーバーの検査を待ってから `ctx.commit` を呼ぶエディタは、エディタが閉じた後に届いた値を編集していたセルに書きます(行のキーで探すので、その間に並びが変わってもその行へ)。書けない行・グリッドを外した後・同じセルをまた編集している間は書かずに `{ status: 'noop' }` を、検査で reject する値は書かずに `{ status: 'rejected' }` を返します(エディタはもう閉じているので、知らせるなら利用側で)。あわせて、こうして遅れて届いた確定が、押したセルからアクティブセルを編集していたセルへ戻していたのも直しました(アクティブセルは押したセルのまま)。

## 1.4.0 — 2026-11-23

### 変更

- Solid 版 `@ishibashi0112/spreadsheet-grid-solid` の版を React 版・core と揃えました(Solid 版は 0.1.2 の次が 1.4.0)。これからは 3 つを同じ版で出し、GitHub の Release も 1 つ(`vX.Y.Z`)にまとめます。Solid 版だけの変更は [Solid 版の変更履歴](./packages/solid/CHANGELOG.md)にあります([バージョンと互換性](https://spreadsheet-grid.dev/docs/versioning))。

## 1.3.0 — 2026-11-23

### 追加

- 列の `exportable`。`false` で、その列を CSV / TSV の書き出し(`exportCsv` / `downloadCsv`。scope `'selection'` も)と `getExportData` から外します。操作のボタンの列や、画面には出すが書き出したくない社内だけの ID の列に使います。範囲を選んだコピー(`Ctrl/Cmd+C`)には今までどおり出します(選んだとおりに写す)。これまでは行を外す `isRowExportable` しかなく、列は外せませんでした(ガイド「エクスポート」の「列の除外」)。

### 変更

- 展開行のトグル(▸ / ▾)の読み上げの名前に、どの行かを入れました(「行 7 の詳細を開く」「行 7 の詳細を閉じる」、英語 `Show details for row 7`)。番号は行見出しと同じ(ラベル行は数えない)で、行のチェックボックスの「行 7 を選択」と同じ書き方です。これまではどの行も「詳細を開く」で、スクリーンリーダーの一覧でどの行のボタンか分かりませんでした。文言 `showDetails` / `hideDetails` は `{row}` を使え、型は `GridLocaleTextTemplate<{ row: number }>`(文字列か関数)になりました(`localeTextEn.showDetails` などを `string` として読んでいるコードは型エラーになるので、`typeof` で確かめてください)。テストで `getByLabelText('詳細を開く')` のように名前で探しているときは `getByRole('button', { name: /詳細を開く/ })` などに直すか、`localeText={{ showDetails: '詳細を開く', hideDetails: '詳細を閉じる' }}` で前の名前に戻せます。
- 条件付き書式のチップの文字の既定の色を濃くし、明るいテーマで 5 色とも背景との対比を 5:1 以上にしました(`--ssg-cf-good` `#15803d` → `#14703a`、`--ssg-cf-warning` `#b45309` → `#a14a0b`、`--ssg-cf-critical` `#dc2626` → `#b91c1c`)。「不良」(critical)が 3.95:1 で WCAG AA の 4.5:1 に届かず、axe の `color-contrast` に当たっていました。暗いテーマと背景の色は変わりません。前の色に戻すときはこの 3 つのトークンを書きます。

### 修正

- Shadow DOM(Web Components)の中のグリッドで、効かない操作がありました。ツールチップが出ない、`imeDirectInput` で変換を確定しても編集が始まらず打った文字が消える、列メニューと右クリックメニューの ↓ がいつも先頭へ・↑ がいつも末尾へ移る、ツールパネルを開いてもフォーカスが移らない(Escape で閉じるとフォーカスが外れる)、ポップアップが `document.body` の直下に出て見た目が付かない(Shadow root の中の CSS が届かない)、の 5 つです。Shadow root の中のイベントと、フォーカスのある要素を読めるように直し、`popupContainer` の既定(`'auto'`)は、グリッドを囲むダイアログが無ければ、Shadow root の直下でグリッドを包む要素の中に描くようにしました。使い方(CSS を Shadow root に入れる・グリッドを要素で包む・open の Shadow root を使う)と、ページの文字の大きさを受け継ぐこと、親のページから iframe の document へ描く形には対応しないことを、API リファレンスの「Shadow DOM の中のグリッド」に書きました。
- 範囲の選択が無いとき(`Escape` で外した後など)に `Ctrl/Cmd+C` を押しても何もコピーされませんでした。アクティブセルの 1 セルをコピーします。
- 列フィルターの日付のプリセット(「今日」「今月」など)を、日付の入力欄にフォーカスがあるまま押すと、フォーカスがページの `body` に落ち、`Escape` でフィルターを閉じられませんでした。押したプリセットへフォーカスを移します。
- エディタを開いたまま別のセルを押し、次のフレームが来る前に打つと(バーコードリーダーや速い入力、自動化の `dblclick`)、前の編集の後処理がフォーカスをグリッドへ戻し、打った文字が先頭の 1 文字だけ残して消えていました(custom エディタではキーが入りませんでした)。
- 編集していた行が絞り込みから外れたとき(`rows` にはまだある)、知らせずに編集を終えて打ちかけを捨て、フォーカスがページの `body` に落ちてキー操作が効きませんでした。打ちかけをその行へ確定し(text / number / date。custom は入力欄の `onBlur` で `ctx.commit` を呼んでいればその値。ただし絞り込みで表の行が減り、編集していた位置に行が残らないときは、`onBlur` より先にエディタが外れて書かれないことがあります。select は取り消し)、フォーカスはグリッドに残します。`rows` が別の行に替わって編集していた行が無くなったときと serverSide では取り消します。
- 行をグループ化した表で、グループの先頭の行を custom エディタで編集している間に上のグループへ行が足されると、エディタが作り直されて打ちかけが消え、開いたときの値が保存されていました。同じ編集が続いている間は作り直しません。
- `imeDirectInput` を有効にした表で `PageDown` を押すと、IME の入力受けがスクロールの前の位置に残り、変換の候補の窓がアクティブセルからずれて出ていました。
- グリッドを外した(アンマウントした)後も変数に残しておいたハンドルで `applyRows` / `undo` を呼ぶと、外したグリッドが持っていた古い行で `onRowsChange` が呼ばれ、親の行が上書きされていました(`startEditing` は `true` を返していました)。外したグリッドのハンドルの状態を変えるメソッドは何もせず(`startEditing` は `false`)、開発ビルドでだけ 1 回警告します。読むメソッド(`getState()` など)は外したときの値を返します(スクロールの位置を読む `getScrollPosition()` は `null`、`isAtBottom()` は `false`)。
- `applyState(getState())` のように列の並び / 表示 / 固定が今と同じ状態を渡しても、`onColumnsChange` が呼ばれていました。同じなら呼びません。
- 書けるセルが 1 つも無い貼り付け(編集できない列だけに貼ったときなど)でも `onRowsChange` が呼ばれ、中身の無い「元に戻す」が 1 手積まれていました(`createRow` があると空の行も足していました)。何も書かないときは `onRowsChange` を呼ばず、行 / 列も足しません(`Delete` と同じ)。
- `onPasteSkipped` が、編集できないセルへ貼った空の文字(Excel の範囲の空のセル)も書かなかったセルに数えていました。数えません。
- 選んだ行を `rows` から消した後も行選択にキーが残り、`getSelectedRowKeys()` / `getSelectedRowCount()` が `getSelectedRowData()` と食い違っていました(見出しの全選択のチェックボックスも残ったキーを数えていました)。消えた行のキー(全選択で除いた行も)を選択から外し、`onRowSelectionChange` で知らせます(controlled でも)。外すのは前の `rows` にあって今の `rows` に無いキーだけで、行を読み込む前に渡したキーは残します。消した行を元に戻しても選んだ行の選択は戻りません(全選択をしていたときは、消す前と同じく、除いていた行は除いたまま・ほかの行は選ばれた状態で戻ります)。serverSide では今までどおりです。
- `selectRange` の直後(同じ処理の中)に `exportCsv({ scope: 'selection' })` / `getExportData({ scope: 'selection' })` を呼ぶと、描き直す前の古い選択で出ていました(選択が無ければ空)。呼んだ時点の選択で出します。`applyState` などで並べ替え / 絞り込みを変えた直後のエクスポートは、今までどおり描き直す前の並びで出ます(API リファレンスの「CSV エクスポート」に書きました)。
- フィルターを開いたまま別の列のフィルターへ移ったとき(ツールパネルの「フィルター」タブの ✎ など)、set の候補の検索の文字が前の列のまま残り、候補が絞られて出ていました。列ごとに空から始めます。
- グリッドの中で列を変えたとき(見出しのドラッグ・列メニューの「列の固定」と「列を隠す」・ツールパネルの「列」タブ・列のリセット)、アクティブセルと選択が外れ、矢印キーで動けなくなっていました。アクティブセルはその列に付いていき(その列を隠したときは同じ位置のまま)、選択はアクティブセルの 1 セルにします。列メニューのグループ化を変えたときは今までどおり外れます。
- 左に固定した列があると、横にスクロールした後の `Ctrl/Cmd+Home` / `Home` / `Ctrl/Cmd+←` で左端へ戻りませんでした(右に固定した列があるときの `Ctrl/Cmd+End` / `End` / `Ctrl/Cmd+→` も)。端へ移ったら横のスクロールも端へ戻します。
- 2 つのグリッドを置いたページで、片方の列メニュー(右クリックメニュー・列フィルターも)を開いたまま、もう片方の見出しの ⋮ を押すと、2 つのメニューが開いたままになっていました。前のメニューを閉じます。
- 細い列(120px 未満)で `renderHeader` の中に置いたボタンを押すと、ホバーで出る操作(並べ替えのつまみ / 列メニューの ⋮)が上に重なっていて、列の並べ替えが始まったり列メニューが開いたりし、ボタンの `onClick` が呼ばれませんでした。ポインタが中のボタン等の上にある間はホバーの操作を隠します(見出しの空いた所では今までどおり出ます)。
- 列フィルターの日付の入力欄(範囲の開始日 / 終了日など)が、全角の数字と記号(「２０２６／１１／２０」)・「2026年11月21日」・「2026.11.23」を読まず、赤枠のまま条件になりませんでした(セルの date エディタは同じ文字を読みます)。セルの date エディタと同じ読み方にしました。
- 「今日」「今月」などの相対の期間の列フィルターを開いたまま 0 時をまたぐと、表は新しい日に移るのに、ポップアップの値の木と「一致 N 件」は前の日のままでした(開き直すと直る)。開いたままでも新しい日で絞り直します。
- select エディタの候補を開いたまま並びが変わると(`applyState` でソートを外す・行を差し替える など)、エディタは行に付いて動くのに、候補の一覧が元の位置に残ってエディタに重なっていました。エディタに付いていくようにしました。
- 展開行のカードを開いている間、表の直後の空の要素(`Tab` でカードから表の外へ出るための目印)が `aria-hidden` のまま `Tab` の順番に入っていて、axe の `aria-hidden-focus` に当たっていました。`Tab` の順番に入れている間は `aria-hidden` を付けません。
- 行ドラッグのハンドルと展開トグルの列(グリッドが足す列)の見出しが空で、読み上げで名前の無い見出しになっていました(axe の `empty-table-header`)。見た目は空のまま、見えない文字で「移動」「詳細」と名前を置きます(下部バーの番地と同じ文言 `rowDragColumnName` / `detailColumnName`)。
- React 版だけに依存するライブラリ(pnpm で core を直接の依存に入れない形)で、`numberFormatter()` の結果を推論のまま export する(`export const yen = numberFormatter()` や、`valueFormatter: numberFormatter()` を含む列の配列)と、d.ts を出すときに TS2883 / TS2742 になっていました(core の型の名前が要るため)。返す関数の型を名前の無い構造の型 `(params: { readonly value: unknown; readonly [key: string]: unknown }) => string` にしました(どの列の `valueFormatter` にも今までどおり渡せます)。
- select エディタの `options` と `getFilterOptions` の結果の `options` に、readonly の配列(`as const` で書いた候補など)を渡せませんでした(`filterOptions` には渡せました)。渡せるようにしました。型が readonly の配列になったので、列の定義から `options` を読んで `push` したり、書き換えられる配列を受け取る関数へ渡したりしているコードは型エラーになります(`[...options]` で写して渡してください)。

## 1.2.1 — 2026-11-22

### 修正

- ツールパネルを開いたまま開き直したとき(列メニューの「並び替えを管理…」「フィルターを管理…」「列の表示」・上部バーの絞り込みのチップ・ハンドルの `openFilterManager()`)に、パネルがどこにあるかを示す枠の光りが 0.46.1 から出ていませんでした(ポップアップが現れるときの動きの CSS が上書きしていたため)。光るように直しました。現れるときの動きはやり直しません。`motion="off"`(と OS の「視差効果を減らす」)では今までどおり光りません。
- 1 つのタスクの中で続けて送ったキー(テストで `fireEvent.keyDown` を 1 つの `act()` の中で続けて呼ぶ・`dispatchEvent` を同期で続けて呼ぶ)が、前のキーの結果を見ずに処理されていました。途中のキーが効かない(`→` を 3 回送っても 1 つしか動かない)、`↓` と `F2` を続けて送ると元のセルで編集が始まる、などが起きていました。キーの順どおりに効くようにしました。人が打つキーと、`@testing-library/user-event`・Playwright の `keyboard.press` は 1 つずつ処理されるので、今までと同じです。1.2.0 の結果に合わせて書いたテストは、結果が変わることがあります。

## 1.2.0 — 2026-11-16

### 追加

- `onFindChange` の引数に `truncated`(型 `FindChangeParams`)。ヒットを 10,000 件で打ち切ったときに `true` です(`matchCount` は 10000)。組み込みのバーは「10000+」と出していましたが、通知からは打ち切りが分からず、自作のツールバーで「+」を出せませんでした。
- 列の `selectionAggregate`。`false` で、その列を選択範囲の集計の合計 / 平均(と `slotContext.selectionAggregates` の最小 / 最大)から外します(データの個数には数えます)。JAN のような数字の文字列の列を選ぶと「合計 14,700,000,000,100」のような意味の無い数が出ていました。
- 範囲いっぱいに繰り返す貼り付けを止める `pasteFillsSelection`(既定 `true`。下の「変更」)。`false` で 1.1 までと同じく範囲の左上から 1 回だけ貼ります。
- number と date のエディタの `strict`。`true` で、数値 / 日付として読めない値(「¥12,000」「2026年11月4日」など)に「数値で入力してください」「日付で入力してください」の印を付けます(`validationMode: 'reject'` の列では書きません。`getInvalidCells()` にも入ります)。これまでは、number の `min` / `max` / `integer` か自前の `validate` が無いと、読めない値は印も付かずに文字のまま入っていました。
- 行ドラッグで落とせる先を決める `canDropRow`(型 `RowDropParams`)。`false` を返した位置ではガイド線を出さず、離しても動かしません(`rowDragMotion: 'live'` は落とせる最後の位置に留まる)。ラベル行のまとまりの中だけで動かす、などに使えます。これまでは `onRowMove` の中で `undo()` を呼んで戻すしかなく、一度動いて見えてから戻り、中身の無いやり直しが 1 手残っていました。
- 行のグループ化と開閉を状態に入れる `includeGroupingInState`。付けると、`getState()` / `onStateChange` の `columns` の各列に `rowGroup` が、`collapsedGroups` に折りたたんだグループのキーが入り(開閉でも `onStateChange` が呼ばれます)、`restoreColumnsFromState` / `initialState` / `applyState` で戻ります。これまではグループ化を自分で保存する必要があり、開閉は保存できませんでした。ハンドルの `getGroupRows()` の各グループに `collapsed`(折りたたんでいるか)も足しました。
- 右クリックメニュー(`enableContextMenu`)の読み上げの名前。セルで開くと「セルのメニュー」、行番号で開くと「行のメニュー」です(文言 `localeText.contextMenuCell` / `contextMenuRow`、英語「Cell menu」「Row menu」)。これまではメニューに名前が無く、スクリーンリーダーで「メニュー」とだけ読まれていました。
- ハンドルの `isAtBottom()` と `onScroll` の引数の `atBottom`。縦のスクロールが末尾(下端)にあるかを返します。ログのように行が増える表で末尾を追うときに、行を足す前に確かめて、末尾にいたら足した後に `scrollToBottom()` を呼べます(ガイド「大量データと固定列」の「行が増える表で末尾を追う」)。これまでは `.ssg-scroll-container` の `scrollHeight` を自分で読む必要がありました。
- 下の固定行を合計行の下に置く `pinnedBottomRowsPlacement: 'belowTotal'`(既定 `'aboveTotal'` = 1.1 と同じく合計行のすぐ上)。小計 → 消費税 → 税込のように、合計行から続けて計算した行を並べるときに使います。エクスポートの行の順と読み上げの順も同じ並びです。ガイド「固定行」の「合計行の下に置く」。
- 並びが変わったときにアクティブセルを行に付いていかせる `activeCellFollows: 'row'`(既定 `'position'` = 1.1 までと同じく表示位置に残る)。ソートしたまま値が変わる表(株価ボードなど)で、押した行に付いていきます。並べ替えの列を編集して確定し、その行が動いたときも、`Enter` は確定する前の並びで下にあった行へ、`Tab` は編集した行の隣のセルへ動きます。アクティブセルの行だけの範囲は一緒に動き、何行かにまたがる範囲は、範囲の中の行が入れ替わったら外してアクティブセルの 1 セルにします(全部の行にまたがる範囲はそのまま)。行の追加 / 削除でも付いていくには `rowKeyGetter` が要ります。表はスクロールせず、`onActiveCellChange` は位置だけ動いたときは呼ばれません。clientSide だけです。ガイド「セル編集」の「外から絶えず変わる表」。
- custom エディタの `imeDirectInput`: グリッドの `imeDirectInput` が有効なとき、エディタの定義に `imeDirectInput: true` を付けた custom の列でも IME の変換を受け、確定した文字を `ctx.initialText` に入れて開きます(付けない列は今までどおり変換を捨てます)。

### 変更

- 1 つのセルをコピーしてセルの範囲を選んで貼り付けると、範囲いっぱいに同じ値を書くようにしました(Excel と Google スプレッドシートと同じ)。範囲の行数と列数がコピーの倍数のとき(2 行のコピーを 6 行の範囲に、など)も繰り返して埋めます。これまでは範囲の左上にコピーした大きさだけを書いていました。数えるのはデータ行と合成列でない列で、編集できないセル・`'reject'` の列で検査に通らない値は今までどおり飛ばし(`onPasteSkipped` に入ります)、元に戻すは 1 回です。列 / 行の選択と、割り切れない範囲、serverSide で範囲にまだ読み込んでいない行があるときは今までどおり 1 回だけ貼ります。前の動きに戻すには `pasteFillsSelection={false}`。
- 固定行の行見出しの読み上げの名前(「上に固定 1」)を、行見出しからピンの印(`role="img"`)へ移しました。読み上げは同じで、文字の無い行見出しとして axe の `empty-table-header` になっていたのが無くなります。同じく、合計行の見出しを先頭のデータ列に出すときはそのセルを行見出しにして、空の行番号の欄は見た目だけ(`aria-hidden`)に、行選択のチェックボックスを出すときのグループ行の空の行番号の欄も見た目だけにしました。見た目は変わりません。
- タッチが主の端末(`pointer: coarse`)では、指で押す的を大きくしました。右クリックメニュー / 列メニューの項目と select エディタの候補は高さ 44px、列フィルターの候補(チェックの行)・(すべて選択)・ツールパネルの列の行と表示の切り替え・「初期状態に戻す」・ポップオーバーのボタンは高さ 40px 以上、ツールパネルのタブ・日付の入力欄・カレンダーの日と前後の月と「今日」「クリア」は高さ 36px、列フィルターの節の「クリア」・日付のプリセット・日付のツリーの開閉は 32px 以上です(日付の入力欄のカレンダーのボタンは幅 40px。日付の範囲の 2 つの入力欄は縦に並べます)。見出しの ⋮・ポップオーバーの ×・ツールパネルの「列」タブの「すべての列を表示 / 非表示」のチェックは、見た目の大きさのまま押せる範囲だけ広げます。メニューと select エディタの候補は、大きくなった項目の高さで画面に収まる向きへ開きます。マウスの端末の見た目は変わりません。
- グループのキー(`GridGroupRow.groupKey`)の階層の区切りを、NUL 文字(`\u0000`)から別の文字に変えました。`includeGroupingInState` で保存したキーを PostgreSQL の `text` / `jsonb` へ入れると、NUL を受け付けず失敗するためです。キーの中の形は決まっていないものとしていましたが、1.1 までに自分で保存した 2 段以上のグループのキーは合わなくなります(そのグループは開いて出ます)。

### 修正

- auto-height で伸びた行の上にそろえたセル(`verticalAlign: 'top'`。`autoHeight` の列は既定で上)を 1 行のエディタ(text / number / date / select)で編集すると、文字がセルの真ん中に出て、セルの 1 行目から下へずれていました。セルの 1 行目に出します(複数行のエディタはこれまでどおり)。`imeDirectInput` の変換中の文字も同じです。セルの上が見出し・固定行・固定したラベル行の帯の下に隠れたまま編集を始めたときは、エディタの文字と変換中の文字をセルの見えている所の 1 行目に出します。
- 下の固定行(`pinnedBottomRows`)がある表で、見えている最後の行のエラーの吹き出しが固定行の下に隠れていました(1.1.0 から)。固定行の上に出します(上の固定行の下も同じ)。
- 拡大縮小(`transform: scale()`)の中のグリッドで、`imeDirectInput` の変換中の文字を出す入力欄の位置と大きさがセルからずれていました(縮んだ大きさをもう一度縮めていた。0.44.0 から)。
- 右クリックメニューの位置を項目の数からの見積もりだけで決めていたため、高さの違う項目(`custom` など)があると画面の下からはみ出すことがありました。描いた後の実際の高さで置き直し、上にも下にも収まらないときはメニューの中でスクロールします。
- 編集中に並びが変わる(ソートした列の値が外から変わる・行が足される など)と、エディタは編集していた行に付いていきますが、アクティブセルと選択は前の位置に残り、別の行を指していました(1.1.0 から)。アクティブセルと選択もエディタのセルにそろえます。
- スマートフォンなど低い画面で列メニューの「列の固定」をすばやく 2 回押すと、項目の下に開いた小メニューを見せるためにメニューがスクロールし、2 回目のタップが指の下へ来た「左に固定」を選んでいました(1.1.0 から)。開いた直後の同じ所への 2 回目のタップでは選びません。
- 列メニューで固定のペインをまたいでグループ化したとき(中央の列 → 左固定の列の順など)、列を見出しのドラッグやツールパネルで並べ替えるとグループ化の階層が入れ替わり、閉じたグループも開いていました(0.63.0 から)。グループ元の列どうしの順は変えません。

## 1.1.0 — 2026-11-15

### 追加

- 右クリックメニュー(`enableContextMenu`)を、アクティブセルで `Shift+F10` / メニューキー(Windows のアプリケーションキー)を押しても開けるようにしました。メニューはセルの左下に出て、先頭の項目にフォーカスがあります。`getContextMenuItems` に渡る `target` はアクティブセルです。項目が無いとき・アクティブセルが無いときはブラウザ標準のメニューのままです。
- ツールパネルの読み上げの名前の文言 `localeText.toolPanelLabel`(既定「ツールパネル」、英語「Tool panel」)。
- ポップアップ(列メニュー / 列フィルター / 右クリックメニュー / select エディタの候補 / ツールパネル / フィルハンドルのメニュー / ツールチップ / ドラッグのゴースト)を描く場所を選ぶ `popupContainer`(`'auto'` / `'body'` / 要素 / 関数。既定 `'auto'`)と型 `GridPopupContainer`。ガイド「ダイアログの中で使う」。
- 値と表示名が別の列(値はコード、画面は `valueFormatter` の表示名)のための 3 つの選択肢。どれも既定は 1.0 と同じ(値の文字)です。ガイド「値と表示名が別の列」。
  - 列の `groupLabel`(`'value'` / `'formatted'` / 関数): グループ行の見出しを列の `valueFormatter` の表示名にできます(これまではいつも値の文字で、「chubu (2,563件)」のように出ていました)。
  - `globalFilterMatch`(`'value'` / `'display'` / `'both'`)と型 `GridGlobalFilterMatch`: グローバルフィルターで画面の文字(`valueFormatter` の結果)でも探せます(これまでは値の文字だけで、「関東」「43,340」で探すと 0 件でした)。clientSide だけです。
  - select エディタの `clipboard: 'label'`: コピー・CSV / TSV・`getExportData` の `text` を候補の label にし、貼り付けた label を value へ読み替えます(これまでは貼り付けた表示名がそのまま値に入っていました)。
- 列の `parseClipboardValue` に渡す組み込みの数値のパーサ `numberParser({ strip, negativeParentheses })` と型 `NumberParserOptions`(React 版の `.` / `/lite` と core の入口)。number エディタの既定のパーサと同じ読み方(全角の数字・3 桁区切り、空白だけは `null`、読めない文字は元のまま)に、通貨記号や単位を先に外す `strip`(`['¥', '円']` など)と、`(1,200)` を `-1200` と読む `negativeParentheses` を足せます(これまでは「¥12,000」を貼ると reject の列では黙って飛ばされ、自前のパーサを書くと全角の読み方が使えませんでした)。
- ハンドルの `applyRows` に、履歴に積まない外からの更新 `applyRows(next, { undoable: false })` と型 `GridApplyRowsOptions`、関数の形 `applyRows((prev) => next)` を足しました。`undoable: false` は今の履歴も消さず、元に戻す / やり直すは外からの更新を残したままグリッドでの編集だけを取り消す / やり直します(株価のように絶えず変わる表で、これまでは `rows` を作り直すと履歴が消え、`applyRows` で渡すと更新が 1 つずつ履歴に積まれていました)。ガイド「セル編集」の「外から絶えず変わる表」。
- 貼り付けで書かなかったセルを知らせる `onPasteSkipped`(型 `GridPasteSkippedCell` / `GridPasteSkippedParams`)。編集できないセル(`reason: 'readOnly'`)と、`validationMode: 'reject'` の列で検査に通らなかった値(`'invalid'`。`message` は検査のメッセージ)を、1 回の貼り付けにつき 1 回まとめて渡します。clientSide と serverSide の両方です。
- 表の上下に固定する行 `pinnedTopRows` / `pinnedBottomRows`(型 `GridPinnedRowPosition`、`/lite` の部品 `pinnedRowsFeature`)。目標値・前年の実績・平均のような比べる行を、本体の行とは別の配列で渡すと、列見出しのすぐ下 / 表の下端(合計行があればそのすぐ上)に留まります。表示だけの行で(選択 / 編集 / 貼り付け / コピー / キー操作 / 並べ替え / フィルターの対象外)、セルは列の `valueFormatter` / `renderCell` / `cellClassName` / 条件付き書式で描き、`renderCell` / `cellClassName` / `getRowClassName` の ctx の `pinned`(`'top'` / `'bottom'`)で見分けられます。エクスポートは `includePinnedRows: true` のときだけ(`getExportData` の `rowKinds` は `'pinned'`)。行見出しの読み上げの文言 `localeText.pinnedTopRow` / `pinnedBottomRow`、トークン `--ssg-pinned-row-bg` / `--ssg-pinned-row-border`。ガイド「固定行」。

### 変更

- 列メニューに役割を付けました。パネルは `role="menu"`(名前は列名)、項目は `role="menuitem"`、並び替えの昇順 / 降順と「列の固定」の小メニューの項目は `role="menuitemradio"` + `aria-checked`、列見出しの `⋮` は `aria-haspopup="menu"` / `aria-expanded` です。利用側のテストで列メニューの項目を `getByRole('button', { name: 'フィルター…' })` のように探していたら、`getByRole('menuitem', …)`(並び替えと「列の固定」の小メニューの項目は `menuitemradio`)に直してください(ガイド「テスト」)。
- マウスで開いた列メニューと右クリックメニューは、パネルにフォーカスを移します(これまではフォーカスがページに残り、読み上げがメニューに入りませんでした)。`↓` で先頭、`↑` で末尾の項目へ移るのはこれまでどおりです。
- ツールパネルは `role="dialog"` と名前を持ち、開くと選ばれているタブへフォーカスを移します。`Tab` / `Shift+Tab` はパネルの中で回り、`Escape` / `×` で閉じると開いた部品(上部バーの絞り込みの要約など)へフォーカスを戻します(これまではフォーカスが移らず、キーボードではパネルへ入りにくかった)。上部バーの絞り込みの要約は `aria-haspopup="dialog"` / `aria-expanded` を持ちます。「列」タブの検索欄へフォーカスを移すのは、開いている間にそのタブへ切り替えたときだけにしました(「列の表示」から開くと検索欄へ移り、タッチの端末ではキーボードが出ていた)。
- ラベル行の行見出しを、文字の見える中身の欄(`role="rowheader"`)にしました。左の行番号の欄は読み上げから外します(文字の無い行見出しに axe が `empty-table-header` を出していました)。

### 修正

- モーダルの中のグリッドで、ポップアップを使えませんでした(素の `<dialog>` の `showModal()` ではダイアログの後ろに隠れ、Radix(shadcn/ui)・React Aria(HeroUI)・Headless UI のモーダルでは押せない・入力できない)。既定ではグリッドを囲むダイアログ(`<dialog>` / `popover` / `aria-modal="true"` / `role="dialog"` / `role="alertdialog"`)の中に描きます。祖先の `transform` / `translate` による位置のずれは打ち消します。ダイアログが `overflow` で切り、しかも `transform` などで fixed の基準になるとき(Mantine の Modal)は、外側の `position: fixed` の祖先(`.mantine-Modal-inner`)へ描くので枠で切れません。これまでどおり `document.body` の直下にするには `popupContainer="body"`。
- 行の高さを測る列(`autoHeight`)がある表で、アクティブセルを遠くの行へ動かした最初の 1 回(`Ctrl+End` / `selectCell` など。`selectCell` の後の `scrollToCell` を含む)に、行を測り直して位置が動き、アクティブセルが画面の外や合計行・固定行の裏に残ることがありました(もう一度押すと見えた。1.0 から)。動かした直後の 1 秒の間は、測り直して動いた位置へ合わせ直します(ホイール・キー・ポインタの操作や、命令的なスクロール `scrollToTop` などがあればやめます)。アクティブセルを動かさない `scrollToCell` / `scrollToRow` だけでは合わせ直しません。
- 画面の高さが足りず列メニューがパネルの中でスクロールするとき(スマートフォン・低い画面・ダイアログの中)、「列の固定 ›」の小メニューがパネルの枠で切れて押せませんでした(1.0 から)。このときは小メニューを項目の下に開きます。
- 列見出しの右クリックで開いた列メニューが、画面に収まらずパネルの中でスクロールしたとき(ホイール・`↓` で見えていない項目へ移ったとき)に閉じていました(1.0 から)。メニュー自身のスクロールでは閉じません。
- 拡大縮小(`transform: scale()`)の中のグリッドで、上部バーと列見出しの間に本体の行が 1px のぞくことがありました(1.0 から)。

## 1.0.2 — 2026-11-15

### 修正

- 細い列(130px くらい)の date の列でエディタを開くと、ブラウザの日付の入力欄の年が切れていました。入力欄は中身(年 / 月 / 日とカレンダーの印)より狭くせず、セルからはみ出して開きます。右の固定ペインの下や表の外へはみ出すときは左へずらします。
- date の列でセルを選んで文字から打ち始めると、最初の 1 文字が捨てられ、残りの文字がブラウザの日付の入力欄の区切り(月 / 日 / 年)へ入って、`0315-02-05` のような違う日付で確定していました。文字から打ち始めたときは、その文字を残して文字の入力欄で開き、確定するときに日付として読みます(`2026/3/15`・`2026-03-15` など。読み方は既定のパーサと同じ)。読めなければ「日付で入力してください」(`localeText.enterDate`)を出して編集を続けます(フォーカスが外れたときは取り消し)。`F2` / `Enter` / ダブルクリックで開いたときは、これまでどおりブラウザの日付の入力欄です。
- セルのエディタの文字は 16px の固定で、`density="compact"` や文字の小さいページ(展開行の中の入れ子のグリッドなど)では、開いた瞬間に文字が大きくなっていました。セルと同じ大きさ(グリッドの文字の大きさ。compact は 0.85 倍、comfortable は 1.1 倍)にします。タッチの端末(`pointer: coarse`)では、これまでどおり 16px より小さくしません(iOS がページを拡大しないため)。
- 1 行のセルのエディタ(text / number / select など)の書体がブラウザの既定のままで、開いた瞬間に文字の形と幅が変わっていました。セルと同じ書体にします(複数行のエディタはこれまでどおり)。
- 右端の列で検査の NG のエラーの吹き出し(`validationMode: 'reject'`)が、グリッドの外や右の固定ペインの下へはみ出して切れていました。はみ出す分だけ左へずらします。細い固定ペインでは、ペインの幅で折り返します(1 行のまま切れて読めなかった)。見えている最後の行では、合計行や下部バーの裏に隠れず上に出します。
- 細い列で select エディタを開くと、セルの中の候補の名前の末尾が見えて先頭が欠けていました(「夜勤」が「勤」だけ)。先頭から見せます。
- select エディタで日本語の名前の候補を IME で引けませんでした(入力欄が読み取り専用で、変換が始まらなかった)。IME で確定した文字で始まる候補へ、無ければその文字を含む候補へ移ります(全角の英字「ｓ」は半角と同じに比べます。印字キーのタイプアヘッドはこれまでどおり)。スマホでソフトキーボードを出さないのはこれまでどおりです。
- 行ドラッグ(`enableRowDrag`)のある表で、先頭のデータ列から `Shift+Tab`(編集中の確定も)を押すと、行ドラッグのハンドル列に止まり、グリッドの外へ出るのにもう 1 回要りました。先頭の端はハンドル列や展開トグル列を飛ばした最初の列にします(`Home` / `Ctrl+←` と同じ)。
- 最終列で `Tab` を押すと、ラベル行の `render` やセルの中に置いたボタンへ DOM の順に入り、グリッドの外へ出るのに何回も `Tab` が要りました。展開行が無い表でも、最終列の `Tab` 1 回でグリッドの外へ出ます(それらのボタンへはクリックするか、グリッドの後ろからの `Shift+Tab` で入れます)。
- 展開行のカードの中の入力欄にフォーカスがあるまま、スクロールや絞り込みでカードが消えると、フォーカスがページ(body)に落ちて矢印キーや `Ctrl+C` がグリッドに届きませんでした。グリッドへ戻します。
- グリッドの下側がウィンドウの外にあるとき、矢印キーなどでアクティブセルが画面の外へ出ても、ページがついてきませんでした。キーボードで動かしたときは、スクロールする親やページも最小限動かしてアクティブセルを見せます(マウスで押したときと、フォーカスがグリッドの外にあるときの命令的な API では動かしません)。
- 見える高さが行の高さで割り切れないとき、`PageDown` の後の `PageUp` が 1 行多く上へ戻っていました(行 2 → 17 → 32 → 16)。上へも下へと同じ行数だけ動きます。
- 行をドラッグして離した後、フォーカスはグリッドに入るのにアクティブセルが無く、続けて `↓` を押すと表の先頭へ飛んでいました。離した行(今のアクティブセルの列、無ければ先頭のデータ列。その列が横に見えていなければ見えているデータ列)をアクティブセルにします。
- 見える幅より広い列(幅 2000px の列など)へ `→` などで右へ動くと、列の右端に合わせてスクロールしていたので、書き出しが見えませんでした。列の左端に合わせます(縦の背の高い行と同じ。ハンドルの `scrollToCell` の `'auto'` も同じ)。
- 検査の NG のメッセージ(アクティブセルのツールチップ)を `Escape` やホイールで閉じた後、同じセルを押し直しても出ませんでした(別のセルへ移って戻ると出た)。押し直したら出し直します。
- 1 セルを選んだまま行 / 列 / フィルハンドルのドラッグを `Escape` でやめると、グリッドを入れたダイアログ(Mantine の Modal など)まで閉じていました。ドラッグの最中の `Escape` もグリッドが使う `Escape` にします。
- 列フィルターのポップオーバーを `Escape` などで閉じた直後の 1 フレーム、フォーカスがページ(body)にありました(jsdom のテストでは最大約 50ms)。閉じるときにすぐグリッドへ移します。
- `onRowSelectionChange` の中でハンドルの `getSelectedRowKeys()` / `getSelectedRowData()` / `getSelectedRowCount()` / `getRowSelection()` / `isRowSelected()` を呼ぶと、変わる前の選択が返っていました。通知の中では新しい選択を返します。
- 列を減らして(`columns` から外して)も、アクティブセルや選択の範囲が外した列の位置のまま残り、`getActiveCell()` が無い列を指していました。行の数が減ったときと同じく、残った列の範囲へ詰めます(列が 0 になったらアクティブセルと範囲の選択を外します)。貼り付けの後の選択も、表の外まで広げずに書き込んだ範囲にします。
- `columns` から外した列の列フィルターと並べ替えが状態に残り、上部バーには「絞り込み: 1 列」と出るのにフィルターの管理画面からは外せず、同じ列を戻すと何も言わずにまた絞り込まれていました(`getState()` にも残った)。外した列の条件は捨てます(`applyState` と同じ)。非表示(`visible: false`)にした列や、`key` はそのままで定義だけ変えた列の条件は残ります。
- 開発時の警告(auto-height の行数の上限と、展開行の高さの上限)が、絞り込みで行の数がしきい値をまたぐたびに出ていました。グリッド 1 つにつき 1 回だけ出します。
- `GridAskBar` / `useGridAsk` の `columnHints` の打ち間違いの開発時の警告が、StrictMode(Next.js の開発時の既定)で 2 回以上出ていました。1 回だけ出します。
- `exactOptionalPropertyTypes`(@tsconfig/strictest など)を有効にした TypeScript で、省略可の prop や列定義の項目に `undefined` を渡せませんでした(`density={compact ? 'compact' : undefined}` が型エラー)。省略可の項目の型に `| undefined` を付けました(`restoreColumnsFromState` の列の型と、`/lite` の `createSpreadsheetGrid` の `features` も。ほかの設定では型は変わりません)。
- serverSide(`dataSource`)の表を `<Activity>` で隠して見せると(Next.js 16 の `cacheComponents` の画面遷移で前のページへ戻ったときなど)、スクロール位置が先頭に戻り、開いていた展開行も閉じていました(`onScroll` には `top: 0` が `source: 'user'` で届いた)。絞り込みや並べ替えが本当に変わったときだけ先頭へ戻し、展開行を閉じます。
- 1 列の範囲で最後のセルが空のときにコピーすると、貼り付けで最後の空のセルが消えていました(「a」と空の 2 行が、貼り付けると「a」の 1 行に)。最後の行のセルがすべて空なら、コピーの文字の末尾に改行を 1 つ足します(Excel のコピーと同じ形)。空のセル 1 つをコピーして貼り付けると、貼り付け先が空になります(これまでは何も貼られなかった)。最後の行に値があるときのコピーの文字は変わりません。
- 列フィルターのポップオーバーを開いたまま別の列の見出しの ⋮ を押すと、ポップオーバーと列メニューが重なって 2 つ開き、`Escape` で列メニューを閉じた後もポップオーバーが残っていました。⋮ を押したらポップオーバーを閉じてから列メニューを開きます。
- セル内検索(`find`)が、状態チップ(`conditionalFormat.chips`)の `label` で変えた文字を探していませんでした(画面に「FATAL!」と出ていても「FATAL!」では 0 件)。`label` を書いたチップのセルは、画面に出ている `label` を探して強調します。
- dateSet の値の一覧(年 / 月 / 日のツリー)で、「2 日」「11 月」などの文字を押してもチェックが切り替わりませんでした(小さなチェックボックスだけが反応した)。set の一覧と同じく、行の文字を押しても切り替わります(開閉の印はこれまでどおり開閉)。
- 列フィルターのポップオーバーを開いている間に `rows` が変わると(毎秒値が変わる表など)、値の一覧がそのたびに作り直され、ポインタの下の値が入れ替わって押した値と違う値を外すことがありました。開いている間は開いたときの行で一覧を作ります(閉じて開き直すと今の行で作ります。開いたときに行が無かったときは、行が届いたら作ります)。
- `localeText`(`localeTextEn` など)を渡しても、number の列フィルターの値の `raw`(`getState()` / `onFiltersChange` / serverSide の `query`)は日本語の「100 以上」でした。グリッドの文言で作ります(`localeTextEn` なら `≥ 100`)。絞り込みは `parsed` で決まるので、結果は変わりません。
- 大きな表(候補を時間を分けて集める表)の numberSet / textSet / dateSet の列フィルターで、候補を集めている間は条件の欄(dateSet のプリセットも)も出ませんでした。条件の欄は出したまま、値の一覧の位置に進み具合を出します。
- 値の選択で除外した列フィルターの要約(フィルターのチップ・フィルターの管理・AI のバーのチップ)が「2 件を除外」だけで、何を除いたかはフィルターの画面を開かないと分かりませんでした。1〜2 件なら値を並べて「"東京", "大阪" を除外」と出します(文言 `localeText.filterExcludedValues` を追加。3 件以上はこれまでどおり件数)。
- 行ドラッグのゴースト(掴んだ行の名前)に、先頭のデータ列が値を絵で出す列(`renderCell` で画像の URL を絵にする列など)やチェックボックスの列だと、生の値(URL や `true`)が出ていました。値を文字で出す最初の列の値を出します(`renderCell` の列は `valueFormatter` があるときだけ使い、チェックボックスの列と `showValue: false` のデータバーの列は飛ばします)。
- 状態チップ(`conditionalFormat.chips`)の列で列幅の自動調整(見出しのダブルクリック / `autosizeColumns`)をすると、チップの余白とアイコン、`label` で変えた文字を数えず、チップが切れていました。チップの枠ごと測ります。
- 左寄せ(既定)のセルで、列幅に収まらない文字が「…」なしで字の途中から切れていました。右寄せ / 中央寄せと同じく「…」で切ります。あわせて、右寄せ / 中央寄せのセルで切れた文字の全文のツールチップ(`showCellOverflowTooltip`)が出ていなかったのを直しました。
- `autoHeight` の列で折り返した行は、文字の上下に余白が無く、罫線に接していました。上下に 0.4em の余白を取ります(1 行に収まる行の高さは変わりません。`renderCell` の `autoHeight` の列も、描いた中身の上下に同じ余白が付きます)。背の高い行を上にそろえるとき(`verticalAlign: 'top'`)は、ほかの列のセルも上に 0.4em 空けて 1 行目の高さをそろえます。
- セルからラベル行へポインタを動かすと、直前の行のホバーと(`hoverHighlight: 'cross'` の)列の帯が残っていました。ラベル行に入ったら外します。
- 列見出しにポインタを乗せると、右寄せの列ではソートの矢印やフィルターの印が、出てくる操作(grip / ⋮)の下に隠れていました。また右寄せの列の印は見出しの左端に出て、左隣の列の印に見えていました。印は右寄せのときも見出しの文字のすぐ隣に置き、幅 120px 以上の見出しでは操作を見出しの文字と印の間に並べて出します(隠しません。それより細い見出しでは、これまでどおり操作が右端に重なります)。
- `animateRows` の表で `rows` を続けて差し替える(毎秒値が変わる表など)と、そのたびに新しく現れた行がフェードインで一瞬透明になり、ちらついていました。前に行が現れてから 1 秒たたずに現れた行は、フェードインせずにすぐ出します。
- 細い列(80px より細い列)で状態チップの文字が切れていました(46px の列では 1 文字のチップも切れた)。細い列ではチップの余白を詰めてアイコンを外し、文字を優先します。
- 列メニューの「すべての列の幅を自動調整」が 2 行に折り返していました。列メニューの幅を 200px から 220px にします(右クリックメニューと同じ)。
- `transform: scale()` の箱の中に置いた表で、下端の合計行(`totalRow`)と下部バーの間に 1px ほどの隙間ができ、スクロールした行の文字がのぞいていました。
- 下部バーの幅が狭く選択範囲の集計が 1 つも入らないとき、区切り線だけが残っていました。集計と一緒に隠します。
- `transform: scale()` の箱の中に置いた表で、列見出しのドラッグの落とし先(縦線と、離したときの位置)がポインタとずれていました(倍率 0.8 で 1 列ほど手前)。`columnDragMotion: 'live'` で追従する列と、固定ペインをまたぐときの浮かぶ列もポインタに合わせます(範囲選択・フィルハンドル・列幅のドラッグは 1.0.1 で直しました)。
- 上部バーの「絞り込み: 1 列」のボタンとフィルターのチップの読み上げの名前が、見えている文字と違っていました(「フィルター管理パネルを開閉」「単価 のフィルターを編集」だけ)。見えている文字の後ろに操作の説明を続けた名前にします(「絞り込み: 1 列 フィルター管理パネルを開閉」「単価 >= 1000 単価 のフィルターを編集」)。Testing Library の `getByLabelText('単価 のフィルターを編集')` はこれまでどおり見つかります。`getByRole('button', { name: … })` で前の名前を書いたテストは、新しい名前か正規表現に直してください。あわせて、ラベル行の左の行番号の欄(`role="rowheader"`)にラベルの文の名前を付け、`onColumnsChange` が無い表のツールパネルの「列」の一覧に `Tab` で止まれるようにしました(中の項目が押せず、キーボードで一覧を送れなかった)。
- `onColumnsChange` が無い表では、ツールパネルの「列」タブのチェックが薄い灰色の上の白でほぼ見えず、すべての列が外れているように見えていました。押せないときは灰色の地に濃い灰色のチェックで今の状態を見せ、表示 / 非表示のボタンに `aria-pressed` を付けます。押せない理由のツールチップ(列メニューの固定 / リセットも)は「onColumnsChange 未指定のため…」という開発者向けの文から、利用者向けの文(「この表では列の固定を変えられません」など)にしました。
- タッチの端末で列フィルターを開くと、入力欄に自動でフォーカスが入り、ソフトキーボードが値の一覧を覆っていました。タッチが主の端末(`pointer: coarse`)ではポップオーバーそのものにフォーカスを置きます(`Escape` で閉じるのはこれまでどおり)。また、列フィルター・ツールパネル・上部バーの検索欄・セル内検索・AI のバーの入力欄の文字が 16px 未満で、iOS ではフォーカスでページが拡大されていました。タッチが主の端末では 16px 以上にします(セルのエディタと同じ)。
- タッチの端末では列見出しの操作(並べ替えのつまみと ⋮)が常に出るので、細い列(64px など)の見出しが「単…」のように切れていました。120px より細い見出しで ⋮ があるときは、つまみを出さず ⋮ だけにします(細い列の並べ替えはツールパネルの「列」タブで。列メニューが無い表ではこれまでどおりつまみを出します)。
- Windows のハイコントラスト(forced-colors)で、検査 NG のセルの桃色の背景が消え、右上の印が四角になってメモの印と見分けられず、条件付き書式のチップの色も消えていました(`icon: false` の列では状態が分からなかった)。検査 NG のセルには内側に点線の枠を引き、印はシステムの色の三角で描きます。チップとデータバーの棒は指定の色のまま描き、チップに枠を付けます。
- `GridAskBar` / `useGridAsk` で、replace の答えの条件がすべて使えなかったとき(候補に無い値だけ、など)に、今の条件が消えて全件になっていました。書いてきた条件・並び・検索・列の表示がどれも使えなかったときは、表を変えずに「変える条件はありませんでした」と出します(core の `readGridAskAnswer` は `changed: false` と今の状態を返します)。何も書かずに「できなかった」(`unsupported`)だけを返した答え(「天気は?」に AI が断ったとき)も表を変えません。何も書かずに空を返した答え(「全部見せて」)はこれまでどおり条件を外します。
- `GridAskBar` / `useGridAsk` で、答えの並びが配列でない(`sort: "amount"` など)と、黙って捨てていました。「並びを読めませんでした」(`localeText.sortUnreadable` を追加)を「使えなかった部分」に出します。配列でない `hide` / `show` も読めない列の指定として数えます。

自前の言語の `localeText` の表を渡しているときは、この版で足した文言 `enterDate` / `filterExcludedValues` / `sortUnreadable`(`GridAskBar` の `localeText`)も足してください。足さないと既定の日本語が出ます(`filterExcludedValues` だけは、`filterExcluded` を訳していればこれまでどおりその件数の文言を使います)。

## 1.0.1 — 2026-11-14

### 修正

- date の列へ年の無い日付(`11/2` / `Nov 1` など)を貼り付けたり確定したりすると 2001 年の日付になり、ありえない日付(`2026/2/30` など)は翌月の日付へ繰り越していました。どちらも読めない値として、生の文字列のまま入ります(組み込みの検査があれば印が付きます)。年 / 月 / 日、月 / 日 / 年の数字の日付(年が 2 桁の `11/2/26` も)と、月の名前の日付(`Nov 1, 2026` / `9-Nov-26`、日の無い `Nov 2026` はその月の 1 日)はこれまでどおり読みます。
- 範囲を選んで貼り付けると、範囲の左上ではなくアクティブセル(Shift+矢印で広げたときは範囲の端)から貼っていました。セルの範囲は左上から、列の選択は列の先頭のデータ行から、行の選択は行の先頭から貼ります(左上がラベル行・グループ行なら次のデータ行から、行ドラッグのハンドル列などは飛ばします)。アクティブセルが選択の外にあるときは、これまでどおりアクティブセルから貼ります。
- フィルターで行が隠れている間に見出しのチェックボックスで全選択すると、フィルターを外したときに隠れていた行まで選ばれていました(選んだ行を消す操作で、見えていなかった行も消えていました)。フィルターで隠れている行があるときは、見えている行だけを選び、すべて選ばれていればもう一度押すと見えている行だけを外します。見出しのチェックボックスの印も見えている行だけで決めます。隠れている行が無いときと、ハンドルの `selectAllRows()`(全行を選択)は変わりません。
- 行グルーピング中にグループ行をまたいで貼り付けると、グループ行に当たった値が捨てられ、後ろの値がずれていました。ラベル行と同じく、グループ行を読み飛ばして次のデータ行へ貼ります。
- `Enter` / `Tab` で確定した直後に続けて打つと、次のフレームまでフォーカスがどこにも無く(`body`)、最初の数文字が消えていました。確定と同時にグリッドへフォーカスを移し、続けて打った文字で次のセルの編集が始まります。このため custom エディタの入力欄の `onBlur` は、確定 / 取り消しの後にも呼ばれます(そこで呼んだ `ctx.commit` / `ctx.cancel` は何もしません)。
- 右クリックメニューの `onSelect` で `startEditing()` を呼ぶと、メニューを閉じたときのフォーカスの戻しでエディタがすぐ閉じていました。開いたエディタからはフォーカスを奪いません。
- 行ドラッグのハンドルを押してもグリッドへフォーカスが移らず、直後の `Ctrl+Z` が外の入力欄の文字を戻していました。ハンドルを押すとグリッドへフォーカスを移します(行の移動を `Ctrl+Z` で戻せます)。
- アクティブセルが編集できないセルのとき(とアクティブセルが無いとき)に `Space` を押すと、グリッドの外のページがスクロールしていました。グリッドにフォーカスがあるときの `Space` ではページをスクロールしません。
- Modal / Dialog の中のグリッドで `Escape` を押すと、編集の取り消しやグリッドのメニューを閉じるのと一緒に外のダイアログまで閉じていました。グリッドが使う `Escape`(編集の取り消し・グリッドのメニューやポップオーバーを閉じる・範囲の選択を外す・コピー範囲の点線を消す)は `preventDefault()` し(Mantine の Modal には `data-mantine-stop-propagation` で知らせ)、グリッドのルートで伝播を止めます。1 セルを選んでいるだけのときの `Escape` は、これまでと違い `preventDefault()` せず、ダイアログへ届きます。
- Next.js 16 の既定(`cacheComponents`)で、`<Suspense>` の外に置いたグリッドのページの `next build` が「Next.js encountered the unstable value `new Date()`」で止まり、開発時も console.error が出ていました(フィルターを使っていなくても、描画中に今日の日付を読んでいました)。今日の日付は、日付の列の条件があるときと、相対日付のフィルターの日付の変わり目を見張り始めたときだけ読みます。
- `filterType: 'numberSet'` の値の一覧が文字の順で、小数や負の数の並びが崩れ、`(空白)` が途中に入っていました。数の順に並べ、数でない値はその後ろ、`(空白)` は最後にします(`filterOptions` / `getFilterOptions` で渡した候補は渡した順のまま)。
- `rows` がよく変わる大きな表(5 万行を超える。毎秒行を足すログなど)で、セル内検索が「検索中…」のまま終わらず最初のヒットへ移らない、グローバルフィルターが絞り込まれない、列フィルターの候補が出たり消えたりする(dateSet は条件欄も出ない)ことがありました。検索とグローバルフィルターは行(オブジェクト)ごとの結果を控えて足した / 変えた行だけを調べ直した結果を先に出し、そのあと控えを使わずに 1 回確かめます(行をその場で書き換えて新しい配列を渡す使い方でも正しい結果になります)。やり直しの間も前の結果を出したままにします。候補の収集は、同じ列のまま行だけが変わったら止めずに最後まで集めて出し、それから集め直します。打った直後の検索が行の変化でやり直しになっても、最初のヒットへ移ります。
- 5 万行を超える表でグローバルフィルターを「A → 消す → B」と入れると、B の適用中に消した A の結果が出ていました。適用中は今の表示(全行)のままにします。
- 列メニューでグループ化した後の「列のリセット」(ツールパネルの「すべての列を初期状態に戻す」も)で、列の順だけが初期へ戻り、グループ化の指定が残っていました(階層が別の順になった)。グループ化も最初の列定義の `rowGroup` へ戻します。ツールチップの文言(`localeText.resetColumnsHint`)にもグループ化を足しました。
- `display: none` の中(隠したタブなど)で作ったグリッドの `autoSizeColumns="onMount"` が、幅 0 のまま測って列を約 71px に縮めていました。描かれていない間は測らずに待ち、描かれたときに測ります。
- 固定列(行番号の列を含む)の合計がグリッドより広いと(スマホの幅など)、右の固定列が左の固定列に重なり、中央の列は横にスクロールしても見えませんでした。中央に 120px を残せない間は、右の固定列の内側から、次に左の固定列の内側から順に、表示の上だけ固定を外して中央でスクロールさせます(`columns` の `pinned` は変えず、広くなれば固定に戻ります)。
- 論理全高が 15,000,000px を超える表(36px の行で約 41 万行〜)で行を足したり減らしたりすると、スクロールの位置は同じなのに見ている行が流れていました(毎秒行を足すログで、上へ戻って読んでいる行が足すたびに数百行ずれた)。見ている行をそのままにします(このとき `onScroll` は `source: 'api'` で呼ばれます)。末尾までスクロールしているときは、これまでどおり末尾のままです(足した行が見えます)。
- `scrollToBottom()` などの命令的なスクロールで位置が変わらなかったとき(論理全高が 15,000,000px を超える表の末尾で、見える高さの小数のぶん 1px ずれるときなど)や、同じフレームの中で 2 回動かしたときに、次のユーザーのスクロール(ホイールなど)が `onScroll` に `source: 'api'` で届いていました(毎秒行を足して `scrollToBottom()` で末尾を追うログで、ホイールで上へ戻っても追うのを止められなかった)。命令的なスクロールで実際に起きた scroll イベントだけを `'api'` にします。
- 並べ替え中の表に末尾から行を足すと、毎回全件を並べ直していました(100 万行の文字列の列の並べ替えで 1 回 0.6〜0.9 秒)。編集と同じく、足した行だけを差し込みます(一度に 1,024 行を超えて足したときは全件)。
- 行だけで論理全高が 15,000,000px を超える表では展開行を描けないのに、展開のトグル(▸)が出たままで、押すと ▾ になるだけでした。トグルを出さず、`Enter` / `Space` でも開閉しません(`ctx.detail.expandable` も `false`)。絞り込んで行が減れば出ます。
- Tailwind CSS v4 とダークのテーマで、列フィルターの入力欄やメニューの中のボタンの文字が黒く、背景の暗いポップアップで読めませんでした(Tailwind の preflight が入力欄とボタンを `color: inherit` にし、body の文字色を受け継いでいた)。ポップアップ・メニュー・ツールパネルとフィルターの入力欄に文字色を指定します。
- 幅 560〜850px くらいのグリッドで、下部バーの選択範囲の集計の左側が切れ、「平均: 3,029,250」の「9,250」だけが見えて平均に読めることがありました。入りきらない項目は途中で切らずに丸ごと出しません(平均 → データの個数 → 合計の順に隠します)。
- 祖先の `transform: scale()` の中では、ドラッグの範囲選択・フィルハンドル・列幅のドラッグがポインタとずれ(倍率 0.8 で A1 から C3 へ引くと A1:C2、列幅は 100px 引いても 80px)、ドラッグ中の自動スクロールの下端もずれていました。倍率に合わせてポインタの下の位置で動きます。
- スマホの横向きなど高さの低い画面で、ツールパネルが画面の下にはみ出し、下の項目と「すべての列を初期状態に戻す」に届きませんでした。画面の中に収まるように上へずらし、高さを画面に合わせます(中の一覧がスクロールします。掴んで動かしたときは下に残る高さに合わせ、パネルの最小の高さが入らない位置へは下げません)。高さの上限は `classNames.popover` / `slotProps` の `max-height` で変えられます(これまでどおり)。
- 列メニューの「列の固定」の小メニューがタッチで開けず(iPhone ではタップでメニューごと閉じ、iPad では開いてすぐ閉じた)、マウスではホバーで開いた後のクリックで閉じていました。タップ・クリックで開き(閉じるのは別の項目へのホバー・`←`・メニューを閉じたとき)、キーボードでは `→` / `Enter` / `Space` で開いて先頭の項目へ、小メニューの中の `←` で閉じて戻ります。「列の固定」に `aria-haspopup="menu"` と `aria-expanded` を付けました。
- 列フィルターのポップオーバーで `Tab` を押し続けると、最後のボタンの次でページの先頭へ出て、ポップオーバーは開いたまま残りました(外へ出た後は `Escape` でも閉じない)。`Tab` / `Shift+Tab` はポップオーバーの中で回ります(最後の次は先頭)。ポップオーバーは `role="dialog"` と「列フィルター: (列名)」の名前を持ち、検索欄にも読み上げの名前を付けました。
- セルのエディタの入力欄に読み上げの名前が無く(axe の `label`)、ドキュメントに書いた「(列名) を編集」は枠の group だけに付いていました。組み込みの text / number / date / select のエディタの入力欄にも同じ名前を付けます。select エディタの入力欄は選ぶだけの combobox(`role="combobox"`)で、ハイライト中の候補を `aria-activedescendant` で指し、候補の一覧(`role="listbox"`)にも名前を付けました。dateSet のフィルターの年 / 月 / 日のチェックボックスにも名前を付けました。Testing Library の `getByLabelText('(列名) を編集')` は枠の group と入力欄の 2 つに当たるようになったので、`getByRole('textbox', { name: '(列名) を編集' })` か `getByRole('group', { name: … })` で取ってください。
- 検査 NG のセルのメッセージがマウスのホバーでしか出ず、タップやキーボードでそのセルを選んでも分かりませんでした。キーボード / タップ / クリックでそのセルがアクティブセルになったら(編集中を除く)メッセージをすぐ出します(別のセルへ移る・押す(タップで同じセルを押し直したときは閉じない)・スクロール・`Escape`・グリッドの外へフォーカスが移ると閉じる)。検査 NG のセルに `aria-invalid` を、メッセージ(とメモ)を `aria-description` で付けます。

## 1.0.0 — 2026-11-09

最初の安定版です。ここからは、壊す変更を major でだけ出します。消すものは、その前の minor で非推奨にしてから消します。版の上げ方と公開範囲は[バージョンと互換性](https://spreadsheet-grid.dev/docs/versioning)にあります。

### 削除

- エクスポートの scope `'all'` と `'visible'`(0.9.0 から非推奨)と、その型 `DeprecatedCsvExportScope`。`'all'` は `'view'` に、`'visible'` は `'rendered'` に書き換えてください(挙動は同じです)。型を通さずに渡したとき(JavaScript から、保存した設定からなど)は、開発ビルドでだけ警告して `'view'` として扱います。

## 0.65.0 — 2026-11-09

1.0 の準備です。公開する型を利用側の形で確かめるようにし、非推奨を知らせる仕組みを足しました。本番の JS はほぼ変わりません。

### 追加

- `/lite` の型 `GridFeature<K>`(機能の部品の型。`K` はその部品を入れる機能セットのキー)と `GridFeatureName`(機能セットのキー)。

### 変更

- `/lite` の機能の部品(`findFeature` など)の型を、中身の見えない `GridFeature<K>` にしました。`GridFeatures` は `{ [K in GridFeatureName]?: GridFeature<K> }` です。機能の組み合わせを注釈せずに export しても、`declaration: true` で d.ts を出せます(これまではエラー TS2742 / TS2883 になり、`GridFeatures` の注釈が要りました。番号は TypeScript の版で違います)。部品を違うキーへ入れると型エラーになります。
- React 版の上に作ったライブラリが、推論した型をそのまま export して d.ts を出したとき、core の内部のパス(`@ishibashi0112/spreadsheet-grid-core/internal/…`)が書かれないようにしました。列定義などの core の型は、core の入口 `@ishibashi0112/spreadsheet-grid-core` の名前で書かれます(`/ai` の `GridAskOptions` の `columns` も)。そうしたライブラリは、React 版と core を同じ版で `peerDependencies` に入れてください(pnpm では、core が直接の依存に無いと TS2742 / TS2883 になることがあります)。0.64.0 までで作った d.ts は作り直してください。
- `numberFormatter` の戻り値と `restoreColumnsFromState` の型引数の制約を、内部の型ではなく公開している型(`CellValueFormatterParams` など)で書くようにしました。使い方と受け取れるものは同じですが、型の表示や `ReturnType` / `Parameters` で見える形が変わります。
- 対応する TypeScript を 5.8 以上(`moduleResolution` は `bundler` か `nodenext`)と、README とドキュメント([バージョンと互換性](https://spreadsheet-grid.dev/docs/versioning))に書きました。公開する型は、TypeScript の下限と最新、React 18 / 19 の型で検査してから出します。
- 公開範囲の入口に、0.64.0 で足した `/locales/en` を書き足しました。

### 挙動の変化

- `/lite` の機能の部品の中身(内部の関数)が、型から見えなくなりました。部品は `features` に渡すためのもので、中身は内部の実装(公開範囲の外)ですが、型で中身を読んでいた場合は型エラーになります。
- エクスポートの scope `'all'` / `'visible'` を使うと、開発ビルドでだけ console に 1 回警告が出ます(下の「非推奨」)。

### 非推奨

- エクスポートの scope `'all'`(代わりは `'view'`)と `'visible'`(代わりは `'rendered'`)を 1.0.0 で消します(0.9.0 から非推奨)。挙動は今までどおりです。

## 0.64.0 — 2026-11-08

英語の UI に対応しました。既定は日本語のままです。

### 追加

- 英語の文言: 入口 `@ishibashi0112/spreadsheet-grid/locales/en` の `localeTextEn`(グリッド)と `gridAskLocaleTextEn`(`/ai` の AI バー)。`<SpreadsheetGrid localeText={localeTextEn} />` で、グリッドが自分で出す文言がすべて英語になります。別の入口なので、日本語のまま使うアプリの JS には入りません。日付の書き方(`yyyy/mm/dd`)と数の書き方は変わりません。
- `localeText` を、上部 / 下部のバーだけでなく、グリッドが自分で出すすべての文言(列メニュー・列フィルター・日付のカレンダー・ツールパネル・セル内検索・フィルハンドルのボタン・行グループの行・合計行の見出し・行が無いときの文言・serverSide の読み込み / 失敗のバー・エクスポートの小計・読み上げの名前とツールチップ・組み込みの検査のメッセージ)へ広げました。キーは API リファレンスの「文言(`localeText`)と英語」にあります。値は文字列(`{name}` の所が値に置き換わる)か、値を受け取って文字列を返す関数(英語の `1 column` / `3 columns` のように数で言い方が変わるとき。型 `GridLocaleTextTemplate`)です。文言を渡す prop(`noRowsText` / `noMatchingRowsText` / `globalFilterPlaceholder` / `totalRow.label`)を渡したときは、そちらが優先です。
- `GridAskBar` / `useGridAsk` の `localeText`(型 `GridAskLocaleText`)。入力欄・ボタン・知らせ・反映した条件のチップ・「使えなかった部分」の理由の文言を変えられます。
- core: 既定の文言の表(`DEFAULT_GRID_LOCALE_TEXT` / `DEFAULT_POPUP_LOCALE_TEXT` / 機能ごとの `DEFAULT_FIND_LOCALE_TEXT` など / `DEFAULT_GRID_ASK_LOCALE_TEXT`)、英語の表(`localeTextEn` / `gridAskLocaleTextEn`)、`formatLocaleText`。`createGridAskRequest` / `readGridAskAnswer` の `options.localeText`。

### 挙動の変化

- 展開トグルの列 / 行ドラッグのハンドルの列のセルがアクティブのとき、下部バーの番地を列の名前と行番号(「詳細 7」「移動 7」。英語は `Details 7` / `Move 7`)で出します。これまでは隣の先頭のデータ列と同じ文字(`A7`)で、どのセルか分かりませんでした。
- 開発時の console の警告を、言語によらず日本語の行と英語の行の 2 行にしました。
- 使い方の誤りの警告(serverSide での `getInvalidCells()` / `moveRow()`、clientSide での `refreshServerSide()` / `retryServerSideLoads()`、serverSide でのエクスポートの scope `'raw'` など)を開発時だけにしました(これまでは本番でも出ていた)。
- serverSide と行グルーピング / 行グルーピングとラベル行 / serverSide と auto-height / auto-height の行数の上限 / 展開行の高さの上限の 5 つの警告が、利用側の開発時に出るようになりました(これまではライブラリのビルドで消えていて、どこでも出ていなかった)。

### 修正

- 行ドラッグのハンドル列と展開トグル列だけをまたぐ範囲の番地を、両端の列の名前で出します(「移動 8:詳細 8」)。これまではデータのセルが無いのに「A8」と出ていました。
- 選択範囲の集計を、データ列のセルが 2 つ以上のときだけ出します。行ドラッグのハンドル列などからデータ列 1 つまで広げた範囲で、下部バーは「1 セル」なのに集計が出ていました。
- 行が 0 件のときの `selectRange()` / `selectCell()` / `setActiveCell()` は何もしません。これまでは無い 1 行目が選ばれ、`getSelection()` がその行を返していました。
- 狭い画面で、列メニューの「列の固定」の小メニューが画面の左の外へ出ていたのを、画面の中に収めました(ルートのメニューに重ねて開きます)。狭いグリッド(約 330px 未満)では、セル内検索のバーの入力欄を縮めてグリッドの中に収めます。
- 下部バーの選択範囲の集計が入りきらないときは、切れる端をぼかします(切れた数字を別の値と読み違えないように)。
- ツールパネルの並び替えのタブの昇順 / 降順のボタンに、読み上げの名前(`aria-label`)を付けました(日本語は「昇順」/「降順」。これまではボタンの文字の「↑ 昇順」)。

## 0.63.0 — 2026-11-08

実際にアプリを作って確かめたチェック(`docs/audits/2026-11-07/`)の残り(段階 2 の 22 件)と、DevBI(このライブラリを使うアプリ)からの報告の対応です。初期 JS(gzip)が約 10KB 増えます: 全部入り 約 119.8KB → 130.1KB、`/lite` 機能なし 約 64.6KB → 73.1KB、`/lite` + `standardFeatures` 約 83.7KB → 93.5KB(`/ai` は約 12.4KB のまま)。うち約 3.2KB は依存の `@tanstack/virtual-core` 3.19 のぶんで(「変更」を参照)、これまでの依存の範囲でも新しく入れると入っていたものです。

### 追加

- 列見出しの水平寄せ `GridColumn.headerAlign`(`'left' | 'center' | 'right'`。書かなければ列の `align` と同じ)。右寄せの見出しは並びが鏡写しになり、並べ替えの矢印とフィルターの印がラベルの左、ホバーで出る grip と ⋮ も左に出ます。中央は文字だけ中央です。CSS のクラス `.ssg-header-cell--align-right` / `.ssg-header-cell--align-center` も公開しました。
- 状態の初期値 `initialState`(列幅 / フィルター / ソート。`getState()` の値をそのまま渡せる)。最初の 1 回(マウント時)だけ使い、最初の描画・サーバーの描画・serverSide の最初の `getRows` から効きます。これまでは最初の描画の後に `applyState` を呼ぶしかなく、serverSide はまず条件なしで取りに行き、Next.js などでは URL から戻した絞り込みがサーバーの描画に載りませんでした。マウント時は `onStateChange` などを呼びません。列の並び / 表示 / 固定(`columns`)は使いません(保存した値から戻すときは、下の `restoreColumnsFromState` で作った列定義を `columns` に渡します)。
- 関数 `restoreColumnsFromState(columns, saved)`: 保存した状態(`getState()` の値)の列の並び / 表示 / 固定を列定義へ当てた新しい配列を返します(`applyState` と同じ規則)。`initialState` は列メタを使わないので、これまでは保存した列の並びを最初の描画から戻す方法が無く、同じ関数を自作する必要がありました。readonly の配列(`as const` の列定義など)も渡せます。
- ハンドル `applyRows(nextRows)`: 外からの変更(行の削除ボタンなど)を「元に戻す」の履歴に積んでから `onRowsChange` へ渡します。`rows` を外から差し替えると履歴が消えるので、これまでは外の変更を元に戻せませんでした。
- ハンドル `getRowNumber(rowKey)`: 行番号の列に出ている番号(1 始まり)を返します。ラベル行は数えないので、ラベル行があると `getViewRowIndex(rowKey) + 1` とは違います。ラベル行のキーと表示に無い行は `null` です。
- 文言の prop `localeText`(型 `GridLocaleText`)。今は上部 / 下部バーの文言で、変えたいキーだけを渡します(`{ rowCount: 'Rows: {shown} / {total}' }`)。英語にする例とキーの一覧は API リファレンスの「バーの文言」にあります。`derivedSummary` に、下部バーの列数の文字 `selectedColumnsText` を足しました。
- 開発時の警告: `/lite` の `createSpreadsheetGrid` をコンポーネントの中で呼び、描くたびにグリッドが作り直されている(選択・スクロール位置・編集中の値が毎回消える)ときに、`console.warn` で 1 回知らせます。本番のビルドには入りません。
- `labelRow` の `isLabelRow` を型ガード(`(row): row is Month => row.kind === 'label'`)で書くと、`getLabel` / `render` / `height` / `className` / `exportText` の `row` がラベル行の型になります(行の型を `Sale | Month` のような union にしたとき、中でもう一度絞らなくてよい)。型 `SpreadsheetGridProps` と `LabelRowOptions` に、省略できる 2 つ目の型引数(ラベル行の型。既定は行の型)を足しました。
- 複数行の text エディタ `editor: { type: 'text', multiline: true }`。改行を含む値を、中身に合わせて下へ伸びる入力欄で編集します(表の見える範囲の下端で止まり、その中でスクロール。行の間隔、1 行目の位置と、列の `wordBreak` / `lineBreak` による折り返しはセルと同じ)。`Enter` で確定、`Alt+Enter` と `Ctrl` / `⌘+Enter` で改行(Excel と同じ)。`enterKey: 'newline'` の列は `Enter` で改行し、`Ctrl` / `⌘+Enter` で確定します(型 `GridTextEditorEnterKey`)。これまでの 1 行の入力欄はブラウザが改行を消すので、改行を含む値を直して確定すると改行が無くなっていました(1 行の入力欄の動きは変わりません)。
- エクスポートの `includeGroupRows`(`exportCsv` / `downloadCsv` / `getExportData`)。行グルーピング中に、各グループの先頭へ小計の行(グループ元の列に「関東 小計」、集計のある列にそのグループの集計値)を入れます(帳票向け。scope `'view'` のときだけ。`isRowExportable` で除いた行は小計にも数えません)。`getExportData` の `rowKinds` に `'group'` が増えます(型の上でも。`rowKinds` を網羅して分岐している場合は `'group'` を足してください)。
- 行グルーピング中に、グループ元の列(表示から外れて自動グループ列に値が出る列)の列フィルターを画面から掛けられるようにしました。フィルターの管理パネルの「+ フィルターを追加…」に「地域(グループ化中)」のように出て、選ぶと自動グループ列の見出しの下にその列のフィルターが開きます。これまでは `applyState` でしか掛けられませんでした。
- 列メニュー(⋮)の「この列でグループ化」(階層の一番下に足す)と、グルーピング中の「グループ化を外す」(すべての階層)。列のどれかに `rowGroup` を書いている(`false` を含む)表だけに出し、`onColumnsChange` に `rowGroup` を変えた列定義を渡します(`onColumnsChange` の無い表と、集計のある列・表に出ている最後のデータ列には出ません)。グループ化を使わない表のメニューは変わりません。
- 縦の揃え `verticalAlign`(`'top' | 'center'`。グリッドの prop と `GridColumn.verticalAlign`。列が優先、型 `GridVerticalAlign`)。`autoHeight` で伸びた行で、セルの中身を上にそろえるか真ん中にするかを決めます。書かなければ今までどおり `autoHeight` の列は上、ほかの列は真ん中です。CSS のクラス `.ssg-body-cell--valign-top`(上にそろえたセル)も公開しました。
- `theme="class"`: 祖先の `class="dark"` か `data-theme="dark"` を CSS で見てダークにします(Tailwind / next-themes / shadcn/ui / HeroUI のように `<html class="dark">` でダークを切り替えるページ向け)。サーバーの描画から正しい色になり、ダークのページで白い表が一瞬出ません(これまでは `theme` に渡す値がハイドレーションまで決まらず、遅い端末で約 0.6 秒白い表が出ていました)。root と各ポップアップに公開契約のクラス `.ssg-theme-class` が付きます。ポップアップは `document.body` の直下に出るので、クラスは `<html>` か `<body>` に付けます。`GridAskBar` の `theme` も同じです。

### 変更

- React 版の依存の `@tanstack/virtual-core`(列の仮想化)の範囲を `^3.17.0` から `^3.19.11` にしました。これまでの範囲でも、新しく入れると 3.19 が入っていました。3.19 は前の版より約 3.2KB(gzip)大きく、ドキュメントの大きさの数字はこれまで 3.17 で測っていたので、3.19 で測り直しました。3.19 から、列の仮想化は見える幅をスクロール要素の `clientWidth` で読みます(3.17 までは `offsetWidth`)。jsdom のテストで寸法を自分で差し替えている場合は `clientWidth` / `clientHeight` も差し替えてください(`installJsdomLayoutStubs` はもともと差し替えています)。
- (型)行の型が union のとき、TypeScript 5.5 以上では `isLabelRow: (row) => row.kind === 'label'` も型ガードと推論されるので、`getLabel` などの `row` がラベル行の型に絞られます。`getLabel` の中でラベル行でない型を前提にした比較(`row.kind === 'sale'` など)を書いていると、型エラー(比較が常に偽)になります。その分岐は消してください(実行時の動きは変わりません)。

### 挙動の変化

- 展開行(`detailRow`)があるときの `Tab` の順番: 最終列の `Tab` は、その行のカードが開いていればカードの最初の入力欄などへ入り、カードの最後の要素でもう一度 `Tab` を押すとグリッドの外へ出ます。`Shift+Tab` はその逆順です(カードの最初の要素からはその行の最終列のセルへ、グリッドの後ろから戻るとアクティブセルの行のカードの最後の要素へ)。これまではブラウザの既定の順(DOM の順)で、画面の上の方にある別の行の開いたカードへ入り、すべてのカードを通ってから外へ出ていました。カードが開いている間は、最終列の `Tab` はセルの中のボタン(`renderCell`)も通らずに外へ出ます。カードが無いときは従来どおりです。
- 行グルーピングの自動グループ列のセルがアクティブのとき、下部バーの番地を見出しの名前と行番号(`地域 › 担当 3`)で出します。これまでは隣の先頭のデータ列と同じ文字(`A3`)で、どのセルか分かりませんでした。自動グループ列の中だけの範囲も `地域 › 担当 4:6` で出します(ほかの範囲の番地は従来どおり)。
- `autoHeight` の列は、値の改行どおりに折り返して表示します(これまでは改行が空白になって 1 行につながっていた。連続する空白は今までどおり 1 つに詰めます)。
- `autoHeight` の列のセルの箱を、ほかのセルと同じ行の高さにしました。中身はセルの中の要素 `.ssg-autoheight-content` に入り、その高さで行の高さを測ります(セルの中の構造が 1 段深くなります。`.ssg-body-cell--autoheight > span` のように直下の子を指す CSS を書いている場合は `.ssg-autoheight-content > span` にしてください)。1 行に収まる行では `autoHeight` の列の文字も真ん中にそろい、隣のセルより約 4px 上に見えていたずれが無くなります。
- 行グルーピング中のエクスポート(CSV / TSV / `getExportData`)に、表示から外れているグループ元の列(地域・区分など)を先頭に入れるようにしました。これまでは「担当, 金額」のような列だけになり、どの行がどのグループか分かりませんでした。scope `'view'` / `'raw'` / `'rendered'` と行の選択が対象で、セル / 列の選択は選んだ列のままです。
- 行番号の列(行ヘッダー「#」)を、左固定列が無い表でも左に固定しました。横にスクロールしても流れません(Excel の行見出しと同じ。これまでは一緒に流れて見えなくなっていた)。見た目はスクロールしていないときは変わりません。DOM では行番号が左のペインの行に入るので、行(`.ssg-body-row`)が左のペインと中央のペインに 1 つずつ描かれます(左固定列がある表と同じ形)。jsdom のテストで行を数える / n 番目の行のセルを引いている場合は、`[data-pane="center"].ssg-body-row` にしてください(属性 `data-pane` を公開の契約に入れました)。`rowHeaderWidth: 0` の表は今までどおりです。
- 行グルーピング中、左固定列がある表では自動グループ列も左に固定します(展開トグル列と同じ。これまでは左固定列の裏へ流れていた)。左ペインの中では先頭(行番号の右隣)に入ります。
- 行グルーピング中に集計のある列(`aggFunc`)で並べ替えると、グループもその集計値の順に並ぶようにしました(金額の降順なら合計の大きいグループが上)。これまでは各グループの最初の行が出てきた順でした。並べ替えの条件にその階層のグループ元の列が先にあれば、今までどおりその列の順です。`manualSorting` では並べ替えません。
- 行グルーピング中のグループ元の列のフィルターを、フィルターの管理パネルとチップバーで「(非表示列)」ではなく「(グループ化中)」と出し、✎(チップバーはラベル)で自動グループ列の見出しの下に開き直せるようにしました(これまでは × で外すことしかできなかった)。
- 行グルーピングのグループ行の集計を、合計行と同じ書式にしました(これまでは素の値で「4115.333333」「6220」と出ていた)。列に `valueFormatter` が無ければ数値は桁区切り + 小数 4 桁まで(カスタムの `aggFunc` の数値も同じ。文字列はそのまま)、`count` は件数で、合計以外(平均 / 最小 / 最大 / 個数)は値の前に種類を小さく出します(「平均 4,115.33」)。`valueFormatter` のある列は今までどおりその書式です(`count` を除く。カスタムの `aggFunc` が文字列を返したときは、合計行と同じく `valueFormatter` を通さずにそのまま出します)。グループの件数も桁区切り(「(6,220件)」)にし、列幅に収まらない集計値は合計行と同じく末尾を「…」にしてツールチップで全文を出します(これまでは右寄せの値の左が「…」なしで切れ、`¥689,661,632` が `9,661,632` のように別の数に読めていた)。
- 上部 / 下部バーの文言を日本語にしました(メニューやツールチップは日本語なのに、バーだけ英語が混ざっていた)。「Rows: 120 / 120」→「行 120 / 120」、「Columns」→「列」、「Filter: Global("abc") + 2列」→「絞り込み: 「abc」 + 2 列」、「Sort: 金額 (降順)」→「並び替え: 金額(降順)」、「Active: B3」→「セル B3」、「Selection: B3 - D5」→「範囲 B3:D5」、「Cells: 9 / Rows: 3」→「9 セル / 3 行」、「Cols: 3」→「3 列」。範囲は Excel の参照の書き方(1 セルなら `B3`、行は `3:5`、列は `B:D`。これまでは `B3 - B3` / `Row 3 - 5` / `Col B - D`)です。何も表さない「Toolbar」の見出し(`.ssg-bar-title`)は消しました。`renderTopBar` / `renderBottomBar` の `ctx.derivedSummary` の文字も同じく変わります。前の英語のままにしたいときは `localeText` に英語の文言を渡してください(API リファレンスの「バーの文言」に例があります)。
- `align: 'right'` / `align: 'center'` の列は、列見出しも右 / 中央に寄るようになりました(これまでは常に左)。前の見た目のままにしたい列には `headerAlign: 'left'` を書いてください。右寄せの見出しはホバーで出る grip と ⋮ が左端に出るので、ホバー中に見出しの左端を押すと列メニューが開きます(左寄せの列の右端と同じ)。
- 列メニュー・列フィルター・右クリックメニュー・select エディタの候補・ツールパネル・ツールチップ・列 / 行のドラッグのゴースト・フィルハンドルのメニューなど、`document.body` の直下に出す部分に、表で決めた CSS トークン(`--ssg-*`)が届くようにしました。これまでは `.ssg-root { … }` や `className` のクラス、祖先のセレクタ(`.card .ssg-root { … }`)、祖先の変数(`var(--card-bg)`)で決めた色がこれらには届かず、既定の色で出ていました。開いたときに表の値を写し、メニューやパネルを開いている間は `<html>` / `<body>` の属性(ダークモードのクラスなど)や OS の配色が変わったときにも写し直します。ポップアップの側だけで変えている指定(`.ssg-menu-panel { … }` や `classNames.popover` の `style`)と、密度の寸法(ポップアップは `density` の対象外)は写しません。どの要素にも同じ値を書いている場合(テーマビルダーの出力など)は見た目は変わりません。

### 修正

- `autoHeight` の列が 2 つ以上ある行で、中身の短い方のセルの下の枠線が行の途中に出ていました(セルの箱が中身の高さだったため)。今はどのセルも箱が行の高さです。
- `/lite` で `filtering` を入れていないグリッドに、`enableColumnFilter={false}` を書いても列の `filterType` の開発時の警告が出ていました(列定義を機能違いのグリッドで共有すると消せなかった)。今は出しません。
- 行の高さを中身に合わせる列(`autoHeight`)のある短い表で、下の方を見ているときに幅を狭めると、見ていた行がずれてアクティブセルが画面の外へ出ていました。行が伸びた分だけ位置を合わせ直すとき、まだ前の全体の高さのスクロールの上限で止められていたためです。今は描き直した後に合わせ直します。
- 列メニュー・列フィルター・右クリックメニュー・ツールパネル・フィルハンドルのメニューを開いたまま、クリック以外(`element.click()` やキーボードのショートカット)で `display: none` のタブへ切り替えてグリッドを隠すと、別の画面の上に残っていました。今はグリッドが隠れたら閉じます。
- 列幅の自動調整(`autoSizeColumns` / 列メニューの「この列の幅を自動調整」「すべての列の幅を自動調整」/ 見出しの境界のダブルクリック)のあと、いちばん長い値の末尾が「…」で切れることがあったのを直しました。実際のセルで測った幅を整数に丸めて使っていたため、列幅が最大 0.5px 足りませんでした。測った幅に 1px 足すので、自動調整した列は今より 1px 広くなることがあります(合計行の表示も同じです)。
- 展開中の行(`detailRow`)を `rows` から消しても、そのキーが `getExpandedDetailRowKeys()` に残り、`onExpandedDetailRowKeysChange` も呼ばれていませんでした。今は消した行のキーを外して知らせます。同じキーの行を足し直しても閉じたままです。`rows` を読み込む前に `setDetailRowExpanded()` で戻したキーは、その行が来るまで残ります(serverSide は対象外)。
- 行グルーピングの自動グループ列の幅を変えても、`columns` を渡し直すたび(インラインの `columns={[...]}` の再描画を含む)に既定の幅へ戻っていました。今は自動グループ列など、グリッドが足す列の幅も残します(`applyState` で戻した幅と同じ扱い)。
- `Ctrl+A`(Mac は `⌘+A`)と左上の角で全体を選んだ後のアクティブセルを、最初のデータのセルにしました。これまでは左上のセルに置いていたので、行ドラッグのハンドル列や展開トグル列があるとその列に、先頭がラベル行ならラベル行に枠が乗っていました。選ばれる範囲(表の全体)は変わりません。
- アクティブセルが無いとき(表を開いた直後など)に行番号を押すと、アクティブセルの枠がその行の最初の列に乗っていました(行ドラッグのハンドル列や展開トグル列があるとその列に)。列見出しを押したときも同じく最初の行に乗り、先頭がラベル行ならラベル行に乗っていました。今は行番号では最初のデータの列、列見出しでは最初のデータ行に置きます。選ばれる行 / 列は変わりません。
- ラベル行を縦スクロールで固定する表(`labelRow.sticky`)で、アクティブセルを上へ動かすと(`↑` / `PageUp` / `Ctrl+Home` など)、その行が固定した見出しの裏に隠れていました(`Ctrl+Home` では最初の行がすべて隠れ、枠も見えない)。ハンドルの `scrollToRow` / `scrollToCell` の `'start'` と、上へ動かす `'auto'` も同じでした。今は固定した見出しの下に置きます。
- 見える高さより背の高い行(`autoHeight` の長い文など)へ `↓` などで下へ動くと、行の下端に合わせてスクロールしていたので、書き出しが見えませんでした。今は行の上端に合わせます(Excel と同じ。ハンドルの `scrollToRow` / `scrollToCell` の `'auto'` も同じ)。
- `applyState` に渡した `columns`(列メタ)に同じ `key` が重なっていると、その列が二重に並んでいました(見出しも本体も。手で書いた / 壊れた保存値のとき)。今は最初の 1 つだけ使います(`restoreColumnsFromState` も同じ)。
- ハンドルの `selectCell` / `setActiveCell` でラベル行(`labelRow`)を指すと、アクティブセルの枠がラベル行に乗っていました(下部バーの番地は次のデータ行の番号で、`↓` を押しても同じ番地のままでした)。今は下のデータ行(無ければ上)へ寄せます。`selectRange` の `range.start` がラベル行のときは、範囲はそのままで、アクティブセルだけを範囲の向きのデータ行へ寄せます。範囲がラベル行だけのときは、寄せたデータ行の同じ列の範囲にします。
- 行番号を `Shift` を押しながら押しても、押した行だけが選ばれていました(ドラッグとセルの `Shift`+クリックは広がる)。今は今の行の範囲の起点(無ければアクティブセルの行)から押した行までを選びます(`enableRowSelection` の表のチェックボックスの行選択は今までどおり)。
- 展開行のカードの中にフォーカスがあるまま閉じると(キーボードでカードの「閉じる」= `collapse()` を押すなど)、カードと一緒にフォーカスが消えて `body` へ落ち、その後の `↓` も `Tab` も表に届きませんでした。今はその行のセル(列はアクティブセルの列)をアクティブセルにしてフォーカスを表へ戻し、そのセルが見える範囲の外なら見える位置までスクロールします(ハンドルの `setDetailRowExpanded(key, false)` / `collapseAllDetailRows()` で閉じたときも同じ)。

## 0.62.0 — 2026-11-07

実際にアプリを作って確かめたチェック(`docs/audits/2026-11-07/`)で見つかったものの修正です。直した分だけ初期 JS(gzip)が増えます: 全部入り 約 115.2KB → 119.8KB、`/lite` 機能なし 約 61.9KB → 64.6KB、`/lite` + `standardFeatures` 約 80.4KB → 83.7KB。

### 追加

- 命令的 API に `focus()` / `startEditing(viewRowIndex, colIndex)` / `getViewRowIndex(rowKey)` / `getColIndex(columnKey)` を足しました。`focus()` はグリッドへフォーカスを戻し(右クリックメニューから開いたモーダルを閉じた後など。`imeDirectInput` 有効時は入力受けへ)、`startEditing` はそのセル(引数なしの `startEditing()` はアクティブセル)の編集を `F2` と同じく始めます(始めたら `true`)。`getViewRowIndex` / `getColIndex` は行キー / 列キーから今の表示の位置を返します(並べ替え中に足した行を `rows.findIndex` で選ぶと別の行になっていました)。
- 列メニューをキーボードで開けるようにしました。アクティブセルで `Alt+↓`(Mac は `Option+↓`)を押すと、その列の列メニューを見出しの下に開き、先頭の項目にフォーカスを移します。メニューの中は `↓` / `↑` / `Home` / `End` で項目を移り、`Enter` / `Space` で実行、`Escape` / `Tab` で閉じてグリッドへ戻ります(マウスで開いたときも同じキーで動きます)。支援技術から `⋮` を押したとき(ポインタの押下を伴わない click)も開くようにしました。列メニューの無い合成列(自動グループ列など)や `enableColumnMenu={false}` では、これまでどおりの `↓` です。
- `applyState` の引数の型 `GridStatePatch` を足しました(下の「挙動の変化」)。
- `/ai` から `isGridAskColumnsChanged` / `isSameGridAskView` を出しました(core からは出ていました)。core の関数で反映するときに、隠した列が変わらなければ `columns` を外して `applyState` に渡すために使います(そのまま渡すと、聞いている間に手で隠した列が戻ることがありました。ドキュメントに例を足しました)。
- `useGridAsk` の `submit` が、答えを読めたら `true`、失敗・止めた・聞かなかったときは `false` で終わるようにしました(これまでは値なし)。`session.phase` に `'changed'`(反映したあと表が手で変わった)を足しました。
- `GridAskBar` / `useGridAsk` の `columnHints` に列に無いキー(打ち間違い)があると、開発時に console へ警告するようにしました(`false` で隠したつもりの列が AI に送られていました)。
- `getValue` だけで `setValue` の無い列(計算列)へ書き込み、行に無いプロパティ `row[key]` が足されるときに、開発時に列ごとに 1 回 console へ警告するようにしました(表示は `getValue` のままで変わらないため。編集させないなら `editable: false`、書き戻すなら `setValue`)。

### 挙動の変化

- 下部バーの番地(Active / Selection)と件数(Cells / Rows)、`slotContext.derivedSummary.selectionStats` で、ラベル行を数えないようにしました。行ヘッダーの番号と同じ番号になります(これまでは行番号 1 の行が「B2」と出ていました)。上部バーと下部バーの「Columns: 表示中 / 全体」と、選択の列数とセル数(Cols / Cells。`Ctrl/Cmd+A`・範囲・列・行の選択)も、行ドラッグのハンドル列・展開トグル列・自動グループ列を数えないようにしました(6 列の表で「7 / 6」、展開行のある 7 列の表で `Ctrl/Cmd+A` が「Cols: 9」と出ていました)。
- 行グルーピングで、グループ行のセルを押すとそのセルがアクティブセルになるようにしました(これまではアクティブセルが前のセルに残り、そのまま `Enter` を押すと前のデータ行のセルの編集が始まっていました)。押してから `Enter` / `Space` でそのグループを開閉できます。
- `Shift` を押しながらセルを押すと、今の範囲の起点(範囲が無ければアクティブセル)から押したセルまでを選ぶようにしました(これまでは押したセルだけの選択になっていました)。`enableRangeSelection={false}` では従来どおりです。
- 行グルーピング中のグローバルフィルターが、グループ元列(`rowGroup` の列)の値も探すようにしました(これまでは表示から外れたグループ元列を探さず、「関東」で 0 件になっていました)。
- ツールパネルの「列」タブで、グループ元列を「(グループ化中)」として出し、表示 / 非表示を切り替えられないようにしました(これまでは表示中に見え、チェックを外しても何も変わりませんでした)。
- 展開行のトグル(▸ / ▾)を押しても、アクティブセルと選択を動かさないようにしました(これまではトグル列がアクティブセルになり、`onActiveCellChange` に `null` が来ていました)。
- 展開トグル列のセルで `Enter` / `Space` を押すと、展開行を開閉するようにしました(これまではキーボードで開閉できませんでした)。
- Excel と同じキー操作を足しました(編集していないとき。`Shift` で範囲を広げる): `Ctrl/Cmd+矢印` でその向きの表の端へ(これまでは 1 つだけ動いていました)、`Home` / `End` で行の先頭 / 末尾の列へ、`Ctrl/Cmd+Home` / `Ctrl/Cmd+End` で先頭 / 末尾のセルへ、`PageUp` / `PageDown` で 1 画面ぶん上 / 下の行へ。端の行はラベル行を飛ばし、先頭の列は行ドラッグのハンドル列と展開トグル列を飛ばします。
- `Shift`+矢印で範囲を広げるとき、今の範囲の終わりから動かすようにしました(これまではマウスのドラッグで選んだ範囲でもアクティブセルから数え直し、範囲が縮んでいました)。キー操作だけで広げた範囲はこれまでどおりです。
- アクティブセルが無いとき(`Tab` でグリッドに入った直後など)の最初の矢印 / `Tab` / `Enter` / `PageUp` / `PageDown` は、先頭のセルに止まるようにしました(これまでは `↓` で 2 行目、`→` / `Tab` で 2 列目へ行き、`Enter` は何もしませんでした)。
- 列見出しの `⋮`・グループ行の開閉ボタン・展開トグルを `Tab` の順番から外しました(`tabindex="-1"`)。最終列で `Tab` を押すと、これまでは見出しの `⋮` を 1 つずつ渡ってからグリッドの外へ出ていました(12 列なら 13 回)。キーボードで列メニューを開くには、アクティブセルで `Alt+↓` を押します(「追加」)。展開行のカードの中の入力欄やボタンには、これまでどおり `Tab` で止まります(開いているカードを上から順に通ってから外へ出ます)。
- 右クリックメニューを開いている間、`↓` / `↑` / `Home` / `End` で項目の間を移り、`Enter` / `Space` で実行、`Tab` で閉じるようにしました。これまでは `↓` で後ろのグリッドがスクロールしてメニューが閉じ、続けて右クリックすると 1 行下のセルが対象になっていました。
- 列フィルターのポップオーバーで、一覧のチェックボックスやボタンにフォーカスがあるときも `Escape` で閉じるようにしました(これまでは入力欄にフォーカスがあるときだけ閉じていました)。日付の入力欄やそのカレンダーのボタンにフォーカスがあるときは、カレンダーが開いていればカレンダーだけを閉じます(ボタンからでも閉じるようにしました)。
- 列フィルターのポップオーバーに出ていた「フィルター種別: number」のような内部の種別名の行を消しました。
- 列見出しの `⋮` の読み上げ名(`aria-label`)を「`<列名> の列メニュー`」(列名の後ろに半角の空白。例: `数量 の列メニュー`)にしました(これまではどの列も「列メニュー」で区別できませんでした)。ツールチップは「列メニュー」のままです。`aria-label="列メニュー"` で探しているテストは `[data-ssg-tooltip="列メニュー"]` などに変えてください。
- `applyState` は、渡したスライスだけを変え、省略した(`undefined` の)スライスを今のまま残すようにしました(これまでは `{ sort }` だけ渡すと列幅とフィルターが既定へ戻っていました。ドキュメントの「互換な部分形」とも食い違っていました)。`filters` も `globalText` / `columnFilters` の片方だけ渡せます。引数の型は新しい `GridStatePatch` です(`getState()` の値はそのまま渡せて、これまでどおり全部置き換わります)。省略したスライスを既定へ戻したいときは、`{ sort: [], columnWidths: {}, filters: { globalText: '', columnFilters: {} } }` のように空の値を渡してください。
- `applyState` は、今の `columns` に無い列の幅・列フィルター・ソートを捨てるようにしました(開発時に警告します。自動グループ列などグリッドが足す列の幅は残します)。これまでは古い保存状態を戻すと消えた列のフィルターが残って 0 件になり、チップにもフィルターの管理にも出ないので画面から外せませんでした。列定義を読み込む前に `applyState` を呼ぶと、その列のフィルターも捨てられるので、列定義を渡してから呼んでください。
- `applyState` の直後に `getState()` を呼ぶと、渡した値を返すようにしました(これまでは再描画まで前の値を返していました)。
- SSRM の書き戻しで、保存中にリフレッシュ(`refreshServerSide()` / `serverSideRefreshToken`)やフィルター / ソートの変更をしたとき、保存の決着を待ってから(最大 3 秒)取り直すようにしました。これまでは保存中の編集を捨ててすぐ取り直していたので、「行を足して `refreshServerSide()`」のような使い方で直前の編集が古い値で表示され、後で保存が失敗しても知らせていませんでした。待っている間に決着した保存の失敗も、保存失敗バー / `onServerSideWriteError` で知らせます(待っている間の行はスケルトンなので、セルの ✓ / ✕ の印は出ません)。待つのは最大 3 秒で、過ぎたら待たずに取り直し、その後に保存が成功したら、見えている範囲をもう一度取り直します(取り直した行がサーバーへ反映する前の古い値で、そこに ✓ が付くことがあったため。行は出したまま差し替えます)。
- SSRM の書き戻しで、後から同じセルを変えた編集で上書き済みの変更の保存が失敗したときは、保存失敗バーを出さず `onServerSideWriteError` にも渡さないようにしました(一部のセルだけ上書き済みなら、元に戻したセルだけを渡します)。渡す `row` は、今の表示の行(同じ行の新しい編集の値を含む)に元に戻した変更を当てた行にしました。これまでは値は新しいままなのに「値を元に戻しました」と出て、`params.updates` の古い値を再送すると新しい値を上書きしていました。
- フィルターのチップバー・フィルターの管理・`/ai` のチップで、select / set の値を表示名(`filterOptions` / select エディタの選択肢。無ければ値のまま)で出し、数の条件(number / numberSet)と numberSet で選んだ数に列の `valueFormatter` を当てるようにしました(これまでは「"mansion" に一致」「100000 以下」のように値のまま出ていました。列フィルターのポップオーバーは表示名でした)。
- `GridAskBar` で、答えを読めたら入力欄を空にするようにしました(考えている間に書き換えていれば残し、失敗したときは残します)。これまでは送った文が残り、続けて打つと前の文につながって送られていました。
- `GridAskBar` で、反映したあとに表を手で変えたら(チップバーの ×・グローバル検索・`applyState` など)、チップと「元に戻す」を下げて「表の条件が変わったので…」と知らせるようにしました(クリック / キー操作の後と 1 秒ごとに確かめます)。これまでは古いチップが押せるまま残り、押して初めて知らせていました。
- date 列に数字だけの文字列(Excel の日付のシリアル値「45678」、「5」、年だけの「2026」)を貼り付け / 確定したときは、日付に直さず文字列のまま入れるようにしました(読めない値と同じ扱い。`validate` の印が付きます)。これまでは Chrome で「45678」が `45678-01-01`、「5」が `2001-05-01` になっていました。`45678/1/2` のように年が 4 桁にならない文字列も同じです。
- **型の変更**: `valueFormatter` の引数の `row`(`CellValueFormatterParams<T>['row']`)を `T | undefined` にしました。グループ行の集計値と合計行の値を整形するときは元の行が無く、これまでも `undefined` が渡っていました(型が `T` だったので、型のとおり `row.x` と書くとその列でグリッドごと落ちていました)。`row` を読む formatter は `row?.x` と書いてください(TypeScript では書き直すまで型エラーになります)。

### 修正

- 行ドラッグで離した後、行のホバーの印が掴んだ行の元の位置(そこへ来た別の行)に残っていたのを直しました。離したらホバーを外します(`onHoveredRowChange` に `null`。ポインタが別のセルへ入ると付き直します)。
- select / date エディタで `End` を押すとグリッドが最下行までスクロールしてエディタが画面の外へ出ていたのと、どのエディタでも `PageUp` / `PageDown` でグリッドがスクロールしていたのを直しました。select エディタでは `Home` / `End` で先頭 / 末尾の候補、`PageUp` / `PageDown` で 8 件ずつ移ります。
- `rowDragMotion="live"` で展開中の行を掴むと、詳細パネルの帯が元の位置に残り、退避した後ろの行を覆っていたのを直しました。掴んだ行のパネルはポインタに付いてきて、退避する行のパネルも一緒に退避します。確定したあとはパネルも行と一緒に新しい位置へ滑ります。展開中の行を下へ引くときは、空く隙間が掴んだ行 + パネルと重なるよう、パネルの下端の位置で落とす位置を決めます(ポインタの位置で決めると、隙間がパネルの高さぶん上にずれ、間の行がパネルの裏に隠れていました)。
- `labelRow` と `validate` を一緒に使うと、`getInvalidCells()` がラベル行を不正なセルとして返していたのを直しました(画面には印が出ていませんでした)。
- `filterType: 'auto'` の列の種別を推定するときに、ラベル行の値も数えていたのを直しました(ラベル行の見出しの文字がその列に入っていると、数値や日付の列が文字の列として推定されていました)。
- set / textSet の列フィルターで、`rows` から集める候補にラベル行の値が入っていたのを直しました(ラベル行の空の値で「(空白)」も出ていました)。
- `applyState` でフィルターと並べ替えを一度に渡すと、並べ替えだけの画面が 1〜2 フレーム出てから絞り込まれていたのを直しました(1 回の再描画で両方が出ます)。
- `/lite` で `filtering` を入れていない構成で `applyState` にフィルターを渡すと、効いていないのに上部 / 下部バーに「Filter: 1列」と出て、列見出しにも「フィルター適用中」の印(漏斗とアクセント色)が付いていたのを直しました(「Filter: なし」のままで印も付きません。状態には残ります)。
- CSS の中で `@import '@ishibashi0112/spreadsheet-grid/style.layer.css'` と書くと、Tailwind CSS v4(`@tailwindcss/vite`)でグリッドの CSS が丸ごと消えていたのを直しました(中の 1 行の `@import url("./style.css") layer(ssg-base)` が取り込んだ先の途中に残って捨てられ、相対のパスも利用側のフォルダから探されていた)。`style.layer.css` を、`style.css` の全体を `@layer ssg-base { … }` で包んだファイルにしました(効き方は同じ)。
- 命令的 API の読み取り(`getActiveCell` / `getSelection` / `getSelectedRows` / 行選択の読み取り / `getExpandedDetailRowKeys`)を、`selectCell` / `setActiveCell` / `setRowSelection` などの直後に同じ処理の中で呼ぶと、次の描画まで 1 つ前の値を返していたのを直しました。
- 編集中に外からの更新で行の並びが変わったとき、`onActiveCellChange` が「同じ位置に来た別の行 → 編集中の行」と 2 回呼ばれていたのを直しました。付いていった後の編集中の行だけを 1 回通知します。
- `const f = numberFormatter()` のように型引数なしで作ったフォーマッタを `GridColumn<Row>` の `valueFormatter` に渡すと型エラーになっていたのを直しました(行の型の違う列でも使い回せます。`numberFormatter<Row>()` はこれまでどおりです)。
- SSRM の書き戻しで、保存中のセルをスクロールで画面の外へ出して戻すと、保存中の印(`showSaveStatus`)が消えていたのを直しました。
- custom エディタ(`editor: { type: 'custom' }`)の中身がクリックを受けず、ボタンや入力欄を押しても下のセルに当たっていたのを直しました(枠の `pointer-events: none` を中身が継承していた。中身の要素へ特異度 0 で `pointer-events: auto` を当てるので、利用側のクラスの指定はそのまま勝ちます)。

## 0.61.0 — 2026-11-06

1.0.0 の前の最終チェック(`docs/audits/2026-11-05/`)で見つかった不具合の修正と、0.60.0 で非推奨にした core の旧サブパスの削除です。React 版の公開 API(props / 型 / ハンドル / CSS のクラスとトークン)は変えていません。

### 挙動の変化

- 行ドラッグのハンドル列・展開トグル列・自動グループ列(ライブラリが足す列)を、コピーと貼り付けの列に数えないようにしました。これまではコピーした TSV の先頭に空の列が入り、Excel に貼ると 1 列ずれていました。貼り付けでも、これらの列のセルから貼ると先頭のデータ列から書きます(エクスポート・選択範囲の集計・フィルハンドルと同じ扱いです)。
- エディタを開いて何も変えずに確定したとき(F2 → Enter、ダブルクリック → 別の場所を押す など)は、値を書き直さず `onRowsChange`(SSRM では `dataSource.updateRows`)も呼ばず、undo の履歴も積まないようにしました。これまでは date 列で時刻が消える(`2026-07-14T09:30:00Z` → `2026-07-14`)、date 列の読めない値が `null` になる、text の列で数値 `5` が文字列 `'5'` になる、などで値が変わっていました。Enter / Tab での移動は従来どおりです。
- number 列を英字など数値にならない文字から打ち始めたときは、エディタを `type="text"` で開いてその文字を見せるようにしました。これまでは欄が空に見えるのに、Enter でその文字が書かれていました(Chrome の console にも警告が出ていました)。数値の文字列の値(`'1,234'` / `'１２'`)を F2 で開いたときは、半角の数値(`1234` / `12`)で開きます(これまでは空に見えていました)。
- Enter で確定した後の移動(`editorEnterMove`)で、ラベル行に止まらず同じ向きに読み飛ばすようにしました(↑↓ のキーと同じ。先がラベル行だけなら確定した行に留まります)。これまではラベル行に止まり、続けて打った文字が捨てられていました。
- custom エディタで、編集が終わった後(確定 / 取消 / 別のセルの編集が始まった後)に前の編集の `ctx.commit` / `ctx.cancel` を呼んでも何もしないようにしました(`ctx.commit` は `{ status: 'noop' }` を返します)。これまでは、サーバーで検査してから確定する作りなどで、取消のあとに始めた別のセルの編集へ遅れて届いた値が書かれていました。
- 行グルーピング中も、グループ元列(`rowGroup`)のソートと列フィルターが効くようにしました(ドキュメントどおり、グループ元列をソートするとグループごと並び替わり、列フィルターで絞るとそのグループだけになります)。これまでは `applyState` などで掛けても黙って無視されていました。並び替えの管理パネルの列の候補にグループ元列が入り、自動グループ列は入らなくなりました。グループ元列のフィルターは、フィルターの管理パネルとチップバーに非表示の列と同じく「(非表示列)」として出ます。
- フィルハンドルで数値の文字列(`'1.50'` など)を連続データで埋めるとき、小数の桁を元の値の最大の桁にそろえるようにしました(`'1.50'`, `'1.75'` → `'2.00'`, `'2.25'`。これまでは `'2'`, `'2.25'`)。元が整数の文字列だけのときは変わりません。
- セル内検索(`find`)の対象から、チェックボックスのエディタの列と、データバーの `showValue: false` の列を外しました(画面に出ていない `true` / `false` や数値にヒットしていました)。`renderCell` の列は従来どおり対象です。

### 修正

- 左右に固定した列(`pinned`)で ↓ / Enter などで動いたとき、縦にスクロールして追従しなかったのを直しました。アクティブセルが画面の外へ出たまま、見えないセルに打ち込めていました。中央の列と同じく、`Ctrl/Cmd+A` や固定列の見出しを押してアクティブセルの行が画面の外にあるときも縦にスクロールします。
- 編集中にアクティブセルが動いたとき(blur で閉じない custom エディタで編集中に別のセルを押した、編集中に `selectCell` を呼んだ)、エディタだけが動いて中身と書き込み先は元のセルのままだったのを直しました。エディタは編集中のセルに重ねたままにします。
- SSRM の書き戻しで、同じ行への書き込みが重なったときの不具合を直しました。(1) 新しい書き込みの成功が先に届き、古い書き込みの成功が後から届くと、新しく確定した値が古い値に戻っていました(次の編集の `row` / `previousRow` にも古い値が入っていました)。(2) 古い書き込みが失敗しても、同じ行の新しい書き込みが保存中だと失敗した値が残り、「値を元に戻しました」と出るのに戻っていませんでした。確定はその書き込みで変えたセルにだけ効くようにし、失敗した書き込みのセルだけを戻します。保存状態の印(`showSaveStatus`)も、同じセルの新しい書き込みが保存中か先に確定していれば、古い書き込みの完了 / 失敗で変わらなくなりました。
- SSRM の `dataSource.getRows` / `updateRows` が Promise を返す前に同期で throw したとき、例外がそのまま外へ出ていたのを直しました(最初の読み込みではグリッドごと落ち、ブロックが取得中のまま残っていました)。reject と同じに扱い、エラーバー / 保存失敗バーを出します。
- `/lite` の `createSpreadsheetGrid` で serverSide の機能を入れずに `dataSource` を渡したとき、`refreshServerSide()` / `retryServerSideLoads()` の開発時の警告が「clientSide(rows)モードでは」とだけ書いていて分かりにくかったのを、`serverSide: serverSideFeature` が要ることも書くようにしました。
- Safari で、IME の変換を確定する Enter がセルの確定(下へ移動)に、変換を取り消す Escape が編集の取り消しになっていたのを直しました(Safari は確定の keydown を `isComposing` ではなく `keyCode` 229 で送るため)。セル内検索の「次へ」、列フィルターの検索欄と日付の入力欄、`imeDirectInput` の入力受けも同じです。
- `rowDragMotion="live"` で `rowKeyGetter` を渡していないとき、行を離した後の画面の並びがデータの並びとずれていたのを直しました(見えている行と、クリックや入力で書き換わる行が違っていました)。離した後の滑り込みも、`rowKeyGetter` が無いと別の行の位置から始まっていました(`'ghost'` でも同じ)。
- 行をドラッグしている間に行の並びが外から変わったとき(ポーリングで先頭に行が届いた など)、離すと掴んだ行ではなく同じ位置の別の行が動いていたのを直しました。掴んだ行を今の並びで探して動かし、消えていればドラッグを取り消します(`rowKeyGetter` が無いときは行の数が変わったら取り消します)。
- 行 / 列をドラッグして離したのに利用側が並びを反映しなかったとき(`onRowsChange` / `onColumnsChange` で断った、後から反映する など)、後で無関係に行や列が動いたときに古い位置から滑っていたのを直しました。滑り込みは離した直後の描画だけで行い、利用側が後から(非同期に)並びを反映したときは滑らずに新しい並びになります(`rowDragMotion="live"` では離したときに元の並びへ戻ってから反映を待ちます)。
- `applyState` に壊れた列フィルター(`{ kind: 'text' }` のように値の無いもの、値が文字列でないもの、number の `raw` が無いもの など)を渡すと、絞り込みで例外になりグリッドごと落ちていたのを直しました。形の合わない列フィルターは捨てます。
- set フィルターに今の候補に無い値(データから消えた値、保存した状態の値)が残っているとき、チェックを足しただけでフィルターが外れる / 外しただけで全行が消えることがあったのを直しました。「すべて選択 / 0 件」の判定に候補に無い値を数えず、候補に無い値はフィルターに残します(`getFilterOptions` で候補が減っているときも、その値の除外 / 選択が消えません)。
- `highlightChanges` の数値の補間の途中で同じセルの値が変わったとき(数値でない値や空になった など)、補間の最後に古い数値を書き戻して表示が残っていたのを直しました。
- 展開行の中に入れ子のグリッドを置いたとき、外側のグリッドの行のフェードイン / 滑り(`animateRows`)、変更のフラッシュ(`highlightChanges`)、保存状態の印(`showSaveStatus`)が内側のグリッドの行やセルにも付いていたのを直しました。
- 条件付き書式の `chips` の対応表で、セルの値が `constructor` / `toString` / `__proto__` などのときに色の無いチップが出ていたのを直しました。
- ツールチップの対象が再描画で画面から外れたとき、押す / スクロール / Esc までツールチップが残っていたのを直しました。
- `motion="off"`(と OS の「視差効果を減らす」)で、ツールパネルから列へ移るときの列見出しのフラッシュが止まっていなかったのを直しました。
- 選択範囲の集計(下部バー)と合計行で、約 90 億を超える数の合計が誤った端数で出ることがあったのを直しました(`586260659877` → 「586,260,659,876.9999」)。表示の桁で 0 になる値が「-0」と出ていたのも直しました。
- フィルハンドルの日付の連続データで、年 0〜99 の日付が 1900 年代の日付になっていたのを直しました(文字列の日付は 4 桁の年を保ちます)。
- `columns` をレンダーごとに作り直している場合、親の再レンダーだけでコピー範囲の点線(`showCopyRange`)が消えていたのを直しました。列の並びが変わったときだけ消えます。
- 約 41 万行を超える表(縦の縮尺で描く大きな表)で、フィルハンドルで埋めた後のボタンを角の上へ出すかの判定がずれ、ボタンが下の見えない位置に出ることがあったのを直しました。
- `downloadCsv` で、ダウンロード用の URL をクリックの直後に破棄していたため、一部のブラウザ(古い Safari など)でダウンロードが失敗することがあったのを直しました。
- API リファレンスとガイドの条件付き書式の説明を実際の動きに合わせました: `renderCell` の列では、データバーとカラースケールはセルの背景に描かれ、中身は `renderCell` が描きます(`chips` と `dataBar.showValue: false` は効きません)。これまでは「`renderCell` の列には影響しない」と書いていました。

### core の破壊的変更

- core の旧サブパス `@ishibashi0112/spreadsheet-grid-core/<dir>/<module>`(`internal/` の無いもの。0.60.0 で非推奨)を消しました。入口 `@ishibashi0112/spreadsheet-grid-core` から import してください(入口に無いものは `…-core/internal/<dir>/<module>` で動きますが、内部の部品で semver の対象外です)。React 版だけを使っている場合は関係ありません。React 版の上に作ったライブラリの型(d.ts)を公開していて、それを 0.59.0 までで作った場合は、0.60.0 以降で作り直してください(型の推論で旧サブパスが書かれていることがあり、0.61.0 の core では解決できません)。

## 0.60.0 — 2026-10-31

### 変更

- バージョンの方針(semver)と公開範囲を README とドキュメント([バージョンと互換性](https://spreadsheet-grid.dev/docs/versioning))に書きました。0.x の間は壊す変更も minor で出し、この変更履歴の「挙動の変化」「core の破壊的変更」に書きます。1.0 からは壊す変更は major でだけ出し、消すものはその前の minor で非推奨にします。core の部品(`@ishibashi0112/spreadsheet-grid-core/internal/<dir>/<module>`)は React 版が使う内部の部品で、semver の対象外です。
- CSS の公開範囲を API リファレンスの「スタイリング用の状態クラス(公開契約)」と、新しい節「CSS トークン(`--ssg-*`)(公開契約)」にまとめました。これまでガイドや API リファレンスの各所で案内していたクラスと属性(`.ssg-find-mark` / `.ssg-row-drag-handle` / `.ssg-ask` / `[data-ssg-save]` など)と、`style.css` のトークン 120 個がすべて載っています。表に無い `ssg-*` クラスと DOM の形は内部です。クラスやトークンの名前と付き方は変えていません。
- React 版の core への依存を、同じ版の固定にしました(`^X.Y.Z` → `X.Y.Z`)。React 版は core の内部の部品を使うので、版がずれると壊れることがあるためです。両パッケージは今までどおり同じ版で出します。core も直接使っている場合は、React 版と同じ版にそろえてください(違う版だと core が 2 つ入ります)。
- core の部品を `@ishibashi0112/spreadsheet-grid-core/internal/<dir>/<module>` からも import できるようにし、React 版はこちらを使うようにしました。中身は同じです。こちらも内部の部品で semver の対象外です(旧サブパスの代わりには入口を使ってください。下の「非推奨」)。

### 非推奨

- core の旧サブパス `@ishibashi0112/spreadsheet-grid-core/<dir>/<module>`(`internal/` の無いもの)。0.61.0 で消す予定です。React 版だけを使っている場合は関係ありません(React 版の上に作ったライブラリの型(d.ts)を公開している場合は、0.60.0 以降で作り直してください。0.59.0 までで作った d.ts には、型の推論で旧サブパスが書かれていることがあります)。core を直接使っている場合は入口 `@ishibashi0112/spreadsheet-grid-core` から import してください。入口に無いものが要る場合は `…-core/internal/<dir>/<module>` で動きますが、こちらも内部の部品でどの版でも変わるため、使いたいものを issue で知らせてもらえれば入口に足すことを検討します。

## 0.59.0 — 2026-10-29

### 変更

- 対応ブラウザを README とドキュメント([インストール](https://spreadsheet-grid.dev/docs/installation))に書きました: Chrome / Edge 111 以降、Firefox 121 以降、Safari 16.4 以降。下限は CSS(`color-mix()` / `:has()`)で決まります。これより古いブラウザでも読み込めますが、一部の色とキーボード操作のフォーカスの表示が出ないことがあります。

### 挙動の変化

- 下部バー(件数あり)の右のグループ(Active / Selection / 選択の件数 / Cols)に最小幅(56ch)を持たせました。これまでは選択を広げて件数の桁が増えるとグループが数 px 伸び、窓の幅 600px 前後でバーが折り返して高さが 27px → 49px に変わり、表全体がずれていました。バーが 2 行になる幅は少し広くなり(500 行 × 12 列の表で約 610px → 約 665px)、2 行目へ回った右のグループは右端に寄ります。選択範囲の集計(平均 / データの個数 / 合計)を出す場所はそのぶん狭くなり、集計が切れずに出る幅も少し広くなります(同じ表で約 906px → 約 957px)。件数なし(`showBottomBarCounts: false`)のときは変わりません。表記が最小幅より長い大きな表(100 万行など)や、グループの中でチップが折り返す狭い幅(約 420px 以下)では、従来どおり表記の長さで高さが変わります。
- 大きさの変化への追従が 1 フレーム遅れます(下の ResizeObserver の修正のため)。窓や親の大きさが変わった直後と、auto-height の行の中身の大きさが変わった直後(列の幅を変えるドラッグ中、Web フォントの読み込み、テーマの切り替えなど)は、1 フレームだけ前の大きさのまま描かれ(flex 列の幅や行の高さ)、次のフレームで追いつきます。隠したグリッドを同じ大きさで出し直したとき(タブの切り替えなど)は従来どおり最初から正しく描きます。隠したまま生成したグリッド(最初は開いていないタブの中など)を初めて出したときと、隠している間に大きさが変わったときは、出した最初のフレームだけ前の大きさ(初めてなら大きさ 0)のまま描かれます(その場で書くと、auto-height のグリッドで出した後に行の高さを測らなくなる 0.58.0 までの不具合が戻るため)。

### 修正

- レイアウトが変わるとき(窓の幅の変化、SSRM の読み込み、auto-height の行の高さの変化など)に、ブラウザが「ResizeObserver loop completed with undelivered notifications」を window の error に出し、Sentry などのエラー監視に記録されていたのを直しました(Firefox で多く、Chrome / Safari でも auto-height のときに出ていました)。見える高さ / 幅と auto-height の行の測り直しを、ResizeObserver の通知の次のフレームで行います(隠れている間の大きさ 0 は書きません)。core の `createScrollSyncController` / `createAutoHeightMeasurer` を直接使っている場合も、`setViewState` への書き込みと snapshot の `nonce` の更新が次のフレームになります。
- auto-height のグリッドをスクロールした状態で隠す(`display: none`。タブの切り替えなど)と「Maximum update depth exceeded」でグリッドが外れていたのを直しました。隠れている間に測った高さ 0 を行の高さとして記録していたためです(core の `createAutoHeightMeasurer` も高さ 0 のセルを記録しません)。あわせて、隠したまま生成した auto-height のグリッドを出しても行の高さを測らなかったのも直りました。
- 行の位置を縮めて持つモード(100 万行など)で最後の行へ移ったとき(`scrollToRow(…, { align: 'end' })` / `selectCell(…, { scrollIntoView: true })` / キー操作)、Safari で最後の行が合計行の下に 2px 隠れていたのを直しました。行を下端に合わせるときはスクロール位置を切り上げます。あわせて、このモードで見えている行へ `'auto'` でスクロールしたとき、Safari で 1px 上へ動き `onScroll` に `source: 'user'` で通知されることがあったのも直しました(今の位置を変えずに渡します)。

## 0.58.0 — 2026-10-28

### 追加

- React 18.3 に対応しました(React 版の peer を `react` / `react-dom` `^18.3.0 || ^19.0.0` に広げました)。これまでは命令的 API の `ref` を React 19 の ref-as-prop で受け取っていたため、React 18 では `ref.current` が null のままでした。React 18 のときだけ `SpreadsheetGrid` と `createSpreadsheetGrid` が作るコンポーネントを内部で `forwardRef` に包むので、書き方はどちらの版でも同じです(利用側で `forwardRef` は要りません)。React 19 の利用者には何も変わりません(部品は従来と同じ)。全部入りの初期 JS は約 0.09KB gzip 増えます。

## 0.57.0 — 2026-10-28

### 追加

- AI コーディングツール向けの [Agent Skill](https://agentskills.io) を React 版の npm パッケージに同梱しました(`skills/spreadsheet-grid/SKILL.md`)。Claude Code / Cursor / Codex / GitHub Copilot など `SKILL.md` を読むツールが、間違えやすいルールと、同梱の `API_REFERENCE.md` のどこを読めばよいかを読み込みます。Skill のフォルダへ写すか、`npx skills add https://github.com/ishibashi0112/spreadsheet-grid/tree/main/packages/react/skills/spreadsheet-grid` で入れます([AI アシスタントで使う](https://spreadsheet-grid.dev/docs/ai-assistants))。JS は増えません。
- ことばで絞り込み: 新しい入口 `@ishibashi0112/spreadsheet-grid/ai` の `GridAskBar` をグリッドの上に置くと、「東京の在庫が 10 個以下を高い順に」のような文から、AI がフィルター・並び・グローバル検索・列の表示(`allowColumnVisibility` のとき)を入れます(グリッドで列フィルター / 並び / 検索を止めているときは `allowFilter` / `allowSort` / `allowSearch` で AI にも変えさせません)。グリッドは AI を呼ばず、利用側の `ask`(自分のサーバー → 好きな AI。構造化出力の JSON Schema を `request.schema` で渡す)で聞きます。行のデータは送りません。AI が入れられる条件は列の `filterType` のフィルター画面と同じで、答えはすべて検査し(無い列・使えない条件・候補に無い値は捨てて「使えなかった部分」に出す)、すぐ反映してチップで見せ、「元に戻す」で戻せます。自前の UI 向けの `useGridAsk` と、React に依存しない `createGridAskRequest` / `readGridAskAnswer`(core からも公開)も入れました([ガイド](https://spreadsheet-grid.dev/docs/guides/ai-filter))。`/ai` は別の入口(約 11.7KB gzip)なので、全部入りと `/lite` の JS は増えません。`style.css` にバーの見た目(約 0.7KB gzip)が入り、色のトークンの定義の対象に `.ssg-ask` が加わりました(`themes/*.css` も同じ)。

## 0.56.0 — 2026-10-26

### 追加

- number エディタの `integer`(`true` で整数だけ)。`editor: { type: 'number', min: 0, integer: true }` のように書くと、`validate` を書かなくても小数のセルに印とメッセージが付きます(`validationMode: 'reject'` なら書き込みません)。

### 挙動の変化

- number エディタの `min` / `max` を値の検査にも使うようになりました(これまでは ↑↓ キーとスピナーの刻みだけに効いていた)。`min` / `max` を付けている列では、範囲外の値や数値として読めない値のセルに印とメッセージ(「0 以上で入力してください」など)が付き、`getInvalidCells()` にも出ます。`validationMode: 'reject'` の列では書き込みません。空のセルは通します。`validate` と併用したときは `validate` が先で、`validate` の NG はそのメッセージのまま出ます(`validate` が通した値だけを組み込みの検査にかける)。検査をしたくない列は `min` / `max` を外してください(`step` は検査に使いません)。

### 修正

- number エディタの列でセルを選んで `-5` と打つと `5` が入っていた(打ち始めの `-` が消えていた。`.5` も同様)。`-` / `+` / `.` から打ち始めたときは、数値になるまで書けるよう文字の入力欄(`inputmode="decimal"`)で開き、確定した文字列を数値に直します(`-` だけなら空。数値として読めない文字列は貼り付けと同じくそのまま入り、検査があれば印 / reject)。`imeDirectInput` で「ー」「。」だけを確定したときも `-` / `.` の打ち始めとして編集を始めます(これまでは変換を捨てていた)。
- キーボードで操作した後やセルをクリックした後に、表全体を囲むブラウザ既定のフォーカスの枠(Chromium では表の上下の黒い線)が出ていた。フォーカスの位置はアクティブセルの枠で示し、キーボードで操作していてアクティブセルが無いとき(Tab で入った直後など)だけ表の内側にアクセント色(`--ssg-accent`)の枠を出します(マウス / タッチで触った後は出しません)。

## 0.55.0 — 2026-10-25

### 追加

- デザインシステムのテーマ `themes/astryx.css` / `themes/mantine.css` / `themes/heroui.css` / `themes/shadcn.css`。`style.css` の後に読み込むと、グリッドの配色が [Astryx](https://astryx.atmeta.com) / [Mantine](https://mantine.dev) / [HeroUI](https://heroui.com)(v3)/ [shadcn/ui](https://ui.shadcn.com) のテーマとライト / ダークに揃います。JS は増えません([ガイド](https://spreadsheet-grid.dev/docs/guides/design-systems))。
- トークン `--ssg-invalid-contrast` / `--ssg-save-ok-contrast`(既定 `#ffffff`)。セル編集のエラーの吹き出しと保存の印の文字色です(これまでは白で固定)。

### 修正

- アンマウントした直後に、仮想化の遅れた通知で再描画しようとしないようにした(jsdom のテストで `window is not defined` になることがあった)

## 0.54.0 — 2026-10-25

### 追加

- `/lite` 入口。`createSpreadsheetGrid({ features })` で使う機能だけを組み込めます(20 の機能の部品と、よく使う機能一式の `standardFeatures`)。初期 JS は機能なしで約 60KB、`standardFeatures` で約 78KB です(全部入りは約 112KB。いずれも gzip)。

全部入り(`SpreadsheetGrid`)の公開 API と見た目・挙動は変わりません。

### core の破壊的変更

- `createVerticalLayoutResolver(features.autoHeight)` / `createRowPipelineResolver(features)` / `createColumnResolver(features)` は引数が必須(無いと TypeError)
- `createGridEngine` の `features` に filtering / serverSide / autoHeight / labelRow / grouping が無いと、その機能は無効(全機能は `fullCoreFeatures`)
- `GridEngine` から `filterPopoverCommands` / `resolveFilterPopoverDerived` を削除
- SSRM とラベル行を core で併用するときは `features.labelRow.wrapRowModelWithLabelRows` を自分で掛ける
- 追加: `GridCoreFeatures.labelRow` / `grouping`、型 `LabelRowFeature` / `GroupingFeature` / `AutoHeightFeature`

## 0.53.0 — 2026-10-24

### 修正

- `onFindChange` を内容(query / matchCount / currentIndex / open)が変わったときだけ呼ぶ。インラインの `rowKeyGetter` とハンドラ内の setState を組み合わせると、検索バーを開いている間ずっと呼ばれ続けていた(0.46.1 から)

### 内部

- 機能を差し込み式の部品へ分ける作業の段階 1〜2(0.54.0 の `/lite` の準備)。React 版の公開 API と見た目・挙動は変わりません。

### core の破壊的変更

- `createGridEngine` の `init.features` が必須(全機能は `fullCoreFeatures`)。サブパスの `createGridApi()` を引数なしで呼ぶと、機能のエクスポートが代役になる
- 追加: `GridCoreFeatures` / `fullCoreFeatures`

## 0.52.0 — 2026-10-24

### 変更

- 列フィルターのポップオーバーとツールパネルを別のチャンクへ分けて遅延読み込みに(初期 JS 約 119KB → 108KB gzip)。マウント後の空き時間に先読みし、先読みの前に開いたときはその場で読み込みます。

### 追加

- `preloadGridPopups()`: ポップオーバーの部品を先に読み込む

### 挙動の変化

- 利用側の jsdom テストで、ポップオーバーを開いた直後に同期で中身を確かめているものは、`preloadGridPopups()` を先に呼ぶか `findBy` で待つ必要があります。

## 0.51.0 — 2026-10-15

### 挙動の変化

- number 列の既定のパーサ(貼り付け / 確定 / SSRM の書き戻しで共通)が、全角の数字・符号・小数点(IME の「ー」「。」「、」を含む)と 3 桁区切りを数値として読む。空白だけの入力は null(従来は 0)
- `imeDirectInput` が number 列でも使える。確定した変換を半角の数値に直して編集を始め、数値にならない変換は捨てる

## 0.50.0 — 2026-10-12

### 挙動の変化

- flex 列の幅を整数 px で配分(各列の幅は比どおりとの差が 1px 未満)
- 相対日付のフィルター(今日 / 今月 / 過去 30 日など)を掛けたまま日付が変わっても、範囲が追従する

### 改善

- clientSide でソート中の 1 セル編集を差分で処理(100 万行で約 0.5 秒 → 0.1〜0.18 秒)
- 同じ値の更新では状態の通知をしない
- React 19.2 以降の開発モードで、100 万行のソートが極端に遅くなる問題を解消(約 80 秒 → 0.7 秒)

## 0.49.0 — 2026-10-12

### 追加

- 選択範囲の集計 `showSelectionAggregates`(既定 true。2 セル以上を選ぶと下部バーに平均 / データの個数 / 合計)
- 合計行 `totalRow`(列の `aggFunc` で集計し、表の下端に固定)
- フィルハンドル `fillHandle`(Excel のオートフィル)
- WAI-ARIA の grid パターンに沿った役割と状態
- CSV の数式エスケープ `escapeFormulas`(opt-in)

### 挙動の変化

- `canEditCell` の `rowIndex` をビュー行の index に統一し、第 5 引数 `ctx` を追加
- 選択範囲の集計は、数値と数値の文字列だけを数える
- `renderHeader` 内のボタンなどを押しても、列の範囲選択を始めない
- ドラッグ中にウィンドウのフォーカスが外れたら、ドラッグを取り消す
- ほか、2026-10-04 監査の残りの所見に対応([監査記録](./docs/audits/2026-10-04/README.md))

## 0.48.0 — 2026-10-10

### 挙動の変化

- `columnDragMotion="live"` で固定ペインをまたぐときも、掴んだ列が付いてくる(浮かぶ列 + 移動先の縦線 + ピン留めのアイコン)。離すと新しい位置へ滑り込み、Esc で元に戻る

## 0.47.1 — 2026-10-10

### 修正

- 行ドラッグ / 展開行 / 行グルーピングの列が中央ペインの先頭にあるとき、列ヘッダーの grip を押して離すだけで右隣の列と入れ替わり、ドロップ位置も 1 列ずれていた
- 掴んだ列の直前・直後で離したときは `onColumnsChange` を呼ばない
- 列 / 行のドラッグ中にツールチップを出さない

## 0.47.0 — 2026-10-10

### 追加

- 列ドラッグの live 方式 `columnDragMotion: 'ghost' | 'live'`(同じペイン内では周りの列がよける)と、列ドラッグの Esc キャンセル

### 修正

- `animateRows` で、ソート時に DOM ごと移動した行も滑らせる

## 0.46.1 — 2026-10-10

0.46.0 は欠番です(core 0.46.0 だけが古い中身で公開されたため、npm で deprecate しています)。

### 追加

- モーション: `motion`(`'auto' | 'on' | 'off'`。OS の「視差効果を減らす」で自動的に止まる)、アクティブセルの移動とポップオーバーの出現、SSRM の読み込みシマーと行のフェードイン、`animateRows`、`showCopyRange`(コピー範囲の動く点線)、`hoverHighlight`、`highlightChanges`、`showSaveStatus`、`rowDragMotion`
- セル内検索 `find`(Ctrl/Cmd+F)と `onFindChange`、ハンドルの `openFind` / `closeFind` / `findNext` / `findPrev`
- 条件付き書式 `GridColumn.conditionalFormat`(データバー / カラースケール / 状態チップ)
- ドキュメントサイトにテーマビルダー(/theme-builder)

### 挙動の変化

- 既定で動きが入る(`motion` の既定 `'auto'`、`showCopyRange` / `showSaveStatus` / `animateRows` の既定 true)

## 0.45.0 — 2026-10-06

### 挙動の変化(修正)

- 編集中にグリッドの外の入力欄をクリックして確定したとき、フォーカスをグリッドへ奪い返さない
- 編集中にグリッド内の別のセル・行・列ヘッダーを押して確定したとき、アクティブセルを編集していたセルへ戻さない

## 0.44.0 — 2026-10-06

### 追加

- セル操作の通知 `onCellClick` / `onCellDoubleClick` / `onActiveCellChange`(`params.preventDefault()` で編集の開始を止められる)
- セルのメモ `GridColumn.cellNote`(右上の三角とツールチップ)
- IME をオンにしたまま打ち始められる `imeDirectInput`(opt-in)

## 0.43.0 — 2026-10-04

### 挙動の変化

- 行グルーピング中の `'view'` エクスポートは、折りたたみに関係なく全 leaf 行を出力する。`isRowExportable` の `viewRowIndex` は全展開時のビュー行 index

## 0.42.0 — 2026-10-04

2026-10-04 の全体監査のうち、判断が要った所見への対応です([監査記録](./docs/audits/2026-10-04/README.md))。

### 追加

- `retryServerSideLoads()`: SSRM で失敗したブロックを明示的に再試行する(失敗したブロックはスクロールでは再要求しない)

### 挙動の変化

- 非表示の列の列フィルター / ソートも評価する
- 空の値は昇順・降順とも末尾に並べる
- `getState().columnWidths` は幅が決まった列だけを返し、`columns` の参照が変わっても消えない
- 端の列で Tab を押すとグリッドの外へ移動する
- 表示行数が減ったら、activeCell / selection を範囲内へ詰める
- TSV のコピー / 貼り付けを Excel と互換に
- ほか: ポップオーバーの外側をクリックしたあとのフォーカス復帰、確定時の編集可否の再評価、auto-height での `scrollToBottom()`

### core の破壊的変更

- `createInitialGridUiState()` は引数なし、`RowOrderInputs.visibleColumns` を `filterSortColumns` へ改名、`compareUnknownValues` の意味を変更

## 0.41.3 — 2026-10-04

- 0.41.2 と同じ中身です(版の番号だけを上げて公開し直しました)。

## 0.41.2 — 2026-10-04

### 修正

- 2026-10-04 監査で見つかった不具合のうち、挙動を大きく変えないものを修正(フィルターのポップオーバーと日付フィールドのボタンを Enter / Space でも押せる、列の全解除で残す列、`applyState` に壊れた列フィルターを渡したときの扱い、`numberFormatter` の性能、選択 API の範囲外の値など)

## 0.41.1 — 2026-10-03

### 追加

- 公開型の JSDoc を API リファレンスから生成して同梱(エディタの補完で説明が出る)
- `height` に % を指定すると、上下のバーを含むグリッド全体が親要素に収まる

## 0.41.0 — 2026-09-24

### 追加

- `manualFiltering` / `manualSorting`(UI と状態の通知はそのままで、行の絞り込み / 並べ替えはしない。サーバー側で処理するとき向け)
- `onFiltersChange` / `onSortChange`
- `getFilterOptions`: set / select の候補を非同期に渡せる(取得中 / 失敗と再試行 / 打ち切りの表示つき)

### 修正

- フィルターの入力欄で、IME の変換中の Enter を確定として扱わない

## 0.40.0 — 2026-09-23

### 追加

- ラベル行 `labelRow`(見出し / 区切り行。全幅の帯、見出しの区間の中でのソート、`sticky`、エクスポートの `includeLabelRows` / `rowKinds`)

## 0.39.0 — 2026-09-14

### 変更

- フレームワーク非依存のコア `@ishibashi0112/spreadsheet-grid-core` を初めて公開し、React 版はそれに依存する形に(自動でインストールされます)。公開 API は変わりません。

## 0.38.0 — 2026-09-14

- 内部構造の整理(本体を `engine/` へ分解)。挙動は変わりません。

## 0.37.0 — 2026-09-14

- 内部構造の整理(DOM を扱う処理をフレームワーク非依存のコントローラへ抽出)。挙動は変わりません。

## 0.36.0 — 2026-09-13

- 内部構造の整理(状態を React 非依存の外部 store へ載せ替え、コントローラを抽出)。挙動は変わりません。

## 0.35.0 — 2026-09-13

- 仮想化を `@tanstack/virtual-core` の直接利用に切り替え、公開型を React 非依存の層へ分離。挙動は変わりません。

## 0.34.0 — 2026-09-13

### 追加

- `className` 系のスロット(25 パーツ)が `{ className, style }` も受け付ける(StyleX の `stylex.props()` をそのまま渡せる)

## 0.33.0 — 2026-09-11

### 追加

- `isRowExportable`: コピー / CSV / `getExportData` の対象行を絞る
- 行ホバーを制御できる `hoveredRowIndex` / `onHoveredRowChange`

## 0.32.0 — 2026-09-04

### 追加

- 行ドラッグ並び替え `enableRowDrag` / `isRowDraggable` / `onRowMove` / `moveRow()`(clientSide のみ。ソート / フィルター中は無効)

## 0.31.0 — 2026-09-04

### 追加

- 展開行(Master/Detail)`detailRow`(clientSide / SSRM の両方)

## 0.30.0 — 2026-09-04

### 追加

- タッチ操作の基本対応(タップで選択、ダブルタップで編集、スワイプでスクロール)

### 修正

- タッチで列メニュー(⋮)がすぐ閉じる問題と、メニューの位置

## 0.29.1 — 2026-08-30

### 修正

- セルを押したときのフォーカスでページがスクロールしないように

## 0.29.0 — 2026-08-29

### 追加

- スクロール位置の取得 / 設定 / 通知(`onScroll` ほか)
- jsdom 用のレイアウトの代役を `/testing` で公開
- `getRowClassName` の第 3 引数 `ctx`、`CellStyleContext` の公開
- `rows` / `columns` / `filterOptions` に readonly 配列を渡せる
- 状態クラスを公開の約束事として文書化

## 0.28.1 — 2026-08-27

### 修正

- 日付フィールドの月・年ビューで、選択中のセルがホバーで見えなくなる問題と「← 戻る」の導線

## 0.28.0 — 2026-08-27

### 追加

- 日付フィルターの入力を内製の日付フィールドに(自由入力 + 年・月へ切り替えられるカレンダー)と、差し替え用の `renderFilterDateInput`

## 0.27.0 — 2026-08-26

### 追加

- `dateFilterPresets`(日付フィルターのプリセットを隠す / 独自に定義する)

### 変更

- フィルターのポップオーバーを詰めた密度に

### 修正

- フィルターのポップオーバーを画面内に収める

## 0.26.0 — 2026-07-28

### 追加

- `editorEnterMove`(Enter で確定したあとの移動先)

### 変更

- 確定後の移動先を再描画後の行数で決める(末尾に空行を足す使い方で、Enter が増えた行へ進む)

## 0.25.0 — 2026-07-25

### 追加

- `filterType: 'auto'`(列の値からフィルターの種類を自動で決める)

## 0.24.0 — 2026-07-25

### 追加

- 数値フィルターを演算子を選ぶ形に(!= / 空白 / 空白でない を追加)
- 複合フィルター `numberSet` / `textSet` / `dateSet`(条件と値の一覧の組み合わせ。日付は年月日のツリーと相対日付のプリセット付き)

## 0.23.0 — 2026-07-25

### 修正

- フィルターの確定などで、画面外のアクティブセルへスクロールが引き戻される

## 0.22.0 — 2026-07-23

### 追加

- `scrollHint` の `minRows`(行数がしきい値以上のときだけ有効にする)

## 0.21.0 — 2026-07-18

### 追加

- スクロール位置インジケーター `scrollHint`(行番号の吹き出し / ルーラー / ジャンプ先のプレビュー / カスタムスクロールバー)
- ドキュメントサイトを公開

### 修正

- SSR で `theme` の解決が throw する問題

## 0.20.1 — 2026-07-18

### 追加

- `enableClearOnDelete`(Delete / Backspace でのクリアを止められる)

## 0.20.0 — 2026-07-17

### 追加

- 行グルーピングと集計 `rowGroup` / `aggFunc`(自動のグループ列、開閉の操作、命令的 API。clientSide のみ)

## 0.19.0 — 2026-07-17

### 修正

- 非セキュアコンテキスト(http)で、Ctrl+C のコピーが何も言わずに失敗する

## 0.18.0 — 2026-07-16

### 追加

- SSRM のセル編集の書き戻し `dataSource.updateRows`(楽観更新、失敗時のロールバック、保存失敗のバー、`onServerSideWriteError`)

## 0.17.0 — 2026-07-16

### 追加

- `showValidationMarks`(バリデーションの印を出すかどうかを宣言的に切り替える)
- セルのコンテキストに `sourceRowIndex` / `rowKey`

## 0.16.0 — 2026-07-15

### 追加

- `refreshServerSide()`、`getRows` の失敗時のエラーバーと再試行

## 0.15.0 — 2026-07-15

### 追加

- エディタの種類 `column.editor`(number / select / date / checkbox / custom)
- セル編集のバリデーション `column.validate`(印を付ける `mark` が既定、`reject` も選べる)

## 0.14.0 — 2026-07-13

### 追加

- undo / redo(Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y とハンドルの `undo()` / `redo()`)
- Delete / Backspace で選択範囲をクリア

### 修正

- IME の変換中の Enter / Escape / Tab でセルを確定・取り消ししない

## 0.13.0 — 2026-07-11

### 追加

- `showCellOverflowTooltip`(省略されたセルの全文をツールチップで出す)と、列ごとの `wordBreak` / `lineBreak`

## 0.12.0 — 2026-07-11

### 追加

- `autoSizeColumns`(データを入れたときに列幅を内容に合わせる)

## 0.11.0 — 2026-07-07

### 変更

- パネルを 1 つに統合(位置を覚える)、列の表示切替の全選択をトグルに、列のリセットで並び順も戻す

## 0.10.0 — 2026-07-06

### 追加

- `theme`(light / dark / auto)とダークのプリセット
- 見た目を揃えたツールチップ(`data-ssg-tooltip` で自分の要素にも使える)
- フィルター管理パネルと `showFilterChipBar`
- 密度のプリセットと `dimReadOnlyCells`
- `style.layer.css`(カスケードレイヤー版)

### 変更

- 基本の CSS をレイヤーなしにして、Tailwind の Preflight などのリセットに負けないように

## 0.9.0 — 2026-07-04

### 追加

- エクスポートの範囲 `'view'` / `'raw'` / `'rendered'`(`'all'` / `'visible'` は非推奨の別名)

## 0.8.0 — 2026-07-02

### 追加

- コンテキストメニュー、行選択、列の並べ替えのアニメーション

### 改善

- グローバルフィルターの使い勝手

## 0.7.0 — 2026-06-28

### 追加

- CSV の出力と、Excel へ出すための補助

## 0.6.0 — 2026-06-28

### 追加

- ref の命令的 API、`getState()` / `applyState()`

## 0.5.0 — 2026-06-28

### 追加

- 列幅の自動調整

## 0.4.0 — 2026-06-27

### 追加

- 列の flex、`valueFormatter` と `numberFormatter`、列のリサイズの props での制御

## 0.3.0 — 2026-06-26

### 追加

- 高さを決める props

## 0.2.0 — 2026-06-26

- タグを付けた最初の版(仮想化、固定列、ソート / フィルター、セル編集、クリップボード、SSRM の読み取り)