# ポップアップの差し替え口(2 回目): 右クリックのメニュー・列メニュー・メモの画面・検索バー

2026-12-22 開始。Headless 版の検討(Claude Doc「ポップアップの差し替え口」https://claude.ai/artifact/G9Ekojcrw7srqFfVDULkfE の形 A = 中身を描く口、8 か所を 3 回に分ける)の 2 回目。1 回目(カレンダー・候補の行・時刻の一覧)は 2.3.0 で公開(`docs/audits/2026-12-21-popup-slots-1/`)。見本「ポップアップの差し替え口(2 回目)の見本」https://claude.ai/artifact/RQpYeaJogSEhN2SMZZ1AuW の 3 つの選択は、ユーザーの答えが「すべておすすめ(A)で作る」(2026-12-22 のカード)。3 回目(列の自前のフィルター画面)はユーザーが言ったら作る。

## 決めたこと

| 場面 | 決まり |
| --- | --- |
| 口 | 表の props `renderMenu(ctx)`(右クリックのメニューと列メニューの中身まるごと。`ctx.menu` が `'cell'` / `'column'`。`undefined` を返すと今の中身)・`renderMenuItem(item, { menu, columnKey })`(押せる項目の中身だけ。ボタン・`role`・`aria-*`・押したときの動きはグリッド)・`renderNoteEditor(ctx)`(メモの画面の中身)・`renderFindBar(ctx)`(検索バーの中身。置換の段は `ctx.replace`) |
| Q1(メニューの口の形) | A: 2 つのメニューで 1 つの `renderMenu` + 項目の中身の `renderMenuItem` |
| Q2(列の固定の小メニュー) | A: データ(`kind: 'submenu'` の項目の `items`)で渡し、描く側がその場で描く。開閉の小メニューの枠はグリッドに持たせない |
| Q3(入力欄) | A: メモと検索バーの入力欄はグリッドのもの(`ctx.input`)を中身のどこかに 1 回置く(IME・キー・保存の規則はグリッドのまま) |
| 項目の形 | `kind` が `'action'`(`id` / `name?` / `label` / `icon?` / `shortcut?` / `disabled` / `danger` / `checked?` / `hint?` / `select()`)・`'submenu'`(`name: 'pin'`、中に `pinNone` / `pinLeft` / `pinRight`)・`'separator'`・`'label'`・`'custom'`(`getContextMenuItems` の `render` の中身)。組み込みの項目の名前は型 `GridMenuItemName` |
| グリッドが持つもの | 枠(`role="menu"` / `"dialog"`)・出す場所と位置・開け閉め・`Esc`・外を押したとき・フォーカスを戻す先・メニューの ↑ ↓ / `Home` / `End`(`role` が `menuitem` / `menuitemradio` の要素を探す)・項目の動きと押せるかの判断・メモの `Ctrl+Enter` / 外を押したときの保存 / Tab の閉じ込め・検索の数え方と置換の規則と読み上げ |
| 描く側の決まり | 押せる項目は `<button role="menuitem">`(選ぶ項目は `menuitemradio` + `aria-checked`)で、押したら `item.select()`。入力欄 `ctx.input` は 1 回だけ置く。読み上げの名前は ctx の `title` / `texts` / `label`。描いた中身にグリッドの見た目のクラスは付かない |
| 枠の幅 | 描いた中身の枠は中身の幅に合わせる(`.ssg-menu-panel--custom` ほか。画面の幅 - 16px まで) |
| 列メニューの項目 | 出す項目・並び・区切り・押せるか・選ばれているかを画面の中から core `logic/columnMenuItems` の `buildColumnMenuItems` へ移す(React 版と Solid 版の内製の列メニューもこの項目から描く。DOM は前と同じ) |
| 右クリックのメニューの項目 | core `logic/contextMenuSlot` の `toContextMenuSlotItems`(`getContextMenuItems` の項目 → 口の項目。標準の項目の `id` から `name`) |

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | 型・この記録・メニューのキー操作を `role` で探す形に(core `controllers/popoverSupport` の `findMenuItems`) | 済み |
| 2 | 右クリックのメニュー(`renderMenu` / `renderMenuItem`。React 版と Solid 版) | 済み(core のテスト `contextMenuSlot.test.ts`・React の結合テスト `SpreadsheetGrid.popupSlots2.integration.test.tsx`・Solid 版の比較テスト `parity/popupSlots2.parity.test.tsx`) |
| 3 | 列メニュー(項目を core `logic/columnMenuItems` へ移し、React 版と Solid 版の内製の列メニューを項目から描く形に・`renderMenu` / `renderMenuItem`) | 済み(core のテスト `columnMenuItems.test.ts`・同じ結合テストと比較テスト。前からのテストは React 版 159 ファイル 1,722・Solid 版 70 ファイル 629 がそのまま通る) |
| 4 | メモの画面(`renderNoteEditor`) | 済み(開け閉め・`Ctrl+Enter`・外を押したときの保存・`Tab` の行き来・控えたキーは core `controllers/noteEditorController` のまま。描いた中身の枠は `.ssg-note-editor--custom` で中身の幅、案内の文は見えない文で残して `aria-describedby`。React の結合テスト `SpreadsheetGrid.popupSlots2NoteFind.integration.test.tsx`・Solid 版の比較テスト) |
| 5 | 検索バー(`renderFindBar`。置換の段は `ctx.replace`) | 済み(枠 `role="search"`・位置・枠の `Esc` / `Ctrl+H` と入力欄 2 つはグリッドのまま。描いた中身の枠は `.ssg-find-bar--custom`、件数と置換の知らせの読み上げは見えない文で残す。置換の段の入力欄は今の段と同じ部品(React 版 `GridFindReplaceInput`・Solid 版も同じ名前)、ctx は `findReplaceFeature` の `buildFindReplaceSlot`(React 版)/ `createFindReplaceSlot`(Solid 版)が作るので置換の機能が無い `/lite` には入らない。「選んだ範囲だけ」を範囲なしで入れると知らせ(今のチェックボックスと同じ)。同じ 2 つのテスト) |
| 6 | テスト・型のテスト・API リファレンス(日本語・英語)・ガイドとデモ・CHANGELOG・Skill | 済み(型のテスト `type-tests/src/popupSlots2.tsx`・`type-tests/solid/src/popupSlots2.tsx`。API リファレンスに props の 4 行と節「メニュー・メモ・検索バーの中身を描く」(英語は「Rendering the contents of menus, notes and the find bar」)を足して `docs:api` / `docs:jsdoc`。Skill の表(React 版・Solid 版)に 1 行。ガイド `guides/popup-slots` に節「メニュー・メモ・検索バー(2.4.0 から)」とデモ `PopupSlotsMenusDemo`(既定 / 項目の中身 = `renderMenuItem` のアイコンとキー / まるごと = `renderMenu` + `renderNoteEditor` + `renderFindBar`。色はグリッドのトークン)、プレイグラウンドのスイッチ「ポップアップの中身を描く」に `renderMenuItem` を足した。サイトのビルドを通し、デモを Chromium のライトとダークで開いて右クリックのメニュー・列メニュー・`Shift+F2`・`Ctrl+H` を確かめた) |
| 7 | 全ゲート・別視点の見直し・ハーネス(3 つのブラウザ)・実アプリ 3 本・2.3.0 との比較 | 済み(下の「別視点の見直し」「ハーネス」「実アプリでの点検」「2.3.0 との回帰比較」「大きさ」)。ゲートは大きさの上限のほか通過 |
| 8 | PR | 済み。PR #130(2026-12-22 に main へ。2.4.0 で公開)。大きさの上限は 2026-12-22 のカードでユーザーの OK を得て、超えた 6 つを実測 + 0.5KB(切り上げ)にした(下の「大きさ」)。ドキュメントの大きさの数字も新しい値へ(React 版 約 301KB・Solid 版 約 328KB ほか) |

## 別視点の見直し

2 系統(core と React 版 / Solid 版)。口を書かない表の DOM が 2.3.0 と同じことは両方が読んで確かめた。

| ID | 重さ | 所見 | 対応 |
| --- | --- | --- | --- |
| PR-S1 | 高 | Solid 版の検索バー: 描く関数の本体で `const { next } = ctx` や `ctx.texts` を読むと、1 文字打つたびに関数と文言が作り直されて中身ごと描き直し、入力欄のフォーカスが外れる | 直した(関数は 1 回だけ作り、文言は中身が同じなら前のもの。テスト `popupSlotsBehavior.test.tsx`) |
| PR-S2 | 高 | Solid 版の検索バーの置換の段: `ctx.replace.scope` / `texts` も同じ | 直した(同じテスト) |
| PR-S3 | 中 | Solid 版のメモの画面とメニュー: 関数と文言が同じ理由で作り直される | 直した(同じテスト) |
| PR-S4 | 中 | `getContextMenuItems` の `render` が、`renderMenu` が `undefined` を返す表で 2 回呼ばれる(Solid 版では使わない中身が残る) | 直した(core `logic/contextMenuSlot` の `content` は読んだときに `render` を呼ぶ) |
| PR-R1 | 中 | 描いた中身の大きさが開いた後に変わる(画像の読み込み・開閉)と、枠が画面の外へはみ出したまま | 直した(core `controllers/popoverSupport` の `createPanelResizeWatch`。描いた中身の枠だけ ResizeObserver で見て、次のフレームで置き直す) |
| PR-R2 | 低 | 描いた列メニューは最初の 1 フレームだけ既定の幅 220px で位置を決める | 記録だけ(大きさを測った後に置き直す。見えるずれは 1 フレーム) |
| PR-R3 | 低 | 開いている間に「描く」と `undefined` を切り替えると入力欄が作り直され、打ちかけとフォーカスが外れる | ドキュメントに書いた(API リファレンスとガイド) |
| PR-R4 | 低 | メモの画面の `Tab` の閉じ込めが `select` / リンク / `summary` を数えない | 直した |
| PR-R5 | 低 | 既定の右クリックのメニューでも ↑ ↓ が `menuitemradio` を拾うようになり、利用側の `render` の中身で動きが変わりうる | 直した(描いた中身の枠だけ広げ、既定は 2.3.0 と同じ `menuitem` だけ) |
| PR-R6 | 低 | 背の高い描いたメニューに縦のスクロールバーが出ると、中身の幅の枠で横にもはみ出すかもしれない | 起きない(ハーネスの低い画面の項目。3 つのブラウザ) |
| PR-S5 | 低 | Solid 版で `onClick={ctx.save}` のように関数をそのまま渡すと、開発時の `STRICT_READ_UNTRACKED` が出る | ドキュメントの例を `() => ctx.save()` に |

見直しの直しの後にゲートで見つけたもの: Solid 版の検索バーの入力欄を 1 つの要素にして使い回していたため、口を書かない表でも `readOnly` に切り替えて置換の段が消えると、動かした入力欄にフォーカスの印が残って 2.3.0・React 版と DOM が違った(比較テスト `findReplace.parity.test.tsx`)。使い回すのは描く口があるときだけにした。

## ハーネス

新しい `audit/harness/t-popup-slots-2.mjs`(`?ps2=1`。59 項目): 描いたメニュー 2 つ(出る場所・↑ ↓ / `Home` / `End` / `Enter` / `Esc`・押せない項目・列の固定の項目・グループの開閉・`undefined` のときの既定の中身)、`renderMenuItem`、描いたメモの画面(`Shift+F2` の直後に打った文字・`Ctrl+Enter`・外を押したとき・`Tab` の行き来・見るだけ)、描いた検索バー(件数・前 / 次・置換の段・「選んだ範囲だけ」・`Esc`)、低い画面・右端でのはみ出し、中身の大きさが後から変わったときの置き直し。

| 対象 | React 版 | Solid 版 |
| --- | --- | --- |
| `t-popup-slots-2.mjs` Chromium | 59 / 59 | 59 / 59 |
| 同 Firefox 162 | 59 / 59 | 59 / 59 |
| 同 WebKitGTK | 58 / 58(`Shift+Tab` の 1 項目は SKIP) | 58 / 58(同じ) |
| `t-menu-notes.mjs`(PR-H2 の 5 項目を足した) | Chromium 78 / 78・Firefox 76 / 76・WebKitGTK 76 / 76 | 同じ |
| `audit:test` の全体(Chromium) | 2,217 / 2,217 | 2,218 / 2,218 |

`audit:test` の全体は、React 版は PR-H2 を直す前のコードで回し、直した後は右クリックに関わる 4 本(`t-menu-notes` / `t-popup-slots-2` / `t-basic` / `t-popups`)を両版で回し直した。Solid 版の全体は直した後のコード。

ハーネスで見つけたもの:

| ID | 所見 | 対応 |
| --- | --- | --- |
| PR-H1 | 描いた「選んだ範囲だけ」のチェックボックスは、Solid 版では範囲を選ばずに入れると `scope.enabled` が `false` のまま変わらないので、ブラウザが付けた印が残る(Solid は値が変わらないと書き直さない。React は書き直す) | ドキュメントに書いた(API リファレンスとガイド。押した後のチェックを先に戻してから `scope.set` を呼ぶ) |
| PR-H2 | **2.0.0 からの不具合**(口とは関係ない。npm の 2.3.0 の React 版・Solid 版で確認): 表の端で切れた行や列のセルを右クリックすると、メニューが出てすぐに閉じる。範囲の外の右クリックは選択を移してから開く(2.0.0)ので、移したセルを見せるスクロールが「スクロールで閉じる」に当たっていた | 直した(core `controllers/contextMenuController` の `selectionMoved`。選択を移して開いた直後の 2 フレームのスクロールでは閉じない。その後のスクロールは前と同じく閉じる。CHANGELOG の「修正」) |

## 実アプリでの点検

pack した版(PR-H2 を直した後)で 3 本を作り、ライトとダークで回した。ソースと点検のスクリプトは `audit/dogfood/2026-12-22-popup-slots-2/`。**169 / 169**、コンソールのエラーは無し。

| アプリ | 中身 |
| --- | --- |
| S1 | React 19.3 + Tailwind v4 + `style.base.layer.css`。受注の表。2 つのメニューを 1 つの `renderMenu` でまるごと・メモの画面・検索バー(置換の段つき) |
| S2 | Solid 2.0 + `style.css` + ふつうの CSS。設備の点検の表。列メニューは `renderMenu`、右クリックのメニューは `renderMenuItem` で項目の中身だけ・メモの画面・検索バー(置換の段つき) |
| S3 | React の `/lazy` + 英語 + 列のグループ。問い合わせの表。2 つのメニュー(グループ化とグループの開閉の項目も)・メモの画面(`?review=1` は見るだけ)・検索バー(置換なし) |

直したものは無い(アプリの側の書き間違いだけ)。気づき: 右クリックの `ctx.params` に `row` は無く `ctx.params.target.row`(2.0 からの形。型エラーで分かる)。

## 2.3.0 との回帰比較

- 口を書かない表のポップアップ: 右クリックのメニュー(マウス・キー・行番号)・列メニューと列の固定の小メニュー・メモ(新しい / 前からある / 打った後 / `Tab` / 見るだけ)・検索・置換を開き、DOM(属性は名前順)・位置と大きさ・色を 2.3.0 と比べた。React 版・Solid 版 × 日本語・英語 × ライト・ダークの 144 か所で差なし。
- でたらめな操作の列(`t-diff.mjs`、`SSG_DIFF_HTML=1`・`SSG_DIFF_SORT_ATTRS=1`): 5 シナリオ(basic / grouping / label / detail / rowdrag)× 種 8 個 × 120 手 = 4,800 手ずつ。React 版は 40 / 40 で差なし。Solid 版も DOM・通知・状態に差なし。Solid 版の 5 つの列は、キーでの長いなめらかなスクロールの 1 手で「途中で作った行の数」(57 と 60 など)だけが違って止まったが、2.3.0 どうしを比べても同じ所で同じように揺れる(フレームの区切りの数。ほかの重い処理と同時に回していた)。回し直すと 5 つとも最後まで差なし(basic の種 7 だけは数回に 1 回同じ所で止まる)。

## 大きさ

2.3.0 の上限を 6 つの構成で超える(実測 / 上限、KB): full 301.43 / 299.6、standard 164.89 / 164.2、lazy 191.08 / 190.1、solid-full 328.05 / 325.2、solid-standard 181.98 / 181.4、solid-lazy 208.74 / 208.0。lite 134.13・solid-lite 145.43・`/ai` の 3 つは上限の中。増えた分のおもな中身は、列メニューの項目を core へ移した `logic/columnMenuItems`(前は後から読む画面の中にあった)と、右クリックのメニューの項目を口の形にする `logic/contextMenuSlot`。2026-12-22 のカードでユーザーが上限を上げることを選び、実測 + 0.5KB(切り上げ)にした: full 302.0 / standard 165.4 / lazy 191.6 / solid-full 328.6 / solid-standard 182.5 / solid-lazy 209.3KB。