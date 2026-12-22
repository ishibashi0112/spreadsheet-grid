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
| 7 | 全ゲート・別視点の見直し・ハーネス(3 つのブラウザ)・実アプリ 3 本・2.3.0 との `t-diff.mjs` | |
| 8 | PR | |