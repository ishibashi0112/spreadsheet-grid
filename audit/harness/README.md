# 監査ハーネス(audit/harness)

2026-10-04 の全体監査(`docs/audits/2026-10-04/`)で使った、ライブラリを実ブラウザ(既定は Chromium。Firefox / WebKit は「他のブラウザで回す」)で叩く自動検証です。
ルートのゲート(tsc / eslint / vitest / build)の**対象外**で、定期的な「壊れていないか」確認に手動で回します。

## 使い方

```bash
# 1. 依存(ルートの devDependencies に playwright-core を含む)
vp install

# 2. ハーネスの dev サーバー(port 5177。ライブラリのソースを直接 import)
pnpm run audit:dev

# 3. 別ターミナルでシナリオを実行(PASS / FAIL を標準出力に出す)
pnpm run audit:test            # 基本 + 1M 行 + SSRM + ライフサイクル + 機能群 + 所見追試 + 集計 + 合計行 + フィルハンドル + 見送り分 + 遅延読み込み + 優先順位 + 1.0 前の最終チェック + アプリを作って確かめたチェック(段階 1 / DevBI / 段階 2)+ 英語 + ダイアログの中のポップアップ + 固定行 + 1.2.0 + ツールパネルの枠の光り + Shadow DOM の中のグリッド + 1.4.1 + SSRM の取り直しの間の見せ方 + 列のグループ + 検索できる選択エディタ + 変更の追跡 + ツリーデータ + 入力行と Excel のキー + エディタの種類 + 検索と置換・書式つきのコピー
node audit/harness/t-basic.mjs # 個別に 1 本だけ
node audit/harness/perf-big.mjs            # 1M 行の計測(dev ビルド)
HARNESS_BASE=http://127.0.0.1:5178/ node audit/harness/perf-big.mjs  # 本番ビルド(vp build → vp preview --port 5178)に対して
```

- Chromium は `SSG_AUDIT_CHROME`(実行ファイルパス)で指定できる。未指定なら Claude Code クラウド環境の既知パス、無ければ playwright-core の既定解決(`npx playwright install chromium` 済みが前提)。
- シナリオは `main.tsx`(Solid 版は `solid/main.tsx`。下の「Solid 版で回す」)の `?s=<scenario>` で切り替わる: `basic` / `big` / `autoheight` / `grouping` / `detail` / `label` / `rowdrag` / `ssrm` / `empty` / `height` / `two`。`&strict=1` で StrictMode、`&n=<rows>` で行数、SSRM は `&noinit=1` で `initialRowCount` 未指定、autoheight は `&detail=1` で展開行を併用。
- `window.__grid`(ハンドル)/ `window.__rows()` / `window.__setRows` / `window.__setProps` / `window.__setColumns` / `window.__events`(コールバック記録)/ `window.__errors`(console.error / warn)/ `window.__listeners`(window / document リスナー数)/ `window.__ssrm`(SSRM モック制御)を公開しているので、ブラウザの DevTools から手で叩いて追試できる。
- `t-aggregates.mjs` は選択範囲の集計(下部バー)の値・表示・100 万行の時間分割・SSRM の部分集計。
- `t-total.mjs` は合計行(`totalRow`)の値・下端固定・最終行が合計行に隠れないこと(スクロール / 矢印キー / `scrollToRow` / `scrollToBottom`)・横スクロールと固定列の揃い・列ドラッグ(live)・行が少ないとき・ダークテーマ・100 万行・auto-height / グルーピング / ラベル行 / SSRM との併用。
- `t-fill.mjs` はフィルハンドル(`fillHandle`)のハンドルの位置・ドラッグ(点線 / 値のツールチップ / 自動スクロール)・連続データ / コピー・`Ctrl` で入れ替え・`Escape`・上 / 左へ・固定ペインをまたぐ・`validate` の reject / 編集不可を飛ばす・埋めたあとのボタンとメニュー(マウス / キーボード)・元に戻す / やり直し・ダブルクリック・出さないとき・ダークテーマ・グルーピング / ラベル行 / SSRM / 100 万行。
- `t-leftovers.mjs` は §11 で見送り、2026-10-12 に対応した所見(`docs/audits/2026-10-04/README.md` §12)の確認: B-09 flex の幅が整数 px で横スクロールバーが出ない / L-15 相対日付プリセットが深夜 0 時・スリープ明けの focus で翌日へ追従し、プリセットが無ければ何もしない・SSRM は取り直す(「今月」は月内の 0 時では取り直さずスクロールも保ち、月が変わるときだけ取り直す)(`open(…, { beforeGoto: (p) => p.clock.install(…) })` で Playwright の時計を差し込む)/ B-10 100 万行のソート中の編集で並びが正しい(ソート列以外 / ソート列 / 行のその場書き換え)/ M-04 開発ビルドでも 100 万行のソートが数十秒かからない。
- `t-lazy.mjs` は列フィルターポップオーバー / ツールパネルの部品の遅延読み込み(lazy-popups): 先読みを止めると初期表示では読み込まない / 開いたときにその部品だけ読み込む / 読み込みが遅く(`page.route` で遅延)ても出たあと入力欄へフォーカスが入り、複合フィルターも画面内に収まる / 読み込み中に Escape で閉じられる / マウント後の暇なときに先読みし、先読み後は次のフレームで出る / 読み込みに失敗(`route.abort`)しても例外にせず、閉じてキーボード操作を続けられる。失敗後の開き直しはブラウザが失敗した import をキャッシュするため `INFO` として出すだけ。
- `t-lazy-early.mjs` は入口 `/lazy` で、コピーと貼り付け・エディタの画面(と日付のエディタの機能)が届く前の早い操作(2.13.0): ダブルクリックしてすぐ打つ / 打ち始めて `Enter` で次のセルへ続けて打つ / 日付の列 / `Esc` とほかのセルの押下 / 貼り付け / 本物の `Ctrl+C` → `Ctrl+V`(Chromium だけ)/ 読めなかったとき。`SSG_AUDIT_LAZY=1` のサーバーだけで動き、ほかでは全体を飛ばす。部品はサーバーの側で止める(`slowParts.ts` の `/__parts?mode=hold`(止める)/ `pass`(返す)/ `fail`(503)。`page.route` の無い Firefox / WebKitGTK でも同じ台本で回せる)。同じサーバーを使うほかの台本と並べて回すと、そちらの部品も止まる。
- `t-priority.mjs` はキーとポインタの優先順位(差し込み式への移行で処理の順番が変わっていないかの見張り。2026-10-24 時点の実際の挙動を期待値にしている): Escape が 1 回で 1 つだけ効く順番(編集 → 列メニュー / フィルター / 右クリックメニュー / ツールパネル → 検索バー → 選択の解除)/ ドラッグ中の Escape(範囲選択・列・フィルハンドル・行。列と行のドラッグは現状、選択の解除にも届く)/ ヘッダーの見出し・⋮・右クリック・幅の境界・grip とセルのダブルクリックの割り当て / `find` の有無と Ctrl+F / Ctrl+C 後とツールチップ表示中の Escape。
- `t-object-values.mjs` は値がオブジェクトの列(2.7.0): 貼り付け・コピーした文字の貼り戻し・打って `Enter`・`Ctrl+R`・フィルで `{ id, name }` が文字に置き換わらない / `onPasteSkipped` に理由が届く / 候補から選ばせる列と名前で読み書きする列(ガイド guides/object-values の形)/ `parseClipboardValue: (text) => text` の列には入る / 開発時の知らせは列ごとに 1 回。
- `t-final.mjs` は 1.0 前の最終チェック(`docs/audits/2026-11-05/`)の所見のうち実ブラウザで確かめたもの: FC-01 固定列で ↓ を押し続けても縦に追従する / FC-02 行ドラッグ(live / ghost × `rowKeyGetter` の有無)を離した後の画面の並びがデータと同じ / FC-03 行ドラッグのハンドル列をコピーの TSV に入れない / FC-17 number 列を英字から打ち始めるとその文字が見える(ブラウザの警告なし)/ FC-09 何も変えない確定で `onRowsChange` を呼ばない。
- `t-devbi.mjs` は DevBI(このライブラリを使うアプリ)からの報告(2026-11-07)の確認: 列幅の自動調整のあと最長の値が「…」で切れない(3 つのフォント × compact / standard。文字の幅は Range で測り、セルの中の幅と比べる)/ body 直下のポップアップ(列メニュー・右クリックメニュー・ツールパネル・ツールチップ・列のゴースト)へ表で決まったトークンが写る(`.ssg-root { … }` / 祖先のセレクタと祖先の変数)・ポップアップの側だけの指定(`.ssg-menu-panel` / `classNames.popover` の style)と密度の寸法は写さない・開いたままテーマを変えても利用側の値が残る・別の目のレビューの指摘(列の固定のサブメニュー / 表に書いた密度の寸法は写さない / 既定値と同じ `classNames.popover` の style は残す / 開いたときと開いたまま写し直すときに色の transition が走らない(止めるクラスを効かなくすると走ることも確かめる)/ 開いたまま `<html>` のクラスだけでダークにしても写し直す)/ `getRowClassName` のクラスを `.ssg-body-row.<class>` で書くと opacity が 1 回だけ効く(素のクラスでは 2 回)/ 列見出しの寄せ(`headerAlign`。書かなければ `align`): 右寄せは文字の右端が中身の右端・並べ替えの矢印がラベルの左・ホバーの操作が左端・幅の把手は右のまま、中央は文字がラベルの中央、左と `headerAlign: 'left'` は今までどおり。geckodriver の Firefox は `(hover: none)` になるので、操作はタッチ端末の並び(通常の並びの中で余白なし)で確かめる。
- `t-stage2.mjs` は実際にアプリを作って確かめたチェック(`docs/audits/2026-11-07/`)の段階 2(0.63.0)の確認: C-N2 展開行があるときの `Tab` の順番(最終列 → その行のカード → 表の外。ほかの行のカードは通らない。`Shift+Tab` は逆順、カードの無い行はそのまま外へ)/ DU-13 `theme="class"` が `<html class="dark">` / `[data-theme="dark"]` に合わせ、列メニュー(body 直下)も同じ / DU-22 左固定列が無い表でも行番号の列は横にスクロールしても流れない / DU-14 複数行のエディタ(改行を残して開く・`Alt+Enter` で改行・`Enter` で改行ごと確定・中がスクロールする長い文でも `PageUp` / `PageDown` はグリッドも入力欄も動かさない)/ DU-32 auto-height で伸びた行のどのセルも箱は行の高さ / DU-24 列メニューの「この列でグループ化」と「グループ化を外す」/ G1 自動グループ列のセルの番地(下部バー)/ DU-11 グルーピング中もフィルターの管理にグループ元の列 / DU-10 小計の行(`includeGroupRows`。`isRowExportable` で除いた行は数えない)/ DF-23 グリッドが隠れたら列メニューを閉じる。
- `t-i18n.mjs` は英語対応(`localeText={localeTextEn}`。ハーネスは `?lang=en` で渡す)の確認: 最初の描画・列メニューと列フィルター(数値 / 文字 / 候補 / 日付 / 自動)・日付の範囲の印とカレンダー(曜日 / 月)・ツールパネルの 3 つのタブ・セル内検索・右クリックメニュー・フィルターのチップと合計行・組み込みの検査のメッセージと印のツールチップ・フィルハンドルの値のツールチップと埋めたあとのボタン / メニュー・グループの行に、ハーネスのデータ(列の見出し・値・利用側の検査のメッセージ・右クリックメニューの項目)を除いて日本語(かなと漢字・全角の記号・「〜」「、」などの約物)が残らない / 上部 / 下部のバーの件数・要約・番地・選択範囲の大きさ・集計が英語 / L-N1 展開トグルの列と行ドラッグのハンドルの列のセルの番地(`Cell Details 7` / `Cell Move 5`)/ 開発時の警告は言語によらず日本語の行と英語の行の 2 行。
- `t-popups.mjs` はダイアログの中のグリッドのポップアップ(1.1.0 / AP-07 `popupContainer`。ハーネスは `?s=dialog&host=native` = `<dialog>` の `showModal()` / `?s=dialog&host=radixlike` = Radix の Dialog の模擬(`role="dialog"` + translate で真ん中 + body の pointer-events: none + 外側のフォーカス / 押下の記録)): 列メニュー・列フィルターの入力・右クリックメニュー(`Shift+F10` も)・select の候補・ツールパネル・ツールチップ・列ドラッグのゴーストがダイアログの中に出て、見えて押せて、位置がトリガーに合う / Radix の模擬で外側のイベントが起きない / `popupContainer="body"` にすると body の直下で押せない(1.0.2 までの不具合の再現)/ ダイアログの無いページは今までどおり body の直下で translate なし。
- `t-pinned.mjs` は固定行(1.1.0 `pinnedTopRows` / `pinnedBottomRows`): 3 ペインに描く / 上は列見出しのすぐ下・下は合計行のすぐ上 / スクロール範囲が固定行ぶん伸びる / スクロール・`Ctrl+Home` / `Ctrl+End` / `↑` / `scrollToRow` で本体の行が固定行の裏に隠れない / 横スクロールと固定列で見出しと揃う / 行ホバーが外れる / 押しても選択・編集が動かない / 範囲選択のドラッグを固定行の上へ動かすと上へ自動スクロール / `aria-rowcount` と行の番号 / エクスポートの `includePinnedRows` / ダークの色 / 列ドラッグ(live)で固定行のセルも付いてくる / 行が少ないとき / 100 万行(scroll-space)/ SSRM。スクリーンショット `.out/pinned-light.png` / `pinned-dark.png`。
- `t-v120.mjs` は 1.2.0 の追加と修正: 1 セル / 2 行のコピーを範囲へ貼ると範囲を埋める・元に戻す 1 回・`pasteFillsSelection={false}` は 1 回だけ(A-08)/ `activeCellFollows` の `'position'` と `'row'`(並びが変わっても押した行に付いていく・スクロールしない・位置だけでは `onActiveCellChange` を呼ばない・矢印キーでそこまで動く。B-04)/ `isAtBottom()` と `onScroll` の `atBottom`(basic / 100 万行)/ 右クリックメニューの名前(RV3-H2)/ 背の高い行の上にそろえたセルの 1 行のエディタ / `canDropRow`(E-07)/ タッチの端末のメニューの項目の高さ(L-12。CDP のタッチの模擬)。最後に 1.2.0 の見直し(QG / QH)の修正: 全選択は並びが変わってもそのまま(QG-1)・列幅のドラッグ中に並びが変わっても付いていく(QG-4)・下の固定行の上の行のエラーの吹き出し(QH-6)・タッチの右クリックメニューが画面に収まる(QH-2)・select の候補の一覧がスクロールしない(QH-1)・右寄せの見出しの ⋮ とつまみ(QH-4)・列フィルターとツールパネルの的の大きさ(QH-5)・上が見出しに隠れたセルと拡大縮小の中の IME の変換中の入力受け(QH-3 / QH-7)。タッチと IME は Chromium だけ(ほかは skip)。
- `t-toolpanel-flash.mjs` はツールパネルを開いたまま開き直したときの枠の光り(0.46.1 から出ていなかった。2026-11-20 に Solid 版の確認で見つけた): 開いた直後は光らない / 開き直すと光り、終われば `ssg-toolpanel--flash` が外れる / 現れるときの動きをやり直さない(パネルが薄くならない)/ 続けて開き直しても光る / `motion="off"` では光らない。
- `t-shadow.mjs` は Shadow DOM の中のグリッド(1.3.0 / Solid 版の品質の段 2 S11-01〜05。`?s=shadow` = `shared.ts` の `mountPoint` が open の Shadow root の中に CSS の `<style>` と包む要素 `.shadow-app` を置き、その中に描く): Shadow root の中の CSS が当たる / ツールチップが出る(本物のマウス)/ 列メニュー(`Alt+↓`)と右クリックメニュー(`Shift+F10`)の ↓↑ が 1 つずつ動き、項目を本物のマウスで押せ、Shadow root の外を押すと閉じる / 列メニュー・列フィルター・右クリックメニュー・ツールパネル・ツールチップは `.shadow-app` の中に出て見た目が付く / ツールパネルを開くと選ばれたタブへフォーカス、`Escape` でグリッドへ戻る / `imeDirectInput` の変換の確定で編集が始まる(CDP の IME の模擬。Chromium だけ)。`wd.mjs` の CSS の探し方はこの host の Shadow root の中も見る(Playwright の CSS のロケーターと同じ)。
- `t-v130.mjs` は 1.3.0(Solid 版の品質の段 2)で直した所見の実ブラウザでの確かめ(Shadow DOM は `t-shadow.mjs`): `imeDirectInput` の待機中の入力受けが `PageDown` の後もアクティブセルに重なる / 範囲を `Escape` で外した後の `Ctrl+C` はアクティブセルの 1 セル / 編集していた行が絞り込みから外れたら打ちかけをその行へ確定し、フォーカスはグリッドに残る / エディタを開いたまま別のセルを押してすぐ打った文字がそのセルのエディタに残る。React 版と Solid 版(`SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/`)の両方で回す。axe の確認は `AXE_PATH` に axe-core の `axe.min.js` を渡したときだけ(WebDriver のブラウザでは中身をページで評価する)。headless の Firefox(geckodriver)は `hover: none` / `pointer: none` を返すので、ホバーの前提の RV5-4 は SKIP する(WebKitGTK と Chromium で見る)。
- `t-v141.mjs` は 1.4.1 で直した AP-11 の実ブラウザでの確かめ: custom エディタを開いたまま別のセル・列見出しを押すと、グリッドが編集を終えてエディタを閉じ、矢印キーが効き、フォーカスはグリッドに残る / onBlur で確定しない作り(ハーネスの既定)は打ちかけを書かない / onBlur でその場で(`window.__customEditorBlur = 'sync'`)・50ms 後に(`'timeout'`)`ctx.commit` する作りは、その値を編集していたセルに書き、押したセルがアクティブのまま / エディタの中を押しても閉じない。React 版と Solid 版(`SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/`)の両方で回す。
- `t-refetch.mjs` は 1.5.0 の `serverSideRefetch="keep"`(SSRM の取り直しの間に前の行を見せる)の実ブラウザでの確かめ: `?s=ssrm` に `__setProps` で渡し、`__ssrm.latency` を伸ばして取り直しの間を見る。並べ替えた後は前の行のまま、ルートに `.ssg-root--refetching`・表に `aria-busy`・本体の見えている所に薄くする面(濃さ 0.55 で、列見出しの下からスクロールバーの手前まで。行そのものは中央・固定列のペインとも不透明 = 固定列の下が透けない)・列見出しのすぐ下に 2px の流れる線 / 前の行を見せている間は Enter でエディタが開かない / 届いたら一度に差し替えて外れる / `refreshServerSide()` でも同じでスクロール位置を保つ / 見えている範囲の取得に失敗したら読み込み中の行とエラーバー、再試行で届く / `motion="off"` では線が止まって全幅 / 既定(`'skeleton'`)は読み込み中の行で何も付かない。スクリーンショットは `.out/refetch-<版>-<ブラウザ>-during.png`。React 版と Solid 版(`SSG_AUDIT_FRAMEWORK=solid`)の両方で回す。
- `t-header-groups.mjs` は 1.6.0 の列のグループ(多段の列見出し `columnGroups`)の実ブラウザでの確かめ: `?s=groups`(2 段のグループ・固定列で分かれるグループ・開閉できるグループ・中央寄せの名前)。グループの見出しの位置と幅が中の列とそろう / グループに入らない列と浅いグループの列の見出しは上まで伸びる / 固定の境目で分かれたグループは両方のペインに名前 / 段ごとの `role="row"` と `aria-colspan`・列見出しの行の `aria-rowindex` / `headerAlign` / 縦にスクロールしても段が上に留まる / 横に流すと名前が見えている所に留まる(幅 900px で見る)/ 押すと中の列を選び `Shift` で広げる / 開閉と `keep` の列・`onColumnGroupOpenChange`・`getState()`・`setColumnGroupOpen` / 右端を引くと中の列の幅が比のまま / 列はグループの中だけで動き、グループの掴み手でグループごと動く / ツールパネルのグループ / エクスポートの `includeColumnGroups` / ページの例外なし(25 項目)。スクリーンショットは `.out/header-groups-<版>-<ブラウザ>.png`。React 版と Solid 版(`SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/`)の両方で回す。
- `t-select-search.mjs` は 1.7.0 の検索できる選択エディタ(select の `search` / `allowFreeText` / `loadOptions` / `fillRow`)の実ブラウザでの確かめ: `?s=basic&ss=1`(`shared.ts` の `withSelectSearchColumns` = カスタムの列を 600 品目の検索の選択 + `fillRow`(備考は読み取り専用、チタンの品目は数量 -1 で reject)、状態の列を `allowFreeText`、スコアの列を `loadOptions`(`window.__selectSearch` の `latency` / `failNext` / `calls`))。打ち始めで絞って開く・読み上げの属性・太字 / ↓ と Enter の確定と `fillRow` の 1 回の `onRowsChange`・reject の項目を飛ばす・元に戻す 1 回 / 先頭一致が上・ひらがなとカタカナ・全角と半角 / `F2` で全件・今の値・全部選んだ文字・仮想化・`PageDown` / 一致なし・`Escape`・候補の押下・グリッドの外の押下 / `allowFreeText` の確定(Enter・Tab・別のセルの押下)・↓ で候補へ・名前と同じ文字 / `loadOptions` の最初の要求・読み込み中・約 200ms 待つ・前の要求の中断・読み込み中の Enter・失敗と再試行・閉じたら中断 / IME の変換中は絞らない・`imeDirectInput`(CDP の模擬。Chromium だけ)/ 一覧の位置(下に余地が無ければ上)/ SSRM の `fillRow` は `updateRows` 1 回(44 項目)。スクリーンショットは `.out/select-search-<版>-<ブラウザ>.png`。React 版と Solid 版(`SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/`)の両方で回す。
- `t-change-tracking.mjs` は 1.8.0 の変更の追跡(`trackChanges`)の実ブラウザでの確かめ: `?s=basic&tc=1`(どのシナリオでも `trackChanges` と `onChangesChange` の記録を付け、右クリックメニューの先頭に `params.revertItems`)。どの手順の後も、描いているすべてのセル・行番号・行の未保存の印を `getChanges()` と照らし合わせる / 三角の位置と大きさ・色・ツールチップと読み上げの説明・行番号の点 / 元の値へ打ち直す・元に戻す / やり直す・貼り付け・`Delete`・チェックボックスの `Space`・フィルハンドル / 並べ替え・絞り込み・少しずつと遠くへの縦のスクロール(Solid 版の行の使い回し)・横のスクロール / 右クリックの「変更を取り消す」(セル・行・選択範囲)と元に戻す / 保存済みにする(送った内容だけ)・外からの差し替え・`revertChanges` / 切り替え / Windows のハイコントラスト(Chromium だけ)/ 英語(59 項目)。スクリーンショットは `.out/change-tracking-<版>-<ブラウザ>.png`。React 版と Solid 版の両方で回す。
- `t-tree-data.mjs` は 1.9.0 のツリーデータ(`treeData`)の実ブラウザでの確かめ: `?s=tree`(shared.ts の `harnessTreeParent` = 行の id から親を決める 4 段の木。木の列は名前、`&td=<数>` で `defaultOpenDepth`)。どの手順の後も、描いている行の深さ(`aria-level` / `data-ssg-tree-level`)・字下げの幅・開閉の印・子を持つ行の数量の集計を id から求めた値と照らし合わせる / 印のクリック(下が少し隠れた行でも効く・アクティブセルは動かない)・`Alt+Shift+↓` / `↑`・閉じて隠れた行のアクティブセル / 集計のセルは編集しない・コピーは集計値・木の列のエディタは字下げの右から・末端の行を直すと親の集計が変わる / きょうだいの中の並べ替え(`getExportData` の `treeLevels`)・全体フィルター(当たった行とそこまでの親、当たっていない親は薄い文字。子を持つ行が当たったらその下の行も当たった行 = 実アプリの点検の後の Q1)・集計のセルの目印(Q2)・閉じた親の行番号の未保存の点(Q3。`trackChanges`)・検索で閉じた親を開く・縦のスクロール(Solid 版の行の使い回し)・列幅の自動調整・CSV の `treeIndent` / 100 万行の全部開く / 閉じる / `revealRow` の時間(53 項目)。スクリーンショットは `.out/tree-data-<版>-<ブラウザ>.png`。React 版と Solid 版の両方で回す。
- `t-entry-row.mjs` は 1.10.0 の入力行(`newRow`)・行の追加と削除の追跡(`trackChanges={{ rows: true }}`)・Excel のキー(`excelShortcuts`)の実ブラウザでの確かめ: `?s=basic&nr=1&tc=rows`(`nr=1` で入力行、`tc=rows` で行の追加と削除も追う、`xk=1` で Excel のキー 7 つ。React 版と Solid 版の main.tsx に同じ口)。入力行の印(＊ / ✎・読み上げの名前・`aria-rowindex`)と空の入力行の文字・件数とエクスポートに入らない / `createRow` は編集を始めたときに 1 回 / `Enter`・ほかの行へ移る・グリッドの外を押すで行になる・下書きと `Escape`・元に戻す / やり直す / 空の入力行の最後の列の `Tab` でグリッドの外へ / 下書きが並べ替え・絞り込み・外からの差し替えの後も残る / 入力行からの貼り付け・範囲の選択と全選択とコピーは入力行を含まない・`focusNewRow()` / 足した行と消した行の印・バー・`getChanges()`・保存済みにする・取り消す / IME オンのままの打ち始め(Chromium の CDP だけ)/ タッチで入力行を押す / `Ctrl+D`・`Ctrl+R`・`Ctrl+;`・`Shift+Space`・`Ctrl+Space`・`Ctrl+Enter`・`Ctrl+X`(同じ文字を貼ると元を空にする・間に元が変わったら消さない)/ 書いていない表は 6 つのキーを受けず切り取りは効く・`excelShortcuts={false}`(69 項目)。WebKitGTK はスクロール領域の下端から約 18px を重なるスクロールバーの当たり判定にする(BR-4 と同じ)ので、入力行はセルの上の方を押す。スクリーンショットは `.out/entry-row-<版>-<ブラウザ>.png`。React 版と Solid 版の両方で回す。
- `t-editors.mjs` は 1.11.0 のエディタの種類の実ブラウザでの確かめ: `?s=basic&ed=1`(`shared.ts` の `withEditorColumns` = 日付の列をカレンダー(`picker: 'calendar'`)に、始業(time)・枠(time の `picker: 'list'`、`step: 30`)・予定(datetime の `timeInput`、`defaultTime: '09:00'`)・記録(datetime)・タグ(複数選択・検索なし・`clipboard: 'label'`)・担当(複数選択・`search`・40 人)・値(`editorForRow`: カテゴリ A = number・B = select・C = カレンダー・D = checkbox)の列。数量・単価などの列は外す。幅 1700px)。行ごとのエディタの描き方とエディタ・縦のスクロールの後(Solid 版の行の使い回し)/ 時刻の「930」「3pm」・`↑` `↓` の刻み・読めない文字の知らせ・`Escape`・元に戻す・空のセルの `↑` / 時刻の一覧の 48 件・ハイライトと読み上げ(combobox / listbox)・`↓` は一覧の下・押して確定・刻みに無い時刻 / カレンダーの `role="dialog"`・位置・`↑` で翌日・次の月・日を押して確定・「12/5」・`Escape`・今日・クリア・月の段 / 日時のセルの文字・日を押すと日付だけ・時刻の入力欄(打つ・`↑`・`Enter`)・時刻だけ・日付だけ(`defaultTime`)・フォーカスが外れたら確定 / 複数選択のチップと切れたときのツールチップ・`Space` / `Home` / `End`・候補の順に確定・押しても閉じない・別のセルを押すと確定・`Escape`・チップの ×・コピー(名前 / 値)・貼り付け・元に戻す・エクスポート・グローバルフィルター・検索ありの絞り込み・`↓` の後の `Space` と打ってすぐの `Space`・`Backspace` / 画面の下の行でカレンダーと一覧が画面に収まる / タッチ(CDP の模擬。Chromium だけ)はブラウザの入力欄 / 別視点のレビューの修正(フィルハンドルの時刻・複数選択の文字の条件・日時のグローバルフィルター・複数選択の検査の知らせの位置・編集の間に行の種類が替わったら取り消す)/ 英語の区切りと案内とカレンダーの見出し(68 項目)。スクリーンショットは `.out/editors-<版>-<ブラウザ>.png`。React 版と Solid 版の両方で回す。
- `t-replace-copy.mjs` は 1.12.0 の検索と置換・書式つきのコピーの実ブラウザでの確かめ: `?s=basic&n=40`(と `n=2500`・`ssrm`・`lang=en`)を開いてから `__setProps` で `find={{ replace: true }}` / `copyFormat: 'rich'` / `copyHeaders` / `columnGroups` を付ける。置換: `Ctrl+F` は置換の段を閉じた形・`Ctrl+H` は開いた形(検索の欄の中の `Ctrl+H` も)・▸ の開閉と名前・置換後の欄 / チェックボックスの `Esc` で閉じてグリッドへ / 置換後の欄の `Enter` で 1 件ずつ・すべて置換は `onRowsChange` 1 回・知らせ・元に戻す 1 回 / 自作のエディタの列は飛ばして知らせ・印はそのまま / 選択の列は候補の名前のときだけ値を書く / 「選んだ範囲だけ」の知らせ・薄い色の位置・件数と置換は範囲の中だけ / ハンドルの `openFind({ replace: true })` のすぐ後の `replaceAll`(サイトのデモのボタン)・`replaceNext` / 読み取り専用の表・serverSide の表(開発時の警告)・英語。書式つきのコピー: クリップボードへ書いたものを記録する(`clipboard.write` / `copy` イベントの `setData` / `writeText` を包む。書く道はそのまま)。既定は `writeText` だけ / `copyHeaders` の TSV / text/plain と text/html の両方・見出しの 2 段(rowspan / colspan)・太字と地の色・罫線・寄せ・画面と同じ文字・`mso-number-format`・チップとカラースケールの色(ライトの既定値の #hex)/ contenteditable へ実際に `Ctrl+V`(3 つのブラウザとも。Chromium は本物のクリップボードも読む)/ `ClipboardItem` を消して copy イベントの道(書けて貼れる・受け口が残らない)/ 同じ表へすぐ貼ると見出しを飛ばす・並べ替えた後は見出しも値 / 切り取りは見出し無し / ダークの表でもライトの色 / 20,000 セル以下は表・超えると TSV だけ。スクリーンショットは `.out/replace-copy-<版>-<ブラウザ>.png`。React 版と Solid 版の両方で回す。
- `t-range-diff.mjs` は 1.13.0 の範囲の飾り(`rangeDecorations`)と差分の表示(`trackChanges` の `baseline`)の実ブラウザでの確かめ: `?s=basic&n=300`(と `n=20000&lang=en`)を開いてから `__setProps` で飾りと `trackChanges` を付ける(baseline は `__rows()` の写し、今の行は `__setRows` で 2 の名前・5 の単価と備考・180 の単価を変え、4 と 7 を消し、9001 を足す)。範囲の飾り: 枠がセルを合わせた四角と同じ(左 / 中央 / 右のペインに分ける・続いている境目にだけ線を引かない・離れた行は分ける・隠した列は描かない)/ 名札の場所(上の線にまたがる・左端の列が数値なら左・両端が文字なら右・一番上の行は内側・220px で切る)/ 色・塗り・破線・`aria-hidden`・枠の上からセルを押せる・アクティブセルの説明に名札 / 範囲を変えても同じ要素・`motion="off"` / 並べ替え・絞り込み・列を隠す・縦横のスクロールの後に、見えているすべてのセルについて範囲の中なら同じペインの枠の中・外なら外(`elementFromPoint` で隠れたセルを外す)/ 200 個の速さ・1,000 を超えたら 1 回警告 / ハイコントラスト(Chromium だけ)。差分の表示: 印・色・ツールチップ・削除の行の場所と「−」・行番号を取らない・バーの件数・`getChanges()` / ▼ と `goToNextChange` の順(削除の行の目印・追加の行は今の列・遠くの変更へスクロール・端から反対の端へ)・▲ の後もフォーカスはボタン / `↓` は削除の行を読み飛ばす・押してもアクティブセルにならない・`Ctrl+C` に入らない / 打ち直し・元に戻す・`onChangesChange` の回数 / `revertChanges()` と 1 回の元に戻す・0 件のときの ▲ ▼ / `changedOnly`・`showOriginal`・並べ替えと絞り込みの中の削除の行 / 縦横のスクロールの後も印が `getChanges()` と同じ(Solid 版の行の使い回し)/ `markChangesSaved()` の警告は 1 回・外す / 2 万行の比べ方の速さと 1 行だけ変えたときの数え直し・英語(81 項目)。スクリーンショットは `.out/range-diff-<版>-<ブラウザ>-decorations.png` / `-diff.png`。React 版と Solid 版の両方で回す。
- `t-agent-tools.mjs` は 1.14.0 の AI エージェントの道具(`/ai` の `createGridAgentTools` / `registerGridAgentTools`)の実ブラウザでの確かめ: `?s=basic&n=60&tc=1` を開き、`window.__agent` から道具を作って(名前 `audit`・行は 20 行まで・選択は 30 セルまで・書くのを許す・`secret` は `columnHints` で見せない)呼ぶ。道具の一覧と注釈 / `get_view`(件数・行のデータを返さない・見せない列を出さない)/ `set_view`(絞り込み・並び・列を隠す → 表の行と見出し・`getState()`・`dropped`・refine の何も変えない答え)/ `read_rows`(上限・`more`・行のキーが `data-row-key` と同じ並び・select の列は候補の名前)/ `go_to_row`(文字で書いた数のキー・画面の中でアクティブ・絞り込みで隠れた行は失敗)/ `read_selection`(マウスで選んだ範囲・`Ctrl+A` で `truncated`)/ `set_cells`(全角の数・候補の名前・チェックボックス・reject の検査・候補に無い値・見せない列・無い行 → 表の文字と未保存の印・`onRowsChange` 1 回・本物の `Ctrl+Z` 1 回で全部戻る・同じ値・上限)/ `confirm`(false で書かない・Promise の true)/ 表の `readOnly` / 模擬の `document.modelContext` への登録と abort / 失敗の形と `onToolCall`。Chromium では `--enable-features=WebMCP` で起動した本物の `document.modelContext` にも登録し、`getTools()` の名前と注釈・`executeTool` で読む / 書く・同じ名前の登録し直し・abort を見る(47 項目。Firefox / WebKit は本物の WebMCP を SKIP)。スクリーンショットは `.out/agent-tools-<版>-<ブラウザ>.png`。React 版と Solid 版の両方で回す。2.2.0 で道具を広げた分(PR #125。詳細フィルター・ページ・開閉・行の選択・変更を読む / 戻す・列の固定と並び)と、メモの書き込み・行の追加と削除(`?s=basic&n=60&tc=rows` の別のページ。`set_notes` の `confirm` の要求とメモの印・`onCellNotesChange`・`read_rows` の `notes`、`add_rows` の位置・値・追加の印・足した行を選ぶ・`onRowsChange` 1 回・本物の `Ctrl+Z` 1 回、`delete_rows` の消した行の値・見せない列に値のある行を消さない・`confirm` の false、`readOnly` の間)を足して 123 項目(Firefox / WebKit は 119 項目 + 本物の WebMCP の SKIP)。
- `t-pagination.mjs` は 1.15.0 のページ送り(`pagination`)と読み込み中の表示(`loading`)の実ブラウザでの確かめ: `?s=basic&n=230` に `__setProps` で渡す。ページ送り: 既定の下部バーの右の部品(行の範囲・番号のボタン・表示件数・今のページの `aria-current`・最初は `onPageChange` も読み上げも無し)/ 1 ページ目の `Ctrl+End` はページの最後の行・↓ / `PageDown` でほかのページへ移らない / 次へ・番号・表示件数・`setPageSize` で替える(行番号と `aria-rowindex` は通し番号・スクロールは先頭・`onPageChange` 1 回・読み上げ・アクティブセルは新しいページの先頭の行)/ 全選択と `Ctrl+C` はページの中だけ / `selectCell` でほかのページへ替えて見せる・検索・元に戻すはそのページへ / 途中のページの下端から貼っても行を足さず次のページの行を書かない・最後のページでは足す / 絞り込みで 1 ページ目 / エクスポートの `'view'` と `'page'`・`getState` と `onStateChange` のページ / 表が狭いと「‹ 3 / 5 ›」(件数のあるバーは 1000px 以下・帯は 480px 以下)/ 下部バーを出さない表の帯 / ダーク / 入力行は最後のページだけ / `autoPageSize`(縦のスクロールが出ない・高さを変えると数え直して前の先頭の行のページへ)/ serverSide の通し番号(読み込み中の行も)と取りに行く範囲。読み込み中: 行が無い間の骨組み(`aria-hidden`)・`.ssg-root--loading`・`aria-busy`・空の表の文を出さない・下部バーの「読み込み中」/ 行がある間の面と線・エディタが開かない・元に戻すが効かない・選択とコピーはできる / 外すと積んでいた元に戻すが効く / ページ送りと一緒(50 項目)。スクリーンショットは `.out/pagination-<版>-<ブラウザ>-*.png`。React 版と Solid 版の両方で回す。
- `t-cell-span.mjs` は 1.16.0 のセルの結合(列の `spanRows` / `colSpan`)の実ブラウザでの確かめ: `?s=basic` の行と列を `__setRows` / `__setColumns` で替える(カテゴリは 4 行ずつ同じ値・70〜129 行目は 60 行の長い結合、有効は 3 行ずつのチェックボックス、備考は id が 10 の倍数の行だけ右のスコアまで)。描き方(始まりの行のセル 1 つで高さ 4 行・隠れる行は描かない・`aria-rowspan` / `aria-colspan` と `data-ssg-*-span`・文字の箱・結合しない列は印なし・`aria-rowcount` は不変)/ 縦のスクロールで文字が列見出しの下に留まる・窓より上から続く結合も 1 つで文字が見える / 長い結合の途中から右で入ると左上がアクティブ・もう一度右で入った行の右へ / 押すと左上・範囲は結合まで広がる・↓ は結合の下へ / エディタは一番上の 1 行・確定と貼り付けと `Delete` とチェックボックスはすべての行へ 1 回(`onRowsChange` 1 回・元に戻す 1 回)/ コピーは行ごと / 結合のセルにホバーの色を塗らない / `getExportData` の `cellSpans`・CSV / 検索は 1 つと数える / 並べ替えで結び直す(期待と比べる)/ 結合を外すと印が残らない / ページの境で切れる / 行のドラッグの間は外す / 別視点のレビューの修正(重なる結合を押す・行の選択の塗り・列のホバーの帯・高い結合を押してもスクロールしない・`PageDown`・縮めたスクロールと固定したラベル行の下の文字)/ 実アプリの点検の修正(1 つの結合のコピーを別の結合へ貼るとその結合だけを埋める・`Shift`+クリックの選び直しは広げる前の起点から・キーで入った高い結合は左上へスクロール)(53 項目)。スクリーンショットは `.out/cell-span-<版>-<ブラウザ>-*.png`。React 版と Solid 版の両方で回す。
- `t-header-filter.mjs` は 1.17.0 の見出しのフィルター欄(`headerFilters`)と 2 つの条件(`filterConditions`)の実ブラウザでの確かめ: `?s=basic` に `__setProps` で渡す。段の形(左・中央・右のペインに `role="row"` の段・`aria-rowindex` と `aria-rowcount`・欄のセルは列見出しの真下で同じ左端と幅と `aria-colindex`・Tab の順に入らない・欄の無い列の空のセル・選ぶ型の「すべて」)/ 打つと 300ms 後に絞る(`onFiltersChange` 1 回・記述子は 1.16 と同じ形)・`Enter` ですぐ・読めない式は赤い枠と書き方の例で前の条件のまま・離れると元の書き方・× で外して欄へ / 数の範囲と全角・日付の年の無い書き方と `>` は読めない・複合の文字 / `Esc` は打ちかけを戻して表へ / キー(1 行目の `↑`・`Tab` の順は欄の無い列を飛ばしペインをまたぐ・最後の欄の `Tab`・最初の欄の `Shift+Tab`・`↓`・`Alt+↓` で欄の下にフィルター画面・閉じると欄へ)/ 選ぶ型のボタン / フィルター画面の 2 つ目の条件(または)と欄の要約・要約を押すと開く・× / 条件のボタン(で始まる・空白)/ 英語 / 欄の中の貼り付け / 日本語の変換中は絞らない(Chromium の CDP)/ 縦に流しても見出しの下・`headerFilterHeight`・上の固定行と列のグループ / 横に流しても欄のフォーカスと打ちかけが残る / live の列のドラッグで欄も付いてくる・浮かぶ列に欄の写し / 強制カラーの枠(Playwright のメディアの模擬)/ serverSide の `query.columnFilters`(59 項目。WebDriver のブラウザでは時間の 2 つ・IME・強制カラーを SKIP)。スクリーンショットは `.out/header-filter-<版>-<ブラウザ>-*.png`。React 版と Solid 版の両方で回す。
- `t-menu-notes.mjs` は 1.18.0 の右クリックメニューの標準の項目(`enableContextMenu="standard"`)と画面で書けるメモ(`cellNotes` / `onCellNotesChange`)の実ブラウザでの確かめ: `?s=basic` に `__setProps` で渡す(`getContextMenuItems` を外すのはページの中で。WebDriver は引数を JSON で送るので `undefined` が消える)。メニュー: 項目の順と区切り・ショートカットの文字(`aria-hidden`)と `aria-keyshortcuts`・削除の色・読み上げの名前は項目の名前だけ(Playwright の `getByRole`)/ 範囲の外と中のコピー・切り取りから貼り付けと元に戻す・貼り付けられないときの知らせ・内容を消すと元に戻す・本物のクリップボードの文字をメニューで貼る(Chromium だけ)/ 上と下に行を挿入(選んだデータ行の数)・行の削除・値で絞り込む・並べ替え・行見出しの右クリック・`readOnly` と `loading` の間の項目・`Shift+F10`・自分の項目と名前だけの配列・Mac の表記(`navigator.platform` を替える)/ 行グルーピングの表 / メモ: 印とツールチップ・メニューから足す(`role="dialog"`・セルの横・`Ctrl+Enter`)・`Shift+F2` で直す・`Esc`・外を押すと保存・ページを流すとセルに付いていく・表を流すと保存して閉じる・消す・読み取り専用のメモ・元に戻すに入らない・並べ替えに付いていく・`openCellNote`・エクスポートの `notes`・右端で左へ開く・見るだけの表 / 実アプリの点検の修正(貼り付けを読めないときに対象を選ぶ・`loading` が始まるとメニューを閉じる・`canEditCell` で書けない対象の切り取りと内容を消すは押せない形・キーの表示のあるメニューの幅・`Shift+F2` の直後に続けて打った文字はメモへ・並べ替えで行が動いたら保存して閉じる・`openCellNote` でアクティブセルも移る)(73 項目。WebDriver のブラウザでは `getByRole` と本物のクリップボードを SKIP)。スクリーンショットは `.out/menu-notes-<react か solid>-<ブラウザ>-*.png`。React 版と Solid 版の両方で回す。
- `t-multi-range.mjs` は 1.19.0 の複数の範囲(`multiRangeSelection`)の実ブラウザでの確かめ: `?s=basic` に `__setProps` で渡す。足し方(`Ctrl` + クリック・`Ctrl` + ドラッグ・選んだ所の上でもう 1 つ・行番号・列見出し・列見出しの `Ctrl+Shift` は足さない・Mac の `⌘` で足し `Ctrl` + クリックは範囲を変えない = `navigator.platform` を替える)/ 見た目(足した範囲は 1px の `.ssg-selection-overlay--extra`・最後の範囲は今の枠・重なりは同じ所に 2 つ・`aria-selected`・固定列をまたぐ範囲・縦のスクロール)/ 下部バー(番地・「ほか N」・重なりを 1 回・集計)/ `Shift` + クリックと `Shift` + 矢印とフィルハンドルは最後の範囲 / 外れ方(クリック・矢印・`Ctrl+A`・`Esc`・並べ替え・ページ替え・prop を外す)/ `selectRanges` の 100 まで・prop なしは最後の範囲だけ / `Delete` と元に戻す 1 回(範囲も戻る)・行か列がそろうコピー・つなげない / 重なる範囲と切り取りと 2 つ以上のセルの貼り付けは案内だけ・1 つのセルの貼り付け・`Ctrl+Enter`(`excelShortcuts`)・右クリックの標準の項目・検索の「選んだ範囲だけ」/ ページ送りの表の列の範囲の数 / 英語とダーク(64 項目)。`selectRanges` は `selectRange` と同じく最後の範囲のアクティブセルへスクロールするので、押す前に上へ戻す。スクリーンショットは `.out/multi-range-<react か solid>-<ブラウザ>-*.png`。React 版と Solid 版の両方で回す。
- `t-row-height-edit.mjs` は 1.20.0 の行ごとの高さ(`getRowHeight`)・折り返す列(`wrapText`)・行単位の編集(`editMode: 'row'` / `validateRow`)の実ブラウザでの確かめ: `?s=basic` / `?s=big` に `__setProps` で渡す。高さ = 関数の値の行と既定の行・次の行の位置・固定行の `ctx.pinned`・背の高い行の文字は真ん中・`wrapText` の列は上にそろえて折り返しセルの下で切れる・画面より上の行の高さが変わっても見ている行が動かない(見直し QA-6)・100 万行 × 行ごとの高さで本体が上限(Chromium / WebKit 15M px・Firefox 8M px)で止まり `Ctrl+End` / `scrollToRow(500000)` / `Ctrl+Home` がずれない。行の編集 = 帯(行の下・右寄せ・`role="group"` と名前・下の端の行と 100 万行の最後の行では上・縦のスクロールで付いていき見えなくなったら隠す)・`Tab` の下書き(rows は変えない)・`Enter` で 1 回の `onRowsChange` と元に戻す 1 回・`Esc` の取消・最後の欄の `Tab` → 保存 → 取消 → 最初の欄・帯のボタン・`validateRow` のエラーの帯と赤い欄(ツールチップと読み上げの説明。見直し QB-6)・エラーを押すとその欄・ほかの行を押すと保存(通らなければ留まりエラーの欄にフォーカス、打った 1 文字目も残る = 段 6 で直した 2 つ)・表の外を押すと保存・外のボタンの `stopRowEdit({ cancel: true })` は取消(見直し QB-1)・エディタへ貼った Excel の 1 行は右の欄へ・編集中の行の `Delete` は下書き・ほかの行への貼り付けは行の検査で書かない(案内)・`rowKeyGetter` の無い表で上に行を足しても同じ行に保存(見直し QA-1)・背の高い行の帯とエディタ・ハイコントラストの枠(Chromium だけ)・英語。React 版と Solid 版(`SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/`)の両方で回す。スクリーンショットは `.out/row-height-edit-*.png`。
- `t-advanced-filter-print.mjs` は 1.21.0 の詳細フィルター(`enableAdvancedFilter`)と印刷(`print()` / `printShortcut`)の実ブラウザでの確かめ: `?s=basic` / `?s=ssrm` / `?s=groups` / `?s=big` に `__setProps` で渡す。詳細フィルター = `openAdvancedFilter()` でツールパネルが 560px で画面の中に開く・条件が無いときは「+ 条件」へフォーカス・値の無い条件は使わない・下書き(表は変わらない)・「適用」で絞り込みフォーカスは組み立ての画面の最初の操作(見直し QA-8)・チップ「詳細」と上部バーの要約・列フィルターと「かつ」・パネルの「すべてクリア」は詳細フィルターを残す・「のどれでもない」= set include + `not`・狭い画面(380px)でパネルは画面の中・はみ出さない・候補が折り返しても × は 1 行目の右端(見直し S5-1。WebDriver のブラウザは窓を約 500px より狭くできないので SKIP)・読めない値の欄だけ `aria-invalid` と条件の行の group(QA-9)・元に戻す・まとまり・下書きはパネルを閉じても残る・チップを押すと開き × で外す・隠した列の条件はその条件の列の欄にだけ出る・英語・serverSide の `query.advancedFilter`・100 万行で「または」の 2 つの条件が 10 秒以内。印刷 = `print()` の `opened` と行の数・枠の `window.print` を 1 回・題名と要約・見出しは `<thead>`(ページごとに繰り返す)・`print-color-adjust: exact` と `@page` の向き・チェックボックスの列は ✓ と空(QB-7)・隠した列は入れない・横に長い表は用紙の幅に収める・閉じたら枠を外しフォーカスを表へ(QB-1)・選んだ範囲 / 横向き / 要約なし・詳細フィルターの要約・列のグループの見出し・5,000 行を超えると確かめの画面(フォーカス・`Esc` で `cancelled`・続けると `opened`)・50,000 行を超えると案内だけ(`tooMany`)・`printShortcut` の表の中の `Ctrl+P` は表の印刷でブラウザの印刷を止める・編集中は確定してから(QB-4)・無い表は素通し(Chromium だけ)。段 6c(実アプリの点検の直し)= 「+ 条件」の後は足した行の列の選択へ・値の欄の `Enter` で適用(読めない値の欄では何もしない)・「のどれか」の候補は × より前(読む順)で × は見た目で 1 段目の右端・× の後は隣の行へ・読めない値の赤い枠と `aria-describedby`・`enableAdvancedFilter` の無い表の `openAdvancedFilter()` は開かず開発時に警告・合計行の数は折り返さない・縦の結合は 8 行ごとに区切って値を書き直す・リセットの CSS(`* { margin: 0 }`)の下でも確認の画面は中央。枠の `window.print` は `HTMLIFrameElement.prototype.contentWindow` を包んで記録し、閉じたのは枠の window へ `afterprint` を送って模す(本物の印刷の画面は開かない)。React 版と Solid 版(`SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/`)の両方で回す。スクリーンショットは `.out/advanced-filter-print-*.png`。
- `t-hide-reshow.mjs` は 2026-12-18 に直した DF-1(列の仮想化を自前にした PR #124 で直した、`@tanstack/virtual-core` の頃からの不具合)の実ブラウザでの確かめ: `?s=basic&wide=60` で横にスクロールした直後(止まった判定の 150ms より前)に表の親を `display: none` で隠し、止まった判定の後(と前)に出し直すと、中央の列見出しが今の横の位置で見えている幅を覆う(空の所が無い)・止まった後に隠す形(前から正しかった形)も同じ・出した後のスクロールでも列が描かれる。時間に左右されないよう、スクロール → 隠す → 出すはページの中の 1 回の evaluate で行う。直す前の版では最初の 2 つが中央の全体が空で FAIL(Chromium・Firefox・WebKitGTK、React 版・Solid 版とも)。React 版と Solid 版(`SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/`)の両方で回す。
- `t-popup-slots.mjs` は 2.3.0 のポップアップの中身を描く口(`renderCalendar` / `renderCalendarDay` / `renderOption` / `optionHeight`)の実ブラウザでの確かめ: `?s=basic&ed=1&ps=1`(`main.tsx` / `solid/main.tsx` の `HarnessCalendar` / `HarnessOption` を渡す。行の高さ 40px)と `?ps=day`(`renderCalendarDay` だけ)。セルのエディタのカレンダー = 描いた中身(`where: 'editor'`・列・42 日・今の日の印)・枠が中身に合う・フォーカスは入力欄のままでボタンは `tabindex="-1"`・`↑` で印が動く・次の月・日を押して確定と元に戻す・月の段・`Escape`・今日・クリア、日時 = 描いたカレンダーと時刻の入力欄・日を押すと日付だけ変えて続け `Enter` で確定、候補の行 = 時刻の一覧・select・複数選択・検索つき(`ctx.list`・高さ・中身が切れない・ハイライトと選択の印・`↓`・押して確定・`Space`・当たった所と補足・見えている行だけ)、列フィルターの日付の欄 = `where: 'filter'`・ボタンに `Tab` で届く・日を押す / キーボードで選ぶ / 月を送った後もフォーカスは欄の入力欄(見直し R-中1)・`Escape` はカレンダーだけ、`renderCalendarDay` = 内製の日のボタンの中だけ・読み上げの名前は内製のまま・押すと確定・フィルターでも描く、口を使わない表 = 内製のカレンダー・行にインラインの高さを書かない(28px)。Solid 版だけ ↓ で `renderOption` を呼び直さない(ctx の項目が付いてくる)ことも見る。Solid 2.0 の JSX は `aria-pressed={true}` を値の無い属性にするので、`solid/main.tsx` は `'true'` / `'false'` の文字で書く。React 版と Solid 版(`SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/`)の両方で回す。スクリーンショットは `.out/popup-slots-*.png`。
- `t-popup-slots-2.mjs` は 2.4.0 のメニュー・メモ・検索バーの中身を描く口(`renderMenu` / `renderMenuItem` / `renderNoteEditor` / `renderFindBar`)の実ブラウザでの確かめ: `?s=basic&ps=2`(`main.tsx` / `solid/main.tsx` の `HarnessMenu` / `harnessNote` / `harnessFind` を渡す。`window.__psMenuDefault = 'column'` で列メニューだけ `undefined` を返す)・`?ps=item`(`renderMenuItem` だけ。コピーは `undefined`)・`&pstall=1`(画面より背の高いメニュー)。右クリックのメニュー = 枠が中身の幅に合い画面に収まる・フォーカスと ↑↓ Home End Enter Escape・押せない項目を飛ばす・標準の項目の名前・開いた後に大きくなったら置き直す・背の高いメニューは縦だけスクロール、列メニュー = 列の固定の 3 つ(`menuitemradio`)も ↓ で通る・押すと効く、メモの画面 = Shift+F2・打つ間のフォーカス・Ctrl+Enter / 描いたボタン / 外を押す / Escape・Tab の行き来・見るだけ、検索バー = 1 文字ずつ打つ間のフォーカス・件数・置換の段と「選んだ範囲だけ」・`readOnly` にしてもフォーカスが残る。口を使わない表に枠の印(`--custom`)が付かないことも見る。WebKitGTK はドライバの Shift+Tab の `key` が `Unidentified` なのでその 1 項目を SKIP。
- `t-popup-slots-3.mjs` は列の自前のフィルター画面(列の `renderFilter` / `filterValueFormatter` / `collectFilterOptions`)の実ブラウザでの確かめ: `?s=basic&ps=3`(`main.tsx` / `solid/main.tsx` の `harnessFilters` を `shared.ts` の `withCustomFilters` が列に付ける)+ `headerFilters`。すぐ効くチップ = 枠が中身の幅・最初のボタンへフォーカス・候補・押すと効いて開いたままフォーカスも残る・見出しの欄と件数バーの条件の文字・`Tab` の巡回、打ちかけ = 打つ間は表が変わらない・`Enter`・`Escape` と外側で捨てる・「適用」「クリア」・列の定義を作り直しても続く、`<form>` = `Enter` は送信 1 回・`data-ssg-filter-keep-open` の部品と中の `Escape` では閉じない、候補が届くまで `undefined`・背の高い中身・幅 500px の画面・閉じた後や列が消えた後に遅れて使う ctx・口を使わない表。48 項目。
- `t-ai-custom.mjs` は「カスタムした表も AI が扱える」(列の `ai`・道具の `actions`・`/testing` の `findAiGaps`)の実ブラウザでの確かめ: `?s=basic&aic=1`(`shared.ts` の `withAiColumns` がオブジェクトの値・自前の描き方・ボタン・自前のフィルター画面の列を付ける)。読む文字が画面と同じ・オブジェクトの上書きを飛ばす・`customFilters`・操作の確認(はい / いいえ / 聞く間に行が変わる / 確認の口が無い)・人の貼り付けの開発時の知らせ・本物の WebMCP(後の 2 つは Chromium だけ)。
- `t-v271.mjs` は 2.7.1 で直した 2.1〜2.7 の総点検(`docs/audits/2026-12-23-sweep/`)の所見の確かめ: 数値のエディタの上でホイールを回しても値が変わらず表はスクロールする(C2-02)/ 右クリックのメニューを開いている間に行が増えても、押した項目は右クリックした行に効き、行が消えたら閉じる(C2-04)/ 直した行を消して保存済みの値へ戻し、元に戻すと、直した値と未保存の印が戻る(C1-01)/ `?s=ssrm` で `find_rows` が 10,000 行を読んでも表が動かない(R3-04)。
- `t-v280.mjs` は 2.8.0 の性能の改善(同じ記録の PF-01 / PF-02)と R2-02 の確かめ: 描く口(`renderCalendar` / `renderCalendarDay` / `renderOption`)が `undefined` を返すと 7 か所とも口を書かない表と同じ中身・大きさ / 行グループの表で値だけが変わったときの集計が、最初から数え直した表示と同じ / 編集を続けた後の元に戻す・やり直すが 1 つずつ動く(暇を挟んだときも)。
- `t-v281.mjs` は 2.8.1 で直した 2.8.0 の総点検(`docs/audits/2026-12-25-sweep/`)の急ぎの所見の確かめ: 標準の右クリックのメニューを開いている間に行が減っても(削除・空・絞り込み・グループを閉じる)落ちずにメニューを閉じる(V1-05)/ メモを書いている間に行が減っても保存して閉じる(V3-02)/ 数値のエディタの上でホイールを回しながら打っても数字が落ちない(V1-08)/ 1 秒を超えてページを止める処理をはさんだ書き込みが両方残る(V1-03)。`/lazy` の V1-01 / V1-02 は単体のテストだけ。
- `t-touch.mjs` は 2.10.0 のタッチ操作(`touch`。`docs/audits/2026-12-25-touch/`)の実ブラウザでの確かめ: つまみの位置・引いて広げる・端の自動スクロール・固定列 / 結合 / 行ごとの高さ / 100 万行 / 右から左、長押しのバーとシート(出る場所・項目・切り取り / コピー / 貼り付け / 消す・元に戻す・閉じ方・フォーカス)、フィルのつまみ、マウスと指の切り替え、スワイプとダブルタップが今までどおりか、`touch` を書かない表。Chromium は CDP の本物のタッチ(`Input.dispatchTouchEvent`)、Firefox / WebKitGTK は合成した PointerEvent / TouchEvent を送る。`ONLY=<名前の一部>` でその部だけ、`SHARD=1/4` … `4/4` で部を分けて別のプロセスで、`TIMES=1` で部ごとの時間を出して回す。Chromium は 1 つのプロセスで 5 つのページを同時に開くので、ほかの重い仕事と一緒に回すとダブルタップの間が空く(押し直すが時間はかかる)。展開行の中の表は `?s=detail&nested=1`、ダイアログの中は `?s=dialog&host=<native|radixlike|mantinelike>`。
- `t-cards.mjs` は 2.10.0 のカード表示(`view="cards"`。`docs/audits/2026-12-26-card-view/`)の実ブラウザでの確かめ: 一覧(大きさ・スクロール・行の選択・グループ・ラベル行・ツリー・100 万行・serverSide)、編集画面(欄の種類ごとの書き方・検証・元に戻す・前へ / 次へ・右へ払って戻る・Tab の巡回・確かめの画面)、標準の検索窓、ページ送り、表とカードの切り替え、キーボードだけの操作、表の箱の中に開く形、読み取り専用、Shadow DOM とダイアログの中、右から左、英語、ダークと小さい画面、`view` を書かない表。部は独立しているので `ONLY=<部の名前の一部>`・`SHARD=1/2`(WebDriver は `1/4` ほど)で分けて回せる。`TIMES=1` で部ごとの時間を出す。指は `finger.mjs`(Chromium は CDP の本物の指、ほかは合成の指)で `t-touch.mjs` と共用。
- `t-contrast.mjs` は文字と枠の濃さ(`docs/audits/2026-12-31-accessibility/`)の実測: 約 117 の画面(本体・メニュー・フィルター・エディタ・カレンダー・検索・差分・読み込み中・タッチ・カードなど)をライトとダークで出し、画面の画像から文字の下の色を読んで、WCAG 2.2 の AA(文字 4.5:1、印と枠 3:1)に届かない所を出す(測り方は `contrast.mjs`)。Chromium だけ。`ONLY=<部の名前の一部>`、`VERBOSE=1` で届かない所を全部、`COVERAGE=1` で測れたクラス、`SHOTS=1` で画像を `.out/` に、`JOBS=<同時に開くページの数>`。`SSG_CONTRAST_THEME=mantine|heroui|shadcn|astryx` でデザインシステムのテーマ(`themes/*.css`)を測る(website の依存の CSS を読む)。色のトークンや `themes/*.css` を変えたら、既定と 4 つのテーマを回す。
- `t-keyboard-moves.mjs` は引かずに動かす方法(`docs/audits/2026-12-31-accessibility/` の 3)の確かめ: 列の移動と幅(列メニュー・`Alt+Shift+←/→`)、行の移動、範囲を埋める、行番号のメニュー、並び替えのタブのつまみ、押した所と違う所で離したら動かないボタン(WCAG 2.5.2)、読み上げへの知らせ。`ONLY=<部の名前>`(`columns` / `groups` / `width` / `rows` / `fill` / `rowmenu` / `sortpanel` / `press`)。
- `t-focus-order.mjs` はフォーカスの順番と閉じ込め(同じ記録の 4-1。WCAG 2.4.3 / 2.1.2 / 2.4.11 / 3.3.1)の確かめ: 表の前から `Tab` で入って後ろへ出られる・`Shift+Tab` で戻れる・止まる順番が見た目の並びと同じ、開いた画面は `Escape` で閉じて開いた所へ戻る、検索バーに隠れたセルを表にいるまま見える形に戻せる、列フィルターの読めない値の理由。`ONLY=page` / `popups` / `hidden`、`VERBOSE=1` で止まりを全部出す。
- `t-contrast.mjs` に `LAYOUT=size|spacing|focus|reflow|names` を付けると、濃さの代わりに同じ画面で、押す所の大きさ(2.5.8)・文字の間隔を広げたときの欠け(1.4.12)・フォーカスの見え方(2.4.7 / 2.4.11)・幅 320px での収まり(1.4.10)・名前の無い部品と見える文字と違う名前(4.1.2 / 2.5.3)を測る(中身は `a11y-layout.mjs`)。
- `t-bom.mjs` は BOM の見本(`registry/bom/ja` の正展開・逆展開・比較)の実ブラウザでの確かめ: 別のページ `/bom/`(`bom/main.tsx`。`?s=fan` / `?s=loop` / `?s=big` / `?s=compare` / `?s=compare-same` / `?s=compare-big`)。字下げ・開閉・段数・台数の欄・部品ごとの合計・2 つの画面の行き来・検索・CSV の中身・狭い画面・文字の濃さ(ライト / ダーク / `color-scheme` を書いていないダーク)・8 万行の構成・比較(次の違いの一周・違いだけの表示)。部は独立なので `ONLY=explosion,links` のように分けて同時に回せる。React 版だけで、`audit:test` には入れていない。
- `t-verify.mjs` は監査所見(RD-1 / RD-2 / C-1 / L-01 / C-3 / B-01 / B-02 / B-03 / V-02 …)の再現スクリプト。修正後は FAIL → PASS に変わることを確認する回帰テストとして使う。

## 他のブラウザで回す(2026-10-28 追加)

`SSG_AUDIT_BROWSER` でブラウザを切り替える。既定は `chromium`(従来どおり)。

| 値 | 中身 | 前提 |
| --- | --- | --- |
| `chromium` | Playwright の Chromium | 従来どおり |
| `firefox` / `webkit` | Playwright の Firefox / WebKit(2026-10-28 時点では配布元へ届かず**未検証**) | `npx playwright install firefox webkit` 済み(Mac など、Playwright の配布元へ届く環境) |
| `firefox-bidi` | 普通の Firefox を WebDriver BiDi で(Playwright の実験的な機能。2026-10 時点ではダブルクリックが届かず多くの確認が落ちるので `geckodriver` を勧める) | `SSG_AUDIT_FIREFOX` に Firefox の実行ファイル |
| `webkitgtk` | Linux の WebKitGTK(Safari と同じ WebKit の Linux 版)を W3C WebDriver で(`wd.mjs`) | `apt install webkit2gtk-driver xvfb`。X が要るので `xvfb-run -a` で包む |
| `geckodriver` | Firefox + geckodriver を W3C WebDriver で(`wd.mjs`) | PATH に `geckodriver`、`SSG_AUDIT_FIREFOX` に Firefox。Linux では conda-forge の `firefox` / `geckodriver` パッケージ(`.conda` を展開するだけ。X は要らない)で入る |

```bash
# 例: Linux(クラウド環境を含む)で WebKitGTK に対して 1 本(xvfb-run の既定の画面 1280×1024 では 1400px 幅の確認が入らないので広げる)
xvfb-run -a -s "-screen 0 1920x1080x24" env SSG_AUDIT_BROWSER=webkitgtk node audit/harness/t-basic.mjs
# 例: Firefox(geckodriver)に対して 1 本
SSG_AUDIT_BROWSER=geckodriver SSG_AUDIT_FIREFOX=/path/to/firefox node audit/harness/t-basic.mjs
# 例: Mac で Playwright の WebKit に対して全部
SSG_AUDIT_BROWSER=webkit pnpm run audit:test
```

- 最初の行に `BROWSER <名前> <版>` を出す。
- ブラウザによって使えない機能(CDP の変換の模擬 / `page.route` / `page.clock` / `emulateMedia`)を使う確認は `pw.mjs` の `SUPPORTS` を見て飛ばし、`SKIP` と出す(FAIL には数えない)。WebDriver(`webkitgtk` / `geckodriver`)では `t-lazy` 全体と `t-leftovers` の L-15、`t-features` の IME の変換(入力受けへのフォーカスや変換を使わないキー操作は回す)、`t-lifecycle` の `theme="auto"` の追従、`t-verify` の RD-2 の実際の Ctrl+V(代わりにエディタへ paste イベントを送ってグリッドが横取りしないことを見る)が SKIP になる。
- `wd.mjs` は Playwright の Page / Locator / Mouse / Keyboard のうちハーネスが使う分だけを WebDriver で実装したもの。Playwright との違い:
  - ページのスクリプトより先には差し込めない(`addInitScript` とエラーの記録は `goto` の後から。それより前、最初の描画中のエラーは `goto` の直後にページの `window.__errors` から `pageErrors` へ写す)。ページのエラーと console は次にページを呼んだとき(操作 / `evaluate` / `close`)にまとめて回収する。
  - 操作の前に「要素がある・見える・動きが止まった」を待ち、その点で上に別の要素があればスクロールし直す。それでも隠れていれば `WARN(wd)` を出してそのまま押す(Playwright は押せるまで待ち、最後は timeout で落ちる。`WARN(wd)` の後の FAIL はまずこれを疑う)。複数の要素に当たったときは例外にせず先頭を使って `WARN(wd)` を出す。
  - `page.evaluate` の前に 1 フレーム待つ(WebKit では WebDriver のスクリプトが React の予約した再描画より先に走り、直前の `__setProps` が反映されていない状態を読むことがあるため)。キー / ポインタの操作の後も 1 フレーム待つ。そのため一瞬だけ出る状態を「出ないこと」で見る確認は Playwright より甘くなる。
  - 窓の中の大きさ(`innerWidth` / `innerHeight`)を頼んだ値にできなければ例外にする(別の幅のまま回さない)。
  - ドライバは自分のプロセスグループで起動し、終了時(Ctrl+C を含む)にドライバが起動したブラウザごと止める。
  - クリップボードの読み取りはテストからは許可できない(WebKit は拒み、Firefox は「貼り付け」の確認を出して待ち続ける)ので、グリッドが `writeText` / `execCommand('copy')` で**書けたときだけ**その文字列を覚えておき、`readText` はそれを返す(書く側の経路はそのまま動き、失敗はそのまま失敗になる)。Playwright の Firefox / WebKit / `firefox-bidi` にも同じ代役を `addInitScript` で入れる。
- Playwright は window の error のうち例外でないもの(`ResizeObserver loop completed with undelivered notifications` など)を `pageerror` にも console にも出さないので、`pw.mjs` が `addInitScript` で `console.error('[window.error] …')` へ流す(WebDriver と同じ範囲を `pageErrors` で拾うため。2026-10-28 追加)。
  - `webkitgtk` の右クリックはポインタだけ実際に動かし、`pointerdown` / `mousedown` / `contextmenu` / `pointerup` / `mouseup` をページ内で合成する。WebKitGTK 2.52 の WebDriver で右ボタンを押して離すと離したことが伝わらず(`mouseup` の `button` が 0 になり `buttons` に右ボタンが残る)、以降の左クリックが `pointerdown` にならない(素のページでも起きる自動操作側の不具合)。
  - 要素だけのスクリーンショット(`locator.screenshot`)と `clip` は画面全体の保存になる(記録用で判定には使っていない)。

## Solid 版で回す(2026-11-20 追加)

Solid 版(`packages/solid`)にも同じテストを回す。Solid 版のハーネスのページは `solid/`(`solid/main.tsx`。port 5179)で、React 版の
`main.tsx` と同じシナリオ・同じ `window.__*` を Solid 版のグリッドで公開する。計測・データ・列・SSRM のモックは `shared.ts` を共有
する(フレームワークの部品 = custom エディタの中身と展開行の中身だけをそれぞれのページで書く)。

```bash
pnpm run audit:dev:solid                       # Solid 版のハーネスの dev サーバー(port 5179)
SSG_AUDIT_FRAMEWORK=solid pnpm run audit:test  # 全部(ブラウザの切り替え SSG_AUDIT_BROWSER はそのまま使える)
SSG_AUDIT_FRAMEWORK=solid node audit/harness/t-basic.mjs
```

- 最初の行は `BROWSER <名前> <版> / FRAMEWORK solid`。
- React 版との違い: `&strict=1`(StrictMode)は普通に描くだけ、`__activity(false)`(`<Activity>` で隠す)は `display: none` で
  隠すだけ、`__renderCount` は部品の関数が動いた回数(Solid は最初の 1 回)。`t-lazy` も同じく回す(段階 3-3 から Solid 版も列フィルターの
  ポップオーバーとツールパネルの部品を後から読む。dev では `view/ColumnFilterPopover.tsx` / `view/toolPanelViews.ts` の別のモジュール)。
- Solid 版の dev サーバーは依存の事前バンドルを `node_modules/.vite-audit-harness-solid` に置く(React 版と同じ `node_modules/.vite` を
  使うと、片方が作り直したときにもう片方が `504 Outdated Optimize Dep` で開けなくなる)。
- Solid の Vite プラグインは `vite dev` で既定で Performance パネルのトラックを入れ、その計測(`solid-js/attribution`)で描き直しが
  重くなり(100 万行で遠くへスクロールした次のフレームまで約 0.5 秒。切ると React 版と同じ約 0.1 秒)、console に Solid の知らせ
  (`[EFFECT_RELAY_TEAR]` など)が出る。React 版と同じ条件で比べるため、ハーネスの既定では切る(`solid/vite.config.ts`)。
  プラグインの既定どおり入れるとき(利用者の開発時と同じ)は `SSG_AUDIT_SOLID_TRACKS=1 pnpm run audit:dev:solid`(port 5180。
  別の cacheDir なので既定のサーバーと並べて動かせる)で、そこで出る知らせが既知のもの(`docs/solid/README.md`「開発ビルドで Solid が
  出す知らせ」)だけかを `SSG_AUDIT_FRAMEWORK=solid SSG_AUDIT_SOLID_TRACKS=1 node audit/harness/t-solid-diagnostics.mjs` で見る
  (ふつうの `audit:test` には入れていない。トラックなしでは SKIP)。
- 本番のビルドと同じ JSX の変換(<Show> を三項演算へ置き換える lowerShow ほか)と Solid の本番版で回すときは
  `SSG_AUDIT_SOLID_PROD=1 pnpm run audit:dev:solid`(port 5181。別の cacheDir)と
  `SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5181/ pnpm run audit:test`(2026-12-15 追加)。npm の dist と同じ形で、
  開発時の形では出ない不具合(固定行を外すと表が止まった。1.21.0 まで)を見る。開発時だけの警告を見る項目は通るだけになる。
- dev サーバーを動かしたまま `git stash` / `git checkout` でソースを入れ替えると、古いモジュールを配り続けることがある(React 版の
  ハーネスでも同じ。2026-11-20 に Solid 版で 1 回分の確認がこれで無駄になった)。入れ替えたらサーバーを立て直し、`curl -s http://127.0.0.1:5179/@fs/<絶対パス> | grep <新しいコード>` で確かめる。

### `/lazy` で回す(2026-12-17 追加)

入口 `/lazy`(props が使う機能だけを後から読む `SpreadsheetGrid`)で同じテストを回すときは、本体の入口を `/lazy` に替えたサーバーを
立て、テストにも `SSG_AUDIT_LAZY=1` を付けます(先読みはしない = 利用者が `preloadGridFeatures()` を呼ばない形)。

```bash
SSG_AUDIT_LAZY=1 pnpm run audit:dev                                      # React 版(port 5183。別の cacheDir)
SSG_AUDIT_LAZY=1 pnpm run audit:dev:solid                                # Solid 版(port 5184。本番の変換と一緒なら 5186)
SSG_AUDIT_LAZY=1 pnpm run audit:test
SSG_AUDIT_LAZY=1 SSG_AUDIT_FRAMEWORK=solid pnpm run audit:test
# 全部入りと比べる(左 = 全部入り、右 = /lazy)
SSG_DIFF_HTML=1 SSG_DIFF_LABELS=full,lazy SSG_DIFF_SOLID=http://127.0.0.1:5183/ node audit/harness/t-diff.mjs
```

- 既定のサーバー(5177 / 5179)と並べて動かせる。`t-diff.mjs` の左右は名前だけの違いで、どちらも同じハーネスのページを開く。

### React 版と Solid 版へ同じでたらめな操作を流して比べる(2026-11-22 追加)

`t-diff.mjs`(Solid 版の測り直し 段階 4 の 1-2。`docs/audits/2026-11-22-solid-quality/`)。React 版(5177)と Solid 版(5179)の
dev サーバーを両方立てておく。種ごとに同じ操作の列(セルの押下 / Shift・Ctrl 付きの押下 / ダブルクリック / キー 28 種 /
打ち込みと確定 / 貼り付け / 見出しの押下 / スクロール / 行のチェック / グループと展開行の開閉 / blur / `Shift+F10`)を作り、
1 手ごとに両方の描いたセル(番地・文字・`aria-selected`・クラス)・エディタ・ポップアップ・バーの文字・フォーカス・
ハンドルの状態(`getState` / `getActiveCell` / `getSelection` / `getRowSelection` / `canUndo` / `canRedo`)・行のデータ・
通知・console のエラーと警告を比べる。食い違ったら、その種の操作の列と差を `.out/t-diff.json` に書いて次の種へ進む。

```bash
pnpm run audit:dev & pnpm run audit:dev:solid &
node audit/harness/t-diff.mjs                    # 既定: basic / grouping / label / detail / rowdrag × 種 8 個 × 120 手
SSG_DIFF_SCENARIOS=basic SSG_DIFF_SEEDS=20 SSG_DIFF_STEPS=300 node audit/harness/t-diff.mjs
SSG_DIFF_SCENARIOS=grouping SSG_DIFF_SEED=7 SSG_DIFF_SEEDS=1 SSG_DIFF_VERBOSE=1 node audit/harness/t-diff.mjs  # 1 つの種を 1 手ずつ
SSG_DIFF_OMIT=popups SSG_DIFF_SOLID=http://127.0.0.1:5197/ node audit/harness/t-diff.mjs  # 前の版と比べるとき、中身を変えた所だけ比べない
```

- 比べないもの: 時刻、`onScroll` / `onHoveredRowChange` の通知(フレームの区切りで回数が変わる)と行 / 列のホバーの印の
  クラス(動かないポインタの下で表がスクロールすると、React 版は印が前の行に残る = 記録の R5-2。`SSG_DIFF_KEEP_HOVER=1` で
  どちらも比べる)、動きのクラス(`motion="off"` で始める)、1 回の操作で別々の通知が呼ばれるときの通知の間の順番
  (`docs/solid/README.md`「残した違い(通知の順番)」。名前ごとの順番・中身・回数は比べる)。
- ハーネスのデータの違いを消すため、始める前に id の列を編集できなくし(行のキーを書き換えると React が同じキーの子の警告を
  出す)、貼り付けで足す行のキーを決まった値にする(ハーネスの `createRow` は時刻と乱数でキーを作る)。ラベル行のシナリオでは
  10 行ごとにラベル行を混ぜる。
- 1 手の後は、スクロールの位置が 3 フレーム続けて変わらなくなり、スクロールの印(`ssg-scroll-container--scrolling`)が外れるまで
  待ってから比べる(なめらかなスクロールの途中で比べると、ポインタの下の行が違って見える。Solid 版はスクロールの間は行の要素を
  DOM の中で動かさず、印が外れたときに行の順へ並べ直す。2026-12-17)。`SSG_DIFF_HTML=1` の作った行とセルの数は、同じ通知の中で
  外して入れ直した要素(動かしただけ)を数えない。
- 前の版と比べるとき、部品の作りを変えて属性の並びだけが変わった所(見た目・読み上げ・セレクタには効かない)で止まるときは
  `SSG_DIFF_SORT_ATTRS=1` を足す(DOM を比べる前に要素ごとに属性を名前の順へ並べ替える。写しの上で並べ替えるのでページは触らない。
  2026-12-22、2.3.0 の前の 2.2.0 との比べで追加)。

## `style.base.css` で回す(2026-12-21 追加)

表の面の見た目を外した `style.base.css`(2.3.0。React 版の `dist/style.base.css`)で同じテストを回すときは、CSS を替えたサーバーを
立て、テストにも `SSG_AUDIT_BASE_CSS=1` を付けます。外すのは罫線・文字の太さ・外枠などの見た目だけなので、動き(選択・編集・
スクロール・ポップアップ・位置の計算)は既定の CSS と同じに通るはずです。先に `vp run build:lib` で dist を作ります(src の
`styles.css` を直したら作り直す)。

```bash
pnpm exec vp run build:lib
SSG_AUDIT_BASE_CSS=1 pnpm run audit:dev                                  # React 版(port 5187。別の cacheDir)
SSG_AUDIT_BASE_CSS=1 pnpm run audit:dev:solid                            # Solid 版(port 5188)
SSG_AUDIT_BASE_CSS=1 pnpm run audit:test
SSG_AUDIT_BASE_CSS=1 SSG_AUDIT_FRAMEWORK=solid pnpm run audit:test
```

- 既定のサーバー(5177 / 5179)と並べて動かせる。他のブラウザ(`SSG_AUDIT_BASE_CSS=1 SSG_AUDIT_BROWSER=webkitgtk …`)とも一緒に使える。
- 罫線の 1px が無くなるので、見出しや行の位置を px で決め打ちで比べる項目があれば落ちうる(落ちたら、外した見た目のせいか不具合かを
  見分けて記録する)。

## 速さを比べる(React 版と Solid 版。2026-11-23 追加)

`perf-compare.mjs`(段 3-4。`docs/audits/2026-11-22-solid-quality/` の S5-22 / S12-03 / S12-04)は、2 つのハーネスの本番ビルドで
100 万行の `Ctrl+End` / `Ctrl+Home`、列の多い表(`?wide=190` = 約 200 列 × 2 万行。`shared.ts` の `withWideColumns`)で縦に
3000px ずつ 120 回飛ぶときの JS の時間(CDP の ScriptDuration)、同じ表のヒープと DOM のノードを、交互に測ります。

```bash
vp build --config audit/harness/vite.config.ts audit/harness --outDir /tmp/h-react --emptyOutDir
vp build --config audit/harness/solid/vite.config.ts audit/harness/solid --outDir /tmp/h-solid --emptyOutDir
# それぞれのフォルダを静的に配る(例: vp preview --config <同じ設定> --outDir <フォルダ> --port 5181 / 5182)
REACT_BASE=http://127.0.0.1:5181/ SOLID_BASE=http://127.0.0.1:5182/ node audit/harness/perf-compare.mjs 2
```

- マシンの混み具合で 1 割ほどぶれるので、比として見る。2026-11-23(段 3-4 の後)の値は Solid 版の CHANGELOG の 1.4.0 の「修正」。
- どこに時間がかかっているかは `--minify false` でビルドし、CDP の Profiler で関数ごとの時間を見る(Solid 版は solid-js の実行時、
  React 版は react-dom が別の名前で出る)。

## 公開前に速さを比べる(2027-01-01 追加)

版を上げる前に `pnpm run speed:check` を動かします(約 3 分。リポジトリ直下。ほかの重い処理を止めてから)。npm の公開済みの今の版と、
今のソースを、約 200 列の表で比べます(React 版と Solid 版 × 6 つの場面)。遅くなっていれば落ち、通れば `scripts/speed-check.json` に
記録を書きます。この記録が今のソースのものでなければ `bump-version.mjs` が版上げを止めます。

- 見るのは時間の比と、DOM の書き換えの数の比(どちらも 1.25 倍まで)です。書き換えの数は混み具合でほとんど変わりません。
- `--base=2.11.0` で離れた版とも比べられます(少しずつ遅くなっていないか。この形では記録を書きません)。`--base=2.11.0 --new=2.12.0` は
  npm の版どうしで、2.12.0 の遅れを見つけられることの確かめに使えます。
- 正しい変更で書き換えが増えたときは、`--accept="理由"` で理由を残して通します。
- 下の `perf-versions.mjs` は、100 万行・編集・メモリも見る詳しい計測です(遅れの原因を調べるとき)。

## 版どうしで速さを比べる(2.0.0 の段 6。2026-12-15 追加)

`perf-versions.mjs` は同じフレームワークの 2 つの版(前の版のタグと今の作業ツリー)を、本番ビルドで交互に比べます。100 万行の
`Ctrl+End` / `Ctrl+Home`、100 万行でセルを書いて確定する・元に戻す(描くまでの時間と 10 回の JS の時間)、列の多い表で縦・横に
飛ぶときと少しずつ動かすときの JS・スタイルの計算・レイアウトの時間、ヒープと DOM のノード(開いた直後・スクロールした後・
行き来してもう一度スクロールした後。後の 2 つの差が大きければスクロールのたびにたまっている)。`PERF_ONLY=edits,scrolls` のように
測るものを選べます。

```bash
git worktree add /tmp/wt-old v1.21.1 && (cd /tmp/wt-old && pnpm install --offline && pnpm run build:lib)
# 前の版と今の版で、同じハーネス(React 版なら audit/harness、Solid 版なら audit/harness/solid)を本番でビルドする
(cd /tmp/wt-old && vp build --config audit/harness/vite.config.ts audit/harness --outDir /tmp/h-old --emptyOutDir)
vp build --config audit/harness/vite.config.ts audit/harness --outDir /tmp/h-new --emptyOutDir
# それぞれを静的に配る(例: python3 -m http.server 5191 --bind 127.0.0.1 --directory /tmp/h-old と 5192 で /tmp/h-new)
OLD_BASE=http://127.0.0.1:5191/ NEW_BASE=http://127.0.0.1:5192/ node audit/harness/perf-versions.mjs 2
```

- 2.0.0 と 1.21.1 の値は `docs/audits/2026-12-15-solid-idioms/README.md` の「速さと大きさ」。
- 前の版の作業ツリーは比べ終えたら `git worktree remove` で消す。

## 出力の読み方

- `PASS` / `FAIL`: 期待どおり / 不具合または回帰。`FAIL` が 0 件であることが基準。
- `PENDING(判断待ち・未解消 / 解消済み)`: 監査所見のうち**挙動変更を伴うため未修正**のもの(`docs/audits/2026-10-04/README.md` §9)の追試。FAIL には数えない。修正したら「解消済み」に変わるので、そのとき `check` に格上げする。

## 注意

- テストは `waitIdle` の固定待ち時間を含むため、極端に遅いマシンではタイミング起因の FAIL が出ることがある(再実行で安定するものは所見ではない)。
- 列フィルター / グローバルフィルターの評価は低優先度の遅延レンダー(`useDeferredValue`)で反映されるため、`applyState` 等でフィルターを変えた直後は「ソートは新しく、フィルターは古い」表示が本番ビルドで約 0.1 秒、dev ビルドで 0.1〜0.3 秒続く(CPU が混んでいるとさらに長い)。その直後に行 index でセルを触る / 書き出す確認では、`waitIdle` ではなく `waitForViewRows(page, n)`(表示行数が n になるまで待つ)を使う(2026-10-24、t-basic のエクスポート 2 件 / t-total の「編集で再計算」が負荷の高いときだけ FAIL していた原因)。
- 1M 行シナリオの dev ビルド計測は React の開発ビルド固有の遅さを含む(所見 M-04 の props 差分は 2026-10-12 に解消したが、開発ビルドは本番より遅い)。性能判断は本番ビルド(`HARNESS_BASE` で preview を指す)で行うこと。