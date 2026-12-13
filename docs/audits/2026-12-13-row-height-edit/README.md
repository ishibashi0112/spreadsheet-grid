# 行ごとの高さと行単位の編集(1.20.0)

計画は「足りない 12 の機能の計画と方針」https://claude.ai/artifact/BDbEThVXGRoUxnDWaJK5VF の 1.20.0。作る前の見本 https://claude.ai/artifact/HKiY3Acwre7KuJDtUKKt8N (プロジェクトのフォルダの `row-height-edit-1.20.0/preview.html`)の 8 つの選択に、2026-12-13 01:24Z(10:24 JST)にユーザーが「全ておすすめでお願いします」と答えた。あわせて「行ごとの高さを効かせる(上限を設けない)は、ブラウザの高さの上限に引っかかって以前に断念した気がする。どう解決するかは後で聞く。慎重に実装し、入念に検証する」。

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 0 | 以前に断念した経緯の確認・作り方・ベースライン | 済み(下の「高さの上限」と「ベースライン」) |
| 1a | core: 高さの累積和を縮めて写す(`computeAutoHeightVerticalGeometry` の scaling)・`getRowHeight` の高さの表・ラベル行と展開行の上限を外す・見ている行を保つ(上の行の高さの変化)・auto-height の測り直しの縮めた表への対応 | 済み(下の「段 1a の確かめ」) |
| 1b | core: 行単位の編集の状態とコマンド(`editMode: 'row'`・`validateRow`・保存 / 取消・まとめて書く操作の行の検査) | 済み(下の「段 1b の作り」「段 1b の確かめ」) |
| 2 | React 版 | 済み(下の「段 2 の作り」「段 2 の確かめ」) |
| 3 | Solid 版 | 済み(下の「段 3 の作り」「段 3 の確かめ」) |
| 4 | ドキュメント(日英)・CHANGELOG・Skill・ガイドとデモ・プレイグラウンド・型のテスト | 済み(下の「段 4 のドキュメント」) |
| 5 | 別視点の見直しの修正 | 済み(下の「別視点の見直し(段 5)」) |
| 6 | ハーネス・3 ブラウザ・実アプリ 6 本の点検と修正 | 済み(下の「実ブラウザの確かめ(段 6)」「実アプリでの点検(段 6b)と修正(段 6c)」) |
| 7 | `audit:test` 全体・1.19.0 との回帰比較・全ゲート・大きさ・PR | 済み(`audit:test` 両版 1,967 / 1,967、新しい props を書かない表は 1.19.0 と差なし、ゲートは `size:check` の上限の判断を待つほか全部通る、ドキュメントの大きさの数字を今の dist の実測へ。下の「段 7 の確かめ」) |
| 8 | 大きさの上限・CLAUDE.md の記録 | 済み(2026-12-13 カードでユーザーの OK: 上限は実測 + 0.5KB、1.21.0 までの全部入りの目安は 290KB から 300KB へ。依存の更新の PR #110 が先にマージされたので main を取り込み、取り込んだ後の実測で決め直した = full 290.0 / lite 135.0 / standard 164.2 / solid-full 313.1 / solid-lite 144.1 / solid-standard 177.2KB。下の「段 8」)。PR #111 のマージの OK 待ち |

## 決めたこと(見本の 8 つの選択。すべておすすめ)

| 番号 | 場面 | 決まり |
| --- | --- | --- |
| 1 | 行の数の上限 | 上限を設けない。論理の全高が物理の上限(`MAX_BODY_PX` 15M px、Firefox は 8M px)を超える表は、一様な高さの 100 万行と同じ「縮めて写す」で写す。ラベル行の高さの上書き・展開行の上限も外す(使えないと分かったら B = 全高の上限に戻すことをユーザーに聞く) |
| 2 | 固定行 | `getRowHeight` を固定行にも使う(`ctx.pinned` が `'top'` / `'bottom'`) |
| 3 | 高い行の折り返し | 列の新しい項目 `wrapText: true`(その列だけ折り返す。測らない。入りきらない最後の行は「…」) |
| 4 | 行の編集の帯 | 行の下に浮かぶ「保存」「取消」の帯(右寄せ。表の下の方では行の上) |
| 5 | 検査のエラー | 帯にメッセージ(押すとその欄へ)+ 欄の赤い枠。行の全体のエラー(文字を返したとき)も帯に |
| 6 | Tab | 最後の欄の Tab → 保存 → 取消 → 最初の欄(Shift+Tab は逆) |
| 7 | 編集中の行の外 | ほかの行・表の外を押したら保存。通らなければ行に留まる(表の外を押したときも編集のまま) |
| 8 | まとめて書く操作 | 行の編集の外の貼り付け・`Delete`・フィルハンドル・置換・`setCellValues` も `validateRow` を通す。通らない行は書かず、案内を出す |

見本の「決まっていること」の表(12/6 の計画 + 案)もそのまま採る: `getRowHeight={(row, ctx) => number | undefined}`(`undefined` は `rowHeight`、`ctx` は `rowIndex` / `rowKey`)/ autoHeight の列と一緒なら関数の値を下限に伸びる / グループ行・ラベル行・合計行・入力行は今の高さ / 高い行の縦の揃えは今の `verticalAlign`(書かなければ折り返す列は上・ほかは真ん中)/ 画面より上の行の高さが変わっても見ている行は動かさない / 高さは rows か関数が変わったとき引き直す(変わった行だけ呼び直す)/ `editMode="row"`・`validateRow(row)` が「列のキー → 文」か文字を返すと保存しない・`onRowEditStart` / `onRowEditStop` / 始め方はセル単位と同じ・編集できない列は入力欄を出さず Tab で飛ばす / 保存は Enter か「保存」で `onRowsChange` 1 回・元に戻す 1 回・serverSide は `updateRows` 1 回・値が変わっていなければ書かない・保存の後の移り先は `editorEnterMove` / 取消は Esc か「取消」/ 検査は保存しようとしたときに `validateRow` と列の `validate`('reject' の列)、通らなかった後は打つたびに見直す / Excel の 1 行を貼ると右の欄へ分けて入れる(まだ保存しない。候補に無い選択の値は入れない)/ 複数行の文字の列は列の `enterKey` のまま / 欄の中の Ctrl+Z は打った文字、保存した後の Ctrl+Z は行ごと / 入力行・変更の追跡は今のまま / ハンドルの `startEditing()` は行の編集を始め、新しい `stopRowEdit({ cancel })`。

## 高さの上限(以前に断念した経緯と作り方)

ブラウザには要素の高さの上限(Chrome 約 3,355 万 px・Firefox 約 1,790 万 px)があり、Firefox はさらに約 895 万 px より先で `position: sticky` を追わない(1.5.1 の FF-1)。transform と配置は float32 の正確な整数の範囲(2^24 = 約 1,678 万 px)を超えると崩れる。一様な高さの表は 0.3x の scroll-space 仮想化で、物理の高さを上限の中へ縮めて写し(`scaleFactor`)、描く窓の基準を 2^20 px ごとにずらして(`windowBaseOffsetPx`)解決済み(100 万行で動く)。

行ごとに高さが違う経路(auto-height・ラベル行の高さの上書き・展開行)は、累積和の窓出し `computeAutoHeightVerticalGeometry` が縮めない(`scaleFactor` = 1 固定)作りで、その代わりに上限を決めていた: auto-height は 5 万行まで(1 行の最大を約 280px と見て 15M px に収まる行数)、ラベル行の高さと展開行は論理の全高が上限以内のときだけ(超えると上書きを諦める・展開行を描かない = AP-26 で ▸ も出さない)。12/6 の計画でも `getRowHeight` は「まず 5 万行の上限つきで出し、縮める仕組みが使えるか試す」としていた。以前の断念はこの「累積和の経路では縮めない」ことにあたる(リポジトリの履歴は浅く、それ以上の記録は無い)。

1.20.0 の作り: 累積和の窓出しにも一様な経路と同じ縮め方を入れる(物理の全高 = min(論理, 上限)・率 = 論理の可動域 / 物理の可動域・窓は論理の位置で `rowAtContentY`・基準は窓の先頭の行の論理の top を 2^20 px に切り下げ)。率と基準を使う側(重ねの枠・当たり判定・行のドラッグ・スクロールの合わせ・ハンドル)は、もともと一様な経路のために `RowMetrics` と率で書かれているので、そのまま縮めた累積和でも動く。縮めない表(論理の全高が上限以内)は今と数値が同じ。

1.20.0 の作り(続き): `getRowHeight` の高さは行のオブジェクトごとに控え(前と同じ位置に同じ行なら前の高さ、位置が変わった行は WeakMap)、書き込み 1 つの後の作り直しは 100 万行で約 15〜20ms(関数を呼ぶのは変わった行だけ)。画面より上の行の高さが変わったときは、見ている行(窓の上端の行のキー)の論理の位置へ物理の位置を合わせ直す(`createScrollScaleAnchor` の `rows`。同じ番号に同じキーの行があるときだけ = 並べ替え・絞り込みでは論理の位置のまま)。auto-height の測り直しも縮めた表では今の率で論理へ直して捕捉し、新しい全高の率で物理へ戻す。auto-height の 5 万行の上限は測る手間のために残す(超えた表は `getRowHeight` の高さのまま測らない)。

## ベースライン(2026-12-13 01:27Z、main 4c45bfe = 1.19.0)

| ゲート | 結果 |
| --- | --- |
| `vp exec tsc -b` / `tsc -p tsconfig.vitest.json` | 0 / 0 |
| `vp exec eslint .` | 0 problems |
| `vp test` | 365 files / 4,216 tests すべて通過 |
| Solid 版 typecheck / test / test:ssr | 0 / 535 / 13 すべて通過 |

## 段 1a の確かめ(core)

- 縮めた累積和: maxBodyPx が無い・論理全高が上限以内なら 1.19.0 と同じ(率 1・translateY 0・基準 0)。一様な高さの累積和を 100 万行で縮めると、一様な経路(`computeVerticalGeometry`)と率・物理の全高・translateY・基準・行の start が同じ(8 か所のスクロールの位置)。行ごとに 20〜600px の 100 万行(論理 約 1.2 億 px)を上限 15M / 8M px で、49 か所のスクロールの位置で「画面の位置 = 見出し + rowTop − 論理の位置」・可視域を窓が覆う・transform と行の start が 2^24 未満・行が隙間なく続く・末尾で最後の行の下端が可視域の下端にそろう(`logic/verticalGeometry.scaledMetrics.test.ts`)。
- 高さの表: undefined と使えない値は `rowHeight`・データの行でない行は呼ばない・削除の行は baseline の行・ページ送りの通し番号・変わった行だけ呼び直す・関数か `rowHeight` が変われば全部(`logic/rowHeights.test.ts`)。
- 縦のレイアウト: 関数の表で metrics 経路・機能が無ければ効かない・関数を外すと戻る・auto-height の下限・ラベル行は labelRow.height・論理 2,340 万 px の 60 万行が縮めて末尾まで届く(`engine/verticalLayout.test.ts`)。
- 見ている行を保つ: 上の行が高くなれば物理を足す・下の行と見ている行そのものでは動かない・並べ替えでは直さない・auto-height の測り直しの描画では何もしない・率の変化と高さの変化を一緒に(`controllers/viewportSyncController.test.ts`)。auto-height の測り直しの縮めた表のアンカーと行ごとの下限(`controllers/autoHeightMeasurer.test.ts`)。
- 展開行の上限(1.0.1 の AP-26)を外した: React 版・Solid 版とも、論理の全高が上限を超える表でも ▸ を出して開き、開発時の警告(`detailMaxBody`)も出さない(`SpreadsheetGrid.detail.integration.test.tsx` の 6,000,000px × 3 行・`SpreadsheetGrid.devWarnings.integration.test.tsx`)。`/lite` の部品 `rowHeightsFeature`(React 版・Solid 版。`standardFeatures` には入れない)。機能が無いときの警告の表は段 2 / 3 で `getRowHeight` を足す(今は空)。
- ゲート(段 1a の後): tsc 0 / 0・eslint 0・`vp test` 367 files / 4,256 tests・Solid 版 typecheck 0 / test 535 / test:ssr 13。

## 段 1b の作り(core。シェルへの配線は段 2 / 3)

- 部品は `engine/rowEditController`(機能 `rowEdit`。`GridCoreFeatures.rowEdit`・`fullCoreFeatures`・`/lite` の `rowEditFeature`(React 版・Solid 版。`standardFeatures` には入れない)。無い構成は代役 = セル単位のまま・検査しない)と `logic/rowEdit`(validateRow の読み方・書いて新しく出たエラーだけ拒む決まり)。
- 編集中の行は「元の行 + 直した欄」(ops)。rows は保存するまで変えず、`wrapRowModel` が編集中の行の `getRow` に直した欄を重ねた行(下書き)を返す(セルの文字・エディタの初めの値・編集できるか・コピーはどれも下書きを読む)。直した欄だけを重ねるので、編集の間に外から行が変わっても直していない欄は外の値を見せ、保存でも残す。元の値へ打ち直した欄は直しを消す(変わっていなければ書かない)。
- エディタは 1 つ(`uiState.editingCell`)。`editController` は行の編集の行の確定を口(`EditRowEditPort`: `owns` / `commitField` / `cancelField` / `focusStrip` / `openField` / `commitKeyed`)へ回し、答えで後処理を変える: rejected = 開いたまま / stay = 留まる / field = 次のフレームにその欄を開く(`scheduleAfterEdit` の `then`)/ strip = 帯のボタンへ(移せたらセルへ戻さない。`shouldRestoreFocusAfterEdit` は帯を除く)/ saved = セル単位と同じ移動。Enter と Tab はエディタの確定の向きでは分けられない(どちらも editorEnterMove / 右へ)ので、document の capture で受けたキーがまだ配られている途中か(`eventPhase !== 0`)で決める。Escape の取消は行の編集の取消、キーの無い取消(select の blur など)はその欄だけ。
- 閉じた後の custom エディタの `ctx.commit` と表から外れた行の打ちかけ(`commitByKey`)も口の `commitKeyed` で下書きへ。`flushDraft()`(エディタの打ちかけを今すぐ確定)を足した(ほかの行・表の外を押したときに blur を待たずに下書きへ書いてから保存する)。
- 保存: 列の 'reject' の検査(直した列)と validateRow が通るまで保存しない(エラーは帯のメッセージと欄の印。保存できなかった後は打つたびに見直す = input の capture)。clientSide は `commitRows` 1 回(履歴 1 回)、serverSide は書き戻し 1 回(直した欄と fillRow の項目)。受け付けなかったら編集のまま。
- キーとポインタ(document の capture): 帯の Tab = 保存 → 取消 → 最初の欄(Shift+Tab は逆)・Esc = 取消。エディタの閉じた欄(チェックボックス)のルートのキー: Esc = 取消 / Tab = 次の欄か帯 / Enter = 保存して editorEnterMove の向きへ / ↑↓ PageUp PageDown Ctrl+Home End で行を出るときに保存できなければ止めてエラーの欄へ。表の外を押したら保存(通らなければ編集のまま、外の操作は止めない)、ほかの行を押して保存できなければ押した操作(pointerdown と続く mousedown)を止めてエラーの欄へ、編集中の行の欄を押したらその欄を開く(範囲の選択は始めない)。グリッドのポップアップ(選択の一覧・カレンダー・メニュー)は表の一部。エディタの中の Excel の 1 行(タブ区切り)の貼り付けは右の欄へ分けて下書きへ(貼り付けと同じ規則。保存しない)。
- 描いた後(`update`): 並びが変わったら行のキーで付いていく(その描画ではエディタの位置はまだ前の並びなので「ほかの行の編集」と見ない)、表から外れた行は通れば保存・通らなければ取消(serverSide は取消)、ほかの行の編集が始まったら保存してから始める(保存できなければその編集をやめてエラーの欄へ)、エディタが閉じている間にアクティブセルが行の外へ移ったら保存、`editMode` を外したら保存(通らなければ取消)。
- まとめて書く操作の包み: `wrapRows`(編集中の行を下書きにした rows = 操作が読む行)/ `wrapRowsChange`(編集中の行への書き込みは下書きへ回して rows は元の行のまま、ほかの行は `filterRowWritesByValidation` で新しくエラーの出る行を書かない + 案内 `rowValidationSkipped`。中身が変わらなければ呼ばない)/ `wrapServerSideEdits`(編集中の行の変更は下書きへ、決着を待つ呼び出しには済んだと知らせる)。セル単位の表(`editMode` が cell)でも validateRow があればほかの行の検査は効く。セル単位の確定は `EditControllerArgs.checkRowWrite`(新しくエラーが出るならエディタを開いたまま)、`setCellValues` は `GridApiArgs.checkRowWrite`(その行のセルは `invalid`、`dryRun` も同じ)。
- 元に戻す / やり直す: `beforeRestore` が false を返したら動かさない(`historyController`)。行の編集中は行の編集を取り消すだけ。入力行の `commitDraft` の戻り値で止まらないよう、シェルは結果を捨てて渡す(React 版・Solid 版)。
- シェルでの順番の注意(段 2 / 3): 行の編集のコントローラの `update` は `editController` の後(エディタの付け替え・表から外れた行の打ちかけの確定が先に済む)。保存の口(`commitRows` / serverSide)は検査で絞らない口。
- 知られた残り(段 5 で見直す): 縦の結合(`spanRows`)の付け替えで写るほかの行は行の検査を通さない(シェルの onRowsChange の中の付け替えのため)。閉じた後に非同期で届く custom エディタの確定が保存の後なら、ふつうのセルの書き込みになる。

## 段 1b の確かめ(core)

- `engine/rowEditController.test.ts` 47 件: 始まりと onRowEditStart(通しの番号)・下書きを重ねた行モデル(同じ元なら同じオブジェクト)・元の値へ戻すと直しが消える・外の変更を見せて保存でも残す・Enter = 保存(1 回・その行だけ)・変わらなければ書かない・Tab / Shift+Tab / 最後と最初の欄の帯・canEditCell の欄を飛ばす・blur は留まる・↓ は保存・列の reject・エラーがこの欄 / ほかの欄・見直し・行の全体のエラー・stopRowEdit・取消(Esc / blur / `{ cancel }` / 帯)・元に戻すの前・serverSide の保存と受け付けない場合・行のキーの確定・包み 3 つ(セル単位の検査も)・並び・ほかの行の編集・アクティブセルが外へ・表から外れた・editMode を外す・表の外 / ほかの行 / 同じ行の欄を押す・ルートの Tab / Enter / Esc / ↓・帯の Tab・Excel の 1 行の貼り付け・代役。
- `controllers/editController.rowEdit.test.ts` 11 件(口への振り分けと答えごとの後処理・取消・flushDraft・セル単位の checkRowWrite)、`logic/rowEdit.test.ts` 17 件、`engine/gridApi.test.ts` に setCellValues の行の検査 3 件、`controllers/historyController.test.ts` に beforeRestore の止め 1 件。
- ゲート(段 1b の後): tsc 0 / 0・eslint 0・`vp test` 370 files / 4,335 tests・Solid 版 typecheck 0 / test 535 / test:ssr 13。

## 段 2 の作り(React 版)

- 公開の型(core `gridTypes.core.ts`): props `editMode`(`'cell' | 'row'`)/ `validateRow` / `onRowEditStart` / `onRowEditStop` / `getRowHeight(row, ctx)`(`null` / `undefined` は `rowHeight`)、列の `wrapText`、ハンドルの `stopRowEdit({ cancel })`、型 `GridRowHeightContext` / `GridEditMode` / `GridRowValidationResult` / `GridRowEditParams` / `GridRowEditStopParams` / `GridStopRowEditOptions`(React 版の `common.ts`・Solid 版の index から公開)、文言 5 キー(`rowEditSave` / `rowEditCancel` / `rowEditLabel` / `rowEditHint` / `rowValidationSkipped`。英語も)。API リファレンスの表と JSDoc(`docs:jsdoc`)・サイトの API のページ(`docs:api`)は表の行だけ先に足した(ガイドは段 4)。
- 機能なしの警告: `editMode: 'row'` / `validateRow` / `onRowEditStart` / `onRowEditStop` は `rowEdit: rowEditFeature`、`getRowHeight` は `rowHeights: rowHeightsFeature`。
- シェル(`GridShell.tsx`): 行モデルは「元 → ページ → 入力行(entryRowModel)→ 行の編集の下書き(rowModel)」。描く・コピー・エディタはすべて下書きを読む。まとめて書く操作(クリップボード・フィル・置換・Excel のキー・セルのコマンド・`renderCell` の `setValue`)は下書きを重ねた rows(`editRows`)から次の rows を作り、`wrapRowsChange` / `wrapServerSideEdits` を通して書く(編集中の行への書き込みは下書きへ、ほかの行は行の検査)。`setCellValues` は関数の形の `wrapRowsUpdate`。検索は下書きを読む(`wrapSearchRowModel` = 元の行と同じオブジェクトのときだけ下書きに替える)。元に戻すの前は `beforeRestore` が false なら動かさない。行の編集のコントローラの `update` は `editController` の後(`useControllerLifecycle`)。
- 帯(`view/GridRowEditStrip`、機能の部品 `RowEditStrip`): シェルの直下に絶対位置で置き、描くたびにコントローラが `layoutStrip({ top: 見出しの高さ, bottom: 下の固定の高さ })` で行の要素を測って行の下(入らなければ上)・右寄せに置く。行が見えなくなったら `visibility: hidden`。スクロールはコントローラが capture で受けて置き直す。メッセージ(列の名前 + 文)を押すとその欄、行の全体のエラーは帯の先頭。
- 固定行の高さ: `resolvePinnedRowHeights`(`ctx.pinned`)で行ごとの高さを出し、`GridPinnedRows` が行ごとの高さと位置で描く(見出し・下の固定の高さもその合計)。
- 折り返し(`wrapText`): セルに `.ssg-body-cell--wrap`、行が `rowHeight` より高ければ上にそろえる。入る行数は `--ssg-wrap-lines`(行の高さ − 上下の余白)÷ 1 行の高さ。1 行の高さと余白は `utils/wrapText` の `createWrapTextMetricsStore` が表の中のセルを 1 つ測る(密度・テーマ・className・折り返しの列が変わったとき。`useSyncExternalStore`)。
- 知られた残り(段 5 で見直す): serverSide + ページ送りで、編集中の行への `setCellValues` は下書きへ回らない(ページ送りの serverSide の書き込みは通しの番号の別の口 `applyServerSideCellEditsAbsolute` で、包んでいない)。

## 段 2 の確かめ

- 結合のテスト `SpreadsheetGrid.rowEdit.integration.test.tsx` 12 件(帯と onRowEditStart・Tab で下書き + Enter で保存 = onRowsChange 1 回・元に戻す 1 回で行が戻る・Esc で取消・最後の欄の Tab で保存のボタン・validateRow のメッセージと赤い枠 → 直して保存・`stopRowEdit` / `{ cancel }`・編集中の行への `setCellValues` は下書き・編集中の行の `Delete` は下書き・セル単位の表の貼り付けで検査を通らない行を書かず案内・セル単位の確定の拒否・`/lite` の警告)、`SpreadsheetGrid.rowHeights.integration.test.tsx` 6 件(行ごとの高さ・ctx と null / undefined・正でない値の警告は 1 回・固定行の `ctx.pinned`・折り返しの印と上そろえ・`/lite` の警告)。
- 実ブラウザ(Chromium 158、ハーネスの basic を `__setProps` で。使い捨てのスクリプト): 帯は行のすぐ下・右寄せ、表の下の端の行では行の上、列の 'reject' はセルのエラーで止まり帯は残る、validateRow の文が帯に出て欄が赤い枠、スクロールで帯が行に付いていき、行が見えなくなると隠れる、Esc で取消。100 万行 × 行ごとの高さ(30 / 80px)で本体の高さは 15,000,040px(上限の中)、`Ctrl+End` で最後の行が下端にそろい列見出しも残る、真ん中へ飛んでも行は隙間なく並ぶ(transform は整数の px)。折り返しの列は 64px の行で 2 行で切れる。ページのエラーなし。
- ゲート(段 2 の後): tsc 0 / 0・eslint 0・`vp test` 372 files / 4,353 tests・Solid 版 typecheck 0 / test 535 / test:ssr 13。

## 段 3 の作り(Solid 版)

- シェル(`SpreadsheetGrid.tsx`)は React 版と同じ形: 行モデルは「元 → ページ → 入力行(`entryRowModel`)→ 行の編集の下書き(`rowModel`)」。Solid は参照で読み直すので、編集中は下書きが変わるたびに行モデルの浅い写し(`{ ...model }`)を返して描き直しを伝える(編集していない間は同じオブジェクト)。まとめて書く操作(クリップボード・フィル・置換・Excel のキー・セルのコマンド・`renderCell` の `setValue`・ハンドル)は `editRows` / `writeRowsChange` / `fillRowsChange` / `fillAmendRowsChange` / `writeServerSideEdits` を通す。検索と置換は `findSearchRowModel`(下書きを読む)。元に戻すの前は `beforeRestore`。行の編集のコントローラは `connectController(engine.rowEdit, …, 'render', 'rowEdit')`、ルートへの `attach` は effect、帯の置き直しは行の位置・見える範囲・帯の中身が変わったときの effect(`rowEditStripLayout`)。
- 帯は `view/GridRowEditStrip.tsx`(React 版と同じ DOM と class。機能の部品 `RowEditStrip`)。
- 本体のセル(`view/GridBodyLayer.tsx`): 行ごとの memo で編集中の行・検査を通らない欄の列のキー・背の高い行のときのグリッドの縦の揃え(`rowTallAlign`。セルごとにシェルの props を読ませない)・折り返しの行数(`rowWrapLines`)を持ち、文字だけのセル(`renderTextCell`)と一般のセルの両方で `.ssg-body-cell--wrap` / `.ssg-body-cell--row-edit-error` / `aria-invalid` / `--ssg-wrap-lines`、行に `.ssg-body-row--row-editing`。背の高い行の上そろえは auto-height に限らない(React 版と同じ)。
- 固定行(`view/GridPinnedRows.tsx`): 行ごとの高さと位置(`resolvePinnedRowHeights` の結果をシェルが渡す)、折り返すセル。
- 折り返しの寸法はシェルが `createWrapTextMetricsStore` を `createExternalStoreSignal` で読み、折り返す列があるときだけ本体と固定行へ渡す(`wrapTextShownMetrics`)。
- 機能なしの警告(`devWarnings.ts`)は React 版と同じ表。
- 決めたこと: `onRowEditStop` の `changed` は下書きに直しがあったか(開いていたエディタの確定前の文字は数えない。帯の「取消」・`stopRowEdit({ cancel: true })` の直前に打っただけの文字は `changed: false`)。React 版も同じ(段 4 で API リファレンスに書く)。

## 段 3 の確かめ

- React 版と同じ操作で DOM と通知を比べるテスト `parity/rowEdit.parity.test.tsx` 5 件(帯と行の印・Tab の下書き・Enter で 1 回の onRowsChange・元に戻す 1 回 / validateRow のエラーの帯と赤い欄・保存できない・エラーを押すとその欄・Esc で取消 / 帯の「保存」「取消」と `stopRowEdit` / `{ cancel }` / `Delete` は行の検査で書かない・編集中の行への `setCellValues` は下書き / 行ごとの高さ・固定行の高さ・折り返すセル・背の高い行の揃え・`getRowHeight` と `verticalAlign` の差し替え)と `parity/devWarnings.parity.test.tsx` に 1 件(機能が無いときの 4 つの prop と `getRowHeight`・正でない値の警告は 1 回)。すべて React 版と一致。
- 実ブラウザ(Chromium 158、Solid 版のハーネス = `audit:dev:solid` の basic、段 2 と同じ使い捨てのスクリプト)20 / 20: 帯の位置(下・右寄せ・下の端では上)・列の reject・帯の文と赤い枠・スクロールで付いていく・見えなくなったら隠す・取消、100 万行 × 行ごとの高さで本体 15,000,040px・`Ctrl+End`・列見出し・真ん中の並び、折り返しの 2 行。開発時の警告(`HUGE_FAN_OUT` ほか)を含めページのエラーなし。
- ゲート(段 3 の後): eslint 0・Solid 版 typecheck 0 / test 541(59 files)/ test:ssr 13。React 版と core は段 2 から変えていない。

## 段 4 のドキュメント

- API リファレンス(日英。行の数をそろえて 4,161 行):props の `getRowHeight` / `editMode` / `validateRow` / `onRowEditStart` / `onRowEditStop`、列の `wrapText`、ハンドルの `stopRowEdit`、節「行ごとの高さ」「行単位の編集」、キー操作・読み上げの表、auto-height の行数の決まり・展開行とラベル行の上限(上限は無くなった)、CSS の表(`.ssg-body-cell--wrap` / `.ssg-body-row--row-editing` / `.ssg-body-cell--row-edit-error` / `.ssg-row-edit-strip` / `data-ssg-row-edit-strip` / `data-ssg-row-edit-button`)、`/lite` の表(41 個)、文言、`onPasteSkipped` と `setCellValues` の `'invalid'` に `validateRow` を足した。`docs:jsdoc` と `docs:api` で生成。
- ガイド(日英)を 2 本足した: `guides/row-height`(デモ = 問い合わせの一覧・30 万行に切り替えると 15,000,000px を超える・`Ctrl+End`、節「行の数に上限が無いしくみ」はユーザーに上限の解き方を説明するときの元)と `guides/row-editing`(デモ = 作業の予定・キー操作・保存と取消・検査・まとめて書く操作・`Ctrl+S` の例・通知・見た目・文言・`/lite`)。`Ctrl+S` の例は、編集中かを `onRowEditStart` / `onRowEditStop` で持ち(`stopRowEdit()` は編集中の行が無いときも `false`)、`onRowsChange` に渡った行を控えて送る形(直後の state / signal はまだ前の値のことがある)。
- ほかのガイドの古い記述を直した: large-data(この範囲では展開行を描かない → 描く)・detail-row(上限 → 上限は無い)・pinned-rows(固定行の高さは `getRowHeight` も)、案内の 1 行: editing・validation・keyboard。
- README(英日)・Skill(React 版・Solid 版)・CHANGELOG の「## 未リリース」(Solid 版だけの変更は無い)。
- プレイグラウンドのスイッチ 2 つ: 「行ごとの高さ」(長い商品名の行を 60px・商品名の列を `wrapText`、縦の揃えも選べる)と「行単位の編集」(`editMode="row"` + 商品名は必須・出荷済の行は数量 1 以上)。コードの欄にも出る。
- 型のテスト `type-tests/src/rowHeightEdit.tsx` / `type-tests/solid/src/rowHeightEdit.tsx`。
- 確かめ: ドキュメントのテスト 7 本(API リファレンスの日英・サイトのページ・CSS の公開範囲・JSDoc・Skill・英語のページ・exactOptional)50 件と Solid 版の Skill 8 件、`types:check` 21 / 21、eslint 0、サイトの `next build`。本番の起動でガイド 2 本(日英)とプレイグラウンドを Chromium で開き、行の高さ(36 / 60 / 96px)・30 万行で 16,200,000px(英語は 21,000,000px)と `Ctrl+End` で最後の行・行の編集の帯と「件名: 件名は必須です」・`Esc` で元に戻る・`Enter` で 1 回の `onRowsChange`・プレイグラウンドの 60px の行とコードを確かめた(ページのエラーは無し。手元で出る `_vercel/insights` の 404 だけ)。デモの見本の日付に `2027-01-33` があったので日付で数えるように直した。
- 大きさ(build:lib の後、esbuild。段 7 で上限のカード): full 285.00KB(1.19.0 の 274.23KB から +10.8)・lite 132.30(+2.8)・standard 161.51・solid-full 308.00(+11.2)・solid-lite 141.34・solid-standard 174.44。`/lite` で足すと `rowHeightsFeature` +0.6KB(Solid 版 +0.5)・`rowEditFeature` +8.6KB(Solid 版 +8.3)。縮めて写す累積和と高さの表は本体(機能なしの lite が +2.8KB)。README とガイドの「約 274KB」などの数字は段 7 で測り直して書く。

## 別視点の見直し(段 5)

段 4 までの差分(4c45bfe..8a641df)を、作った文脈を渡さずに 2 系統で読んでもらった(QA = 行の編集の状態と書き込み、QB = 高さ・見た目・読み上げ・ドキュメント)。指摘はすべて直し、自分で気づいた穴(S5-*)もふさいだ。

| ID | 重さ | 内容 | 対応 |
| --- | --- | --- | --- |
| QA-1 | 高 | `rowKeyGetter` の無い表(行のキー = `rows` の番号)で、編集中の行より上に行を足す・消すと、同じ番号の別の行に下書きを重ねて保存していた | 行のオブジェクトで行を追う(無い表は利用者の `rowKeyGetter` のまま渡す = 行モデルの番号のキーを使わない)。消えたらほかの行へ書かずに取り消す |
| QA-2 / QB-2 | 中 | 表の中のほかの入力欄(検索バー・見出しのフィルター欄など)の `Enter` / `Esc` / `Tab` を行の編集が受けていた | ルートと入力受け(`imeDirectInput`)のキーだけ見る |
| QA-3 | 中 | 編集中の行を外から消すと `onRowEditStop` が呼ばれず、`stopRowEdit()` が `true` を返した | 最後に見た行と番号で `onRowEditStop`(`'cancel'`)、`stopRowEdit()` は保存したときだけ `true` |
| QA-4 | 中 | serverSide の取り直しの後、同じ番号に別の行が来ると別の行に下書きを重ねた | 番号に加えて行のキーも確かめ、違えば取り消して案内 |
| QA-5 | 中 | フィルハンドルの書き込みを行の検査がすべて止めたとき、選び直しのボタンを出し、押すと関係の無い前の履歴を書き換えた | 書き込みの包みが「書かなかった」を返し、フィルハンドルはボタンを出さない |
| QA-6 | 中 | 行ごとの高さの表で、画面より上の行の高さが変わると見ている行が動いた(auto-height の表だけ行のキーで保っていた) | `getRowHeight` の表も行のキーで見ている行を保つ(React 版・Solid 版) |
| QA-7 | 中 | 縮めた表(論理全高が上限を超えた表)で auto-height の測り直しの後に見ている行がずれる・測った高さが `getRowHeight` の下限を下回る | 測り直しに縮める比と見出しの高さ・上限を渡す、行高ストアに下限を持たせる |
| QA-8 | 低 | 編集中の行が見えなくなって直しを捨てたときに何も知らせなかった | 案内(文言 `rowEditDiscarded`、日英) |
| QA-9 | 中 | 並べ替え・取り直しの直後、update が付いていく前の 1 回の描画で同じ番号の別の行に下書きを重ねた | 描くときも行のキー(キーの無い表は行のオブジェクト)で確かめる |
| QA-10 | 低 | 描くたびに列の定義を作り直す表で、閉じた後の custom エディタの確定が欄を見つけられなかった | 列は key で探す |
| QA-11 | 低 | `setCellValues({ dryRun: true })` は保存済みの行と比べるので、編集中の行では `'unchanged'` の判定が実際に書くとき(下書きと比べる)と違うことがある | 記録だけ(dryRun は書く前の確認。ドキュメントの書き方で困らない) |
| QA-12 | 中 | 編集中の行の欄の右クリックで欄が開き、保存できないままほかの行を右クリックすると「行を削除」などのメニューが出た | 欄を開くのは左のボタンとタッチだけ、保存できずに止めたときはメニューも出さない |
| QA-13 | 低 | 選択のエディタの探す文字を、打った値として下書きに入れていた | 複数選択と `allowFreeText` の無い選択は打った文字を値にしない |
| QB-1 | 高 | 表の外を押したときの保存が pointerdown で走り、押したボタン(自前の「取消」= `stopRowEdit({ cancel: true })` など)より先に保存していた | 保存は押した所の click の処理の後(window の click、無ければ少し後) |
| QB-3 | 低 | 固定行の背の高い行だけ縦の揃えが本体と違った(グリッドの `verticalAlign` を見ていなかった) | 本体と同じ決まり(列 → グリッド → 折り返す列は上・ほかは真ん中) |
| QB-4 | 低 | API リファレンスの `verticalAlign` の説明が `getRowHeight` / 固定行 / `wrapText` の既定を書いていなかった | 日英を直した |
| QB-5 | 低 | 関数をその場で書いた `getRowHeight` だと描くたびに固定行の高さの配列が変わり、固定行を描き直していた | 中身が同じなら前の配列のまま |
| QB-6 | 中 | 欄のエラーの文が帯にしか無く、セルにいる読み上げの利用者に届かない。ハイコントラストで編集中の行が見えない | セルのツールチップと読み上げの説明にも出す、`forced-colors` で編集中の行に強調色の枠 |
| QB-7 | 低 | 表ごと外したときに `onRowEditStop` を呼ばずに捨てることが書かれていなかった | ドキュメント(日英)に書いた |
| S5-1 | 中 | ページ送り + serverSide の表の `setCellValues` は通し番号の口で、編集中の行への書き込みが下書きに入らずサーバーへ送られていた | 通し番号の口もページの中の番号に直して包む(React 版・Solid 版。結合テストと比べるテストで確かめた。直す前は落ちる) |
| S5-2 | 低 | 縦に結合したセルの値を結合のほかの行へ写すとき、行の検査を見ていなかった | `reconcileWrites` の決まりに行の検査を足した(写すと新しくエラーが出る行へは写さない = 結合はそこで分かれる)。ドキュメント(日英) |
| S5-3 | 低 | 閉じた後に届いた custom エディタの確定(遅れた確定)は、行の編集を保存した後だと行の検査を通らずに書いていた | エディタの確定と同じく行の検査で書かない |
| S5-4 | — | 変更の追跡は保存したときだけ印を付けるか | 確かめた(下書きの間は 0 件・印なし、保存で 1 行。結合テスト) |

確かめ(段 5 の後): tsc ×2 0・eslint 0・`vp test` 4,369(372 files)・Solid 版 typecheck 0 / test 542(59 files)/ test:ssr 13・`build:lib`・`types:check` 21 / 21・サイトの `next build`。大きさ(esbuild): full 286.30(段 4 から +1.3)/ lite 132.63 / standard 161.78 / solid-full 309.30 / solid-lite 141.61 / solid-standard 174.71KB(上限の判断は段 7 のカード。1.21.0 までの全部入りの目安 290KB に近い)。

## 実ブラウザの確かめ(段 6)

ハーネス `audit/harness/t-row-height-edit.mjs`(59 項目。`audit:test` に入れた)。

| ブラウザ | React 版 | Solid 版 |
| --- | --- | --- |
| Chromium 158 | 59 / 59 | 59 / 59 |
| Firefox 162(geckodriver) | 58 / 58(ハイコントラストは SKIP) | 58 / 58(同じ) |
| WebKitGTK 2.52 | 58 / 58(同じ) | 58 / 58(同じ) |

100 万行 × 行ごとの高さ: 本体は Chromium / WebKit で 15,000,040px、Firefox で 8M px の上限で止まり、`Ctrl+End` で最後の行(60px)が下に見え列見出しも見えたまま・`scrollToRow(500000)`・`Ctrl+Home` もずれない(3 つのブラウザで)。

見つけて直したもの(どちらも React 版・Solid 版):

| ID | 重さ | 内容 | 対応 |
| --- | --- | --- | --- |
| R6-1 | 中 | 保存できなかった後(エラーを見直している間)、エラーが消える 1 文字目を打つと欄から消えた(React 版。`fill` のような 1 回の入力では打った文字が全部消え、下書きは空のまま)。入力を捕まえる段で知らせ、React がエディタの `onChange` を受ける前に描き直していた | 入力は泡立ちの段で見る(`rowEditController` の `handleInput`)。実ブラウザで直す前は落ちる(jsdom は 1 つの入力の間にマイクロタスクが走らないので再現しない) |
| R6-2 | 中 | 通らないままエラーの欄にいてほかの行を押すと、留まったがフォーカスがルートに残り、打った文字が欄へ入らなかった(閉じた欄と同じ欄を同じ描画で開き直したのでエディタが作り直されなかった) | 打ちかけを確定して閉じた直後は、閉じたことが描かれてから最初のエラーの欄を開く。結合テスト(直す前は落ちる)とハーネス |

ハーネスの書き方の注意: 行の編集の `Esc` はエディタの中でも行の直しをすべて捨てる(セル単位の編集のつもりで「エディタを閉じる」に使わない)。

## 実アプリでの点検(段 6b)と修正(段 6c)

pack した 1.20.0 の候補の tarball(1.19.0 の版の名前のまま)を入れ、6 本のアプリを npm の利用者の形(ドキュメントと型だけを見て)で作り、実ブラウザで操作した(共通の手順 `audit/dogfood/2026-12-13-row-height-edit/BRIEF.md`、アプリのソースも同じ所。node_modules・ビルドの出力・スクリーンショットは除く)。途中で週の使用量の上限に 1 回かかり、RH3 / RH5 は再開して終えた。

| アプリ | 中身 |
| --- | --- |
| RH1 | 受注の入力表(Mantine 8 の Modal の中・行の編集・保存と変更の追跡・計算列) |
| RH2 | 英語の作業日報(Next.js 16 + `/lite` + `localeTextEn`・Mac のキー・スマホの幅) |
| RH3 | 大きな明細(行ごとの高さ × ほかの機能の組み合わせ・React 18.3・100 万行・キーボードと読み上げ・axe) |
| RH4 | serverSide の顧客台帳(行の編集と書き戻しの失敗・`serverSideRefetch: 'keep'`・AI の道具の `setCellValues`・検索と置換・ページ送り) |
| RH5 | 設備の点検記録(Solid 版。store の行・複数行の文字の列・`getRowHeight` を signal で切り替え) |
| RH6 | 1.19.0 からの上げ(新しい props を使わない表の回帰)と Vitest + Testing Library のテスト |

結果: 新しい props を使わない表は 1.19.0 と同じ(RH6 の同じアプリを 1.19.0 / 1.20.0 で動かした比較・RH3 / RH4 の 1.19.0 との比較。差なし)。100 万行 × 行ごとの高さで `Ctrl+End` / `Ctrl+Home` / `scrollToRow` / 検索の移動がずれないことも RH3 で確かめた。所見は高 1・中 11・低と文書 約 30。

| ID | 重さ | 内容 | 対応(段 6c) |
| --- | --- | --- | --- |
| RH1-01 | 高 | 行の編集の間の `Delete`・貼り付け・`setCellValues` が、`getValue` だけの列(計算列)にも下書きの値を置き、保存した行にその列のキーの項目が書き込まれた | 下書きに入れるときも書けない列を外す(セル単位の書き込みと同じ規則)。直す前は落ちるテストで確かめた |
| RH1-02 | 中 | Mantine の Modal の中の表で、帯のボタンやルートにいるときの `Esc` で Modal ごと閉じた | 行の編集の間はルート・入力受け・帯の `Esc` もグリッドが受ける印を付ける(`escapeClaimController` の `isClaimedTarget`。React 版・Solid 版) |
| RH2-01 | 中 | 「保存」で開いたエラーの欄のエディタに赤い印と説明が無かった | エディタに `data-ssg-row-edit-error` と読み上げの説明(セルと同じ文) |
| RH4-01 | 中 | `serverSideRefetch: 'keep'` の取り直しの間の `Enter` の保存が書かれずに消えた | 取り直しの間の保存は取り直しの後に書く(エディタは閉じて行の編集は続く) |
| RH4-02 | 中 | ページ送りのボタンを押すと直しを捨てた / 上のバーのボタンは押した後に保存した | グリッドの上下のバーとページ送り(`.ssg-root` の中の帯の外)は押した時点で保存する。通らなければ押したことにしない(`pointerdown` / `mousedown` / `click` を止める)で最初のエラーの欄を開く |
| RH4-03 | 中 | 編集中の行への `setCellValues`(serverSide)の `saved` が、まだ送っていないのに `true` になった | 行を保存して書き戻した後に決まる(取り消したら `false`) |
| RH4-04 | 中 | 置換で `validateRow` に断られた行も「置換した」に数えていた | 置換も書く前に行の検査(`checkRowWrite`)を通し、断られた行は飛ばした数へ。次へ置換は案内(`cellSkipped` の `invalid`) |
| RH4-06 / RH3-04 / RH3-12 | 中 | 選択のエディタの一覧を開いたままの `Esc` が行の直しをすべて捨てた | 一覧を開いている間の `Esc` は一覧を閉じるだけ、`Enter` は候補を選ぶ |
| RH6-01 / RH3-03 / RH4-07 | 中 | `Tab` で移った欄の文字が選ばれていない(打つと前の値に足される) | 移った欄は文字を選んだ状態で開く(セル単位の `F2` と違い、打てば置き換わる) |
| RH3-01 / RH3-02 | 中 | `getRowHeight` を別の関数に替える・外す(高さのそろった表との切り替え)と見ている行がずれた | 見ている行の保ち方を高さのそろった表との行き来にも効かせ、切り詰められたときは前に知っていた位置から直す(`createScrollScaleAnchor` の `variable` / `getScrollTop`) |
| RH5-01 | 中 | 複数行の文字の列のエディタ(セルより背が高い)の上に帯が重なった | 帯の置き場所を、行とエディタとエラーの吹き出しを合わせた範囲で決める |
| RH5-02 / RH6-02 | 中 | 行の全体のエラーだけのとき、開いていた欄のエディタが閉じた | 開いたままにする |
| RH2-04 / RH3-06 / RH5-05 | 低 | 帯のボタンにいるときの `Ctrl+Z` が効かなかった | 帯の `Ctrl` / `⌘+Z`・`Y`・`Shift+Z` も行の編集を取り消す |
| RH2-05 / RH6-03 | 低 | `validateRow` が列に無いキーを返すと、何も出ずに保存できなかった | 帯に行の全体のエラーとして出し、開発時に 1 回警告(日英) |
| RH5-08 | 低 | 列の `validate` が `undefined` を返すと例外で表が止まった(1.19.0 から。型の外) | 通ったとして扱う(CHANGELOG の「修正」) |
| RH1-04 | 低 | 帯の「取消」をマウスで押すと、押した瞬間にエディタのフォーカスが外れて打ちかけを下書きへ確定してから取り消していた(`onRowEditStop` の `changed` がドキュメントと違う) | 「取消」の `mousedown` の既定の動き(フォーカスの移動)を止める |
| RH2-03 | 低 | タッチの端末で帯のボタンが小さい | `pointer: coarse` でボタンを高さ 36px に、キーの表示を隠す |
| RH3-08 | 低 | 帯のエラーの文字の色の対比が足りない | 文字の色を濃く(5.7:1)・キーの表示の薄さをやめた。axe の `aria-required-children`(編集中のエディタの `role="group"` が `role="grid"` の中にある)はセル単位の編集でも 1.19.0 から同じなので記録だけ |
| RH3-10 | 低 | 50,000 行を超えた `autoHeight` の開発時の警告が「uniform の高さに戻す」と書き、`getRowHeight` があるときの動きと違った | 文を直した(日英。React 版・Solid 版) |
| 文書 | — | 行が見えなくなったときとバー・ページ送りの保存(RH1-03 / RH3-14 / RH5-03)・`onRowEditStop` の時機(RH1-06)・`↑` / `↓` は保存して移る(RH3-07)・入力行から足す行は `validateRow` を見ない(RH3-11)・書き戻しの失敗は行を戻す(RH4-05)・編集中の行への `setCellValues`(RH4-09)・Solid 版の `getRowHeight` は中で読んだ signal を追わない(RH5-07)・テストの書き方(RH6-04)・`wrapText` の行の高さの目安・関数はすべての行で呼ぶ | API リファレンス(日英)・ガイド row-editing / row-height / testing(日英)に書いた |
| 記録だけ | — | 行の編集中かを読むハンドル(`isRowEditing` など)の要望 / 速く続けて `Tab` と文字を送ったときに次の欄が開く前の文字が落ちることがある(RH4-08 / RH3-05)/ Solid 版の README の診断の案内(RH5-04)/ `/lite` で機能が無いときの警告(RH2-06。確かめると `onRowEditStart` / `onRowEditStop` も警告の表に入っていた) | 次の版の候補。ほかの低 5 件(RH1-07 / RH3-09 / RH3-13 / RH4-10 / RH5-06)も記録だけにしたが、報告の文は作業の途中(会話の切り替え)で失われてここに書けない(アプリのソースは残してある) |

確かめ(段 6c の後): tsc ×2 0・eslint 0・`vp test` 4,390(372 files)・Solid 版 typecheck 0 / test 542 / test:ssr 13・`build:lib`・サイトの `next build`。ハーネス `t-row-height-edit.mjs` に直した所の確かめを 12 項目足した(`Tab` で移った欄の文字が選ばれ打つと置き換わる・帯のボタンに前もって Esc の印・帯の `Ctrl+Z` の取消・帯の `Esc` をグリッドが使う・選択の一覧の `Esc` は一覧だけ・「保存」で開いたエラーの欄の印と説明・ページ送りは押した時点で保存 / 通らなければ替えない・`getRowHeight` を外す / 別の関数に替えても行の途中の位置まで保つ)。71 項目 = Chromium で React 版・Solid 版とも 71 / 71、Firefox 162(geckodriver)と WebKitGTK 2.52 で両版とも 70 / 70(ハイコントラストは SKIP)。大きさ(esbuild): full 287.95 / lite 132.90 / standard 162.07 / solid-full 310.98 / solid-lite 141.93 / solid-standard 175.04KB(段 5 から full +1.65。上限は段 7 のカード)。

## 段 7 の確かめ

- `audit:test` 全体(Chromium 158): React 版 1,967 / 1,967・Solid 版 1,967 / 1,967(40 本。1.19.0 の 1,896 + `t-row-height-edit.mjs` の 71)。
- 新しい props を書かない表の回帰比較: `t-diff.mjs` の前の版と比べる形(`SSG_DIFF_HTML=1` = 描いた DOM の全体・通知の順番・作った行とセルの数まで)。1.19.0(main の 4c45bfe)の作業ツリーのハーネスを 6177 / 6179 で立てて、今のハーネス 5177 / 5179 と比べた。ハーネスの表は `getRowHeight` / `editMode` / `validateRow` / `wrapText` を書いていない(`t-row-height-edit.mjs` だけが渡す)ので、縮めて写す累積和・高さの表・行の検査の口を通っても 1.19.0 と同じに描くかを見る。

| 版 | 差の無い列 | 差の出た列と切り分け |
| --- | --- | --- |
| React 版 | 既定の 5 シナリオ × 6 = 30 / 30、追加(groups / tree / autoheight / `basic&tc=1` / `basic&nr=1`)× 3 = 15 / 15、100 万行(`big`。選択の集計を切って 40 手)× 2 = 2 / 2 | 無し(ハーネス全体を並べて回していた 1 回目は追加で 3 列に差 = エディタの属性の並び・打ち終わりを待つ全体フィルターの適用の時機・作った要素の数。負荷の軽いときに測り直すと 15 / 15。属性の並びは同じ手の測り直しで逆向きにも出た = 描く時機の揺れ) |
| Solid 版 | 既定 30 / 30、追加 12 / 15、100 万行 × 2 = 2 / 2 | tree 1〜3: 開発時の警告 `HUGE_FAN_OUT`(`treeStage`)の文の中のソースの行番号だけ(1023 → 1051。文はほかに同じ。1.18.0 / 1.19.0 の比較でも同じ形)。並べて回していた 1 回目の label 3(`End` の後の行の使い回しの属性の並び・作った行の数)と `basic&tc=1` 3 は、負荷の軽いときに測り直すと差なし(label 3 は 1.19.0 どうしでも差なし) |

- 100 万行の 1 回目は、選択の集計の「集計中… 30%」の進みの違い(時間分割)だけで止まったので、`SSG_DIFF_PROPS='{"showSelectionAggregates":false}'` で測り直した(1 手ごとに 100 万行の `__rows()` を比べるので 40 手にした)。1 本の実行で 2 つ続けて回すと 2 つ目でブラウザの両方のタブが落ちて止まった(1 手ごとの 100 万行の JSON で 2 つのタブが 2〜3GB まで育つ。1.19.0 のタブも同じ)ので、1 つずつ回し直した。
- 100 万行の表のメモリ(新しい props は書かない。GC の後の JS ヒープ): 読み込み後・5 回の編集・端への移動とスクロール・並べ替え・元に戻す 5 回のどれも、1.19.0 と今の差は React 版 0.2MB 以内・Solid 版 0.5MB 以内(React 版 190.3 → 210.3MB、Solid 版 190.9 → 212.2MB。DOM の要素の数は同じ)。
- ゲート: tsc ×2 0・eslint 0・`vp test` 4,390・Solid 版 typecheck 0 / test 542 / test:ssr 13・`build:lib`・`types:check` 21 / 21・`examples:check` 4 / 4・サイトの `next build`。`size:check` は 6 つの構成が上限を超える(上限のカードで聞く)。
- 大きさ(esbuild): full 287.95KB(1.19.0 の 274.23KB から +13.72)・lite 132.90(+3.40)・standard 162.07(+3.39)・solid-full 310.98(+14.17)・solid-lite 141.93(+3.60)・solid-standard 175.04(+3.57)。ai / ai-agent / solid-ai は不変。`/lite` で足すと `rowHeightsFeature` +0.5KB(Solid 版 +0.5)・`rowEditFeature` +10.8KB(Solid 版 +10.4)、`standardFeatures` + `serverSideFeature` は 166.98KB。段 4 の +8.6KB から増えたのは段 5 / 6c の修正(帯の置き場所・エラーの欄・バーとページ送りの保存・取り直しの間の保存・`Ctrl+Z`・選択の一覧のキーほか)。
- 機能なしの lite の +3.4KB の中身(npm の 1.19.0 の dist と minify 後の大きさを比べた。合わせて +10.0KB): シェルの配線(行の高さの表を渡す・帯とエラーの欄の口・`wrapText` のセル)+3.8KB、編集の確定の行の編集の口と行の検査(core `editController`)+1.7KB、ハンドル(`stopRowEdit`・`setCellValues` の行の検査、core `gridApi`)+1.5KB、`wrapText` の行の数え方(core `utils/wrapText`。`wrapText` は本体)+1.1KB、見ている行を保つ口(`viewportSyncController`)+0.5KB、機能の代役(`engine/features`)+0.5KB、縮めて写す累積和と高さの表(`verticalGeometry` / `verticalLayout` / `rowHeights`)+0.8KB。全部入りの +43.5KB(minify 後)の多くは行の編集の部品(core `engine/rowEditController` 27.2KB)。
- ドキュメントの大きさの数字を今の dist の実測へ(README の英日・React 版と Solid 版の README・Skill・サイトのトップ・はじめるの注意・ガイド lite・API リファレンスの日英と `/lite` の表・API リファレンスの Solid の注)。

## 段 8: 依存の更新(#110)を取り込んだ後(2026-12-13)

- 依存の更新の PR #110(`@tanstack/virtual-core` 3.19.11 → 3.20.0 ほか。約 1.5KB)が先にマージされたので、main を取り込んだ(衝突は `scripts/size-budget.json` だけ。`_note` は 1.19.0 の後に依存の更新の段落 → 1.20.0 の段落の順)。版上げと公開は 2 つの PR をまとめて 1.20.0 として 1 回。
- 大きさ(esbuild): full 289.48(main の 275.73 から +13.75)・lite 134.44(+3.37)・standard 163.66(+3.33)・solid-full 312.55(+14.16)・solid-lite 143.52(+3.57)・solid-standard 176.61(+3.55)。`standardFeatures` + `serverSideFeature` は 168.62KB。`/lite` で足すと `rowEditFeature` +10.8KB(Solid 版 +10.3)・`rowHeightsFeature` +0.5KB(Solid 版 +0.5)。上限は実測 + 0.5KB(切り上げ)= full 290.0 / lite 135.0 / standard 164.2 / solid-full 313.1 / solid-lite 144.1 / solid-standard 177.2KB。
- ドキュメントの大きさの数字を取り込んだ後の dist の実測へ(README の英日・React 版と Solid 版の README・Skill・サイトのトップ・はじめるの注意・ガイド lite・API リファレンスの日英と `/lite` の表・API リファレンスの Solid の注)。API リファレンスの `/lite` の表の機能ごとの大きさは古い版の値が残っていた(`fillHandle` 9.8 → 10.7KB・`export` 3.5 → 4.6KB・`newRow` 1.9 → 2.5KB ほか)ので、41 の部品すべてを測り直した(`headerFilters` / `findReplace` / `diffView` / `standardContextMenu` は要る機能の上に足したときの増え方)。
- 確かめ: `t-row-height-edit.mjs` は React 版・Solid 版とも 71 / 71。tsc ×2 0・eslint 0・`vp test` 4,390・Solid 版 typecheck 0 / test 542 / test:ssr 13・`size:check`・`types:check` 21 / 21・`examples:check` 4 / 4・サイトの `next build`。`audit:test` 全体(Chromium)は React 版・Solid 版とも 1,967 / 1,967(取り込む前の段 7 と同じ数)。CI(ci / solid-latest / Vercel)も通過。