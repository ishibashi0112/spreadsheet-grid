# 見た目なしの CSS(Headless の案 1 = `style.base.css`)

2026-12-21。Headless 版の検討(Claude Doc「Headless 版を作るかの検討」https://claude.ai/artifact/RjeWRtCk5o4yAf21zJmb1P)で、ユーザーが「案 1 から始める」を選んだ(カードの答え、2026-12-21)。線引きは見本「見た目なしの表の見本」https://claude.ai/artifact/GwLd8wz5KwEKoWLdCQ38ij の 3 つの選択のおすすめ(操作の印は残す / ポップアップは今の見た目 / 公開のクラスを足し、ファイルは `style.base.css` と `style.base.layer.css`)。次の段はポップアップの中身を描く口(Claude Doc「ポップアップの差し替え口」https://claude.ai/artifact/G9Ekojcrw7srqFfVDULkfE の形 A を 8 か所。カードの答え「A 8 か所に足す」)で、その 1 回目と一緒に 2.3.0 で出す。

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | 外す宣言の線引きと `scripts/style-base.mjs`(`buildBaseCss`)・React 版 `emit-layer-css.mjs` / Solid 版 `emit-css.mjs`・exports・スナップショットのテスト | 済み |
| 2 | 公開のクラス 11 行(API リファレンス 日本語・英語)・ガイド `guides/unstyled`(日本語・英語)とデモ `/ds-frame/unstyled`・css / versioning / Solid のインストールのページ・README 3 つ・Skill 2 つ・CHANGELOG | 済み |
| 3 | ゲート(1 回目) | 済み(下の「確かめ」) |
| 4 | 別視点の見直し | 済み(指摘はすべて直した。下の「見直し」) |
| 5 | ハーネス(見た目なしの CSS で回すモード `SSG_AUDIT_BASE_CSS=1`)・実アプリ 3 本 | 済み(下の「確かめ」。ハーネスで見つけた 2 つは直した) |
| 6 | ゲート(2 回目)・PR | 済み(ゲートはすべて通過。PR はこの記録と一緒に) |

## 決めたこと

| 場面 | 決まり |
| --- | --- |
| 作り方 | `dist/style.css` から宣言を外すだけ(並べ替えない = 残る宣言どうしの勝ち負けは `style.css` と同じ)。1 つの規則に種類の違うセレクタが並ぶときは、同じ場所で種類ごとの規則に分けてから外す。React 版はビルドの最後に `emit-layer-css.mjs` が作り、Solid 版は `emit-css.mjs` が React 版の dist から写す(`scripts/style-base.mjs` が React 版の CSS より新しいと止まる) |
| 残すもの | トークンと骨組み(位置・大きさ・並び・はみ出し・重なり・操作)のすべて、ポップアップ・操作の印(選択・アクティブセル・エディタ・エラー・フィルハンドル・ドラッグの線・条件付き書式ほか)・面の中の公開しない細部の見た目、面の土台(見出し・行番号・合計行・固定行などの不透明な背景・文字色・左右の余白。値はトークン)、打ち消しの値(`none` / `0` / 透明)、トークンだけで決まる余白(バーの余白)とトークンだけで決まる文字色、ハイコントラスト・タッチ・動きを減らす設定の `@media` の中のすべて |
| 外すもの | 表の面の見た目: 罫線・見出しと合計行の文字の大きさと太さ・外枠と角丸と影・見出しのホバーの色・バーとページ送りの線と背景・入力欄とボタンの枠など(一覧はスナップショット `packages/react/src/__snapshots__/styleBase.removed.txt`。69 の宣言) |
| 数字の幅と欄の文字の大きさ | `font-variant-numeric`(数字の等幅)は骨組みとして残す(ページ送りの幅をページの番号で変えない = 1.15.0 の決まり。合計行の桁も)。見出しのフィルター欄の 3 つの部品の文字の大きさ(12px)も残す(欄の段の高さと狭い列の条件のボタンはこの大きさで収まるように作ってある)。どちらもハーネスで見つけた(下の「ハーネスで見つけて直したこと」) |
| 入力欄と select | 枠と背景を外すとブラウザの既定の枠と白い背景に戻るので、透明の 1px の線と透明の背景に置き換える(`REWRITES`)。線が残るので、フォーカス・条件が掛かっている欄・読めない式の印(枠の色)はそのまま見える |
| 罫線 | 外す(太さも残さない)。透明の線で残す形も試した(下の「試して戻したこと」) |
| 公開のクラス | 見た目を書いてよいのは API リファレンスの公開契約の表のクラスだけ。前の版から付いていた 11 行を足した(名前と付き方は変えない) |

## 試して戻したこと

- 罫線を太さだけ残す(`border*` をすべて `Npx solid transparent` にする): 列のグループの幅の把手が隠れる件(下の「見つけた不具合」)を見た目なしの CSS の側で避けられるが、実アプリ D2(Tailwind。`classNames.bodyCell: 'border-b border-slate-100'`)でセルの右に色の付いた縦の線が出た。Tailwind の `border-{色}` は 4 辺の色を決めるので、残した透明の右の線まで塗る。利用側の書き方で線が増えるのは見た目なしの約束に反するので戻し、把手はライブラリの CSS で直した。

## 見つけた不具合

- 列のグループの見出しの右端の幅を変える把手(`.ssg-col-group-cell > .ssg-header-resize`。右へ 3px はみ出す 6px の把手)が、隣の列がグループに入らない列(上の段まで伸びる列見出し)のとき、半分がその列見出しの下に隠れていた(把手はグループの段の器の重なりの中にあり、後に描かれる見出しの行が上に来る)。既定の CSS でも 3px しか押せず、見た目なしの CSS では外枠の 1px が無くなる分だけ押せる所がさらに狭くなり、ハーネス `t-header-groups` の「グループの右端を引くと中の列の幅を比のまま変える」が真ん中を押して隣の列見出しに当たった(1.6.0 から)。把手を右端の内側に寄せた(`right: -1px`。`style.css` の修正なので既定の CSS でも直る。CHANGELOG の「修正」)。押せる所は既定の CSS で 5px、見た目なしの CSS で 4px(Chromium の `elementFromPoint` で 1px ごとに確かめた)。

## ハーネスで見つけて直したこと

見た目なしの CSS で `audit:test` を回して、次の 2 つが落ちた(既定の CSS では通る)。どちらも見た目なしの CSS の線引きを直した。

- `t-pagination`「ページを替えてもページ送りの幅は同じ」: 数字の等幅(`font-variant-numeric: tabular-nums`)を外していたので、ページの番号で幅が 0.3px ほど変わった(押している「次へ」のボタンが動く)。`font-variant-numeric` を骨組みのプロパティにした。
- `t-header-filter`「英語: 160px の列の文字の条件のボタンは切れずに読める」: 欄の文字の大きさ(12px)を外していたので、ページの文字の大きさ(16px)を継いで「Contains」が切れた。見出しのフィルター欄の 3 つの部品の `font-size` を `REWRITES` で残した。

もう 1 つの落ち(`t-advanced-filter-print` の途中の止まり)は、回している途中に `style.base.css` を作り直して Vite がページを読み直したため(回し直して 68 / 68)。

## 見直し

別視点の見直し 1 系統(線引きの仕組み・ドキュメント・デモ)。指摘はすべて直した。

- フォーカスの印: 見出しのフィルター欄の `:focus` の印(内側の影)を印として残す(`MARK_SELECTOR` が `:focus` を含む)。
- 入力欄と select がブラウザの既定の枠に戻る: 透明の線と背景に置き換える(上の「入力欄と select」)。
- ハイコントラストの注意: 罫線を外したままだとハイコントラスト(`forced-colors`)でセルの区切りが見えなくなるので、自分の CSS か `@media (forced-colors: active)` の中で線を書くようガイドに書いた(入力欄と select の透明の線はシステムの色の線になる。Chromium の `forcedColors: 'active'` で確かめた)。
- 見出しの文字の大きさと太さが外れることをガイドの「外れる」に書いた。
- `.ssg-header-cell` は角・行番号・列のグループ・見出しのフィルター欄のセルにも付くので、ガイドとデモの例は `.ssg-header-row > .ssg-header-cell`(角を外すなら `:not(.ssg-corner-cell)`)か `classNames.headerCell` で書く。
- 条件が掛かっている欄の印(`data-ssg-filter-active` の枠)を印として残す。
- ガイドの「外れる / 残る」の一覧を実際の線引きに合わせた。
- ページ送りのボタンのホバーの色は表の面として外す(`FACE_SELECTORS`)。
- Solid 版の `emit-css.mjs` は `scripts/style-base.mjs` が React 版の CSS より新しいとき止める(古い CSS を写さない)。
- 記録だけ: `styleBase.test.ts` は src の `styles.css` で同じ関数を確かめる(dist の `style.base.css` は `emit-layer-css.mjs` が同じ関数で作る)。

実アプリの点検で見つけて直したもの: Tailwind のダークで入力欄の打った文字が背景に溶けた(入力欄と select はブラウザの既定では親の色を継がない。トークンだけで決まる文字色を残す)、`REWRITES` のキーがセレクタの並びと合わず効いていなかった(キーをセレクタを `, ` でつないだものに)、見出しのフィルター欄の余白を固定の値に書き換えるとコンテナクエリの狭い列の余白を上書きした(`padding: true` = 元の値のまま残す)。

## 確かめ

- ゲート(2 回目): tsc(build / test)0・eslint 0・`vp test` 399 ファイル / 4,880 件・`size:check` 上限の中(JS は変えていないので 2.2.0 と同じ。CSS は大きさの検査の外)・`examples:check` 4 ok・`types:check` 21 ok・Solid 版の typecheck 0 / test 615 / test:ssr 15 / test:prod 615・サイトの `next build` 0。
- ハーネス: `SSG_AUDIT_BASE_CSS=1`(React 版は port 5187、Solid 版は 5188。グリッドの CSS を `dist/style.base.css` に替える。先に `vp run build:lib`)で `audit:test` の全体。結果は下の表。
- 実アプリ 3 本(`audit/dogfood/2026-12-21-style-base/`。pack した tarball を `../../packs/` に置いて `npm install` → `npm run build` → `vite preview`): D1 = React + 自分のテーマ(帳簿の見た目。色はトークン、線と文字と角はクラス)、D2 = React + Tailwind v4(`classNames` にユーティリティ)、D3 = Solid + 自分のテーマ。`tools/check.cjs` でライト・ダークの 6 通り × 13 項目(重なる所が不透明・縦の線が無い・横のスクロールの後に見出しと本体の列がそろう・固定列・`Ctrl+End`・編集・エラーの印・範囲の塗りと集計・列メニュー・右クリック・選択のエディタ・検索バー・console のエラーなし)、`tools/check-controls.cjs` で D1 の `?controls=1`(見出しのフィルター欄と条件のボタン・ページ送り)のライト・ダーク × 9 項目(透明の線と背景・文字のコントラスト 4.5 以上・フォーカスの印・条件が掛かっている欄の枠・ページ送りの select のキーボードのフォーカス・上のバーの検索欄・`.ssg-header-row > .ssg-header-cell` の線が角と列の見出しだけ)。すべて通った。D1 のテーマのダークで検索欄の `:focus-within` の枠が出なかったのは自分のテーマの書き方(同じ詳細度のダークの枠の色が後ろにあった)で、ライブラリの側ではない(テーマを直した)。

| ハーネス | React 版 | Solid 版 |
| --- | --- | --- |
| Chromium(`audit:test` の全体 42 本) | 2,116 / 2,116 | 2,116 / 2,116 |
| Firefox 162(見た目に関わる 12 本) | 659 / 662 | 659 / 662 |
| WebKitGTK(見た目に関わる 12 本) | 662 / 662 | 662 / 662 |

見た目に関わる 12 本は `t-basic` / `t-features` / `t-popups` / `t-pinned` / `t-header-groups` / `t-total` / `t-big` / `t-hide-reshow` / `t-header-filter` / `t-pagination` / `t-cell-span` / `t-row-height-edit`。Firefox の 3 つの落ちは `t-total` の 100 万行の「最終行が合計行のすぐ上」の 3 項目で、既定の CSS でも同じに落ちる(Firefox の縮めて写す上限 8M px で末尾が 2px ほど重なる。1.5.1 の記録 `docs/audits/2026-11-23-solid-speed/README.md` の「記録だけ」)。React 版の Chromium の 3 本(`t-pagination` / `t-header-filter` / `t-advanced-filter-print`)は上の直しの後に回し直した数。