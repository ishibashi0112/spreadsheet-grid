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
| 7 | 全ゲート・別視点の見直し・ハーネス(3 つのブラウザ)・実アプリ 3 本・2.3.0 との `t-diff.mjs` | 見直しと直しは済み(下の「別視点の見直し」)。ゲートは大きさの上限のほか通過(下の「大きさ」)。ハーネス・実アプリ・`t-diff.mjs` はこれから |
| 8 | PR | |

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
| PR-R6 | 低 | 背の高い描いたメニューに縦のスクロールバーが出ると、中身の幅の枠で横にもはみ出すかもしれない | ハーネスで確かめる |
| PR-S5 | 低 | Solid 版で `onClick={ctx.save}` のように関数をそのまま渡すと、開発時の `STRICT_READ_UNTRACKED` が出る | ドキュメントの例を `() => ctx.save()` に |

見直しの直しの後にゲートで見つけたもの: Solid 版の検索バーの入力欄を 1 つの要素にして使い回していたため、口を書かない表でも `readOnly` に切り替えて置換の段が消えると、動かした入力欄にフォーカスの印が残って 2.3.0・React 版と DOM が違った(比較テスト `findReplace.parity.test.tsx`)。使い回すのは描く口があるときだけにした。

## 大きさ

2.3.0 の上限を 6 つの構成で超える(実測 / 上限、KB): full 301.47 / 299.6、standard 164.87 / 164.2、lazy 191.05 / 190.1、solid-full 327.97 / 325.2、solid-standard 181.96 / 181.4、solid-lazy 208.71 / 208.0。lite 134.14・solid-lite 145.40・`/ai` の 3 つは上限の中。増えた分のおもな中身は、列メニューの項目を core へ移した `logic/columnMenuItems`(前は後から読む画面の中にあった)と、右クリックのメニューの項目を口の形にする `logic/contextMenuSlot`。上限を上げるかは PR でユーザーに聞く。