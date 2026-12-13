# 行ごとの高さと行単位の編集(1.20.0)

計画は「足りない 12 の機能の計画と方針」https://claude.ai/artifact/BDbEThVXGRoUxnDWaJK5VF の 1.20.0。作る前の見本 https://claude.ai/artifact/HKiY3Acwre7KuJDtUKKt8N (プロジェクトのフォルダの `row-height-edit-1.20.0/preview.html`)の 8 つの選択に、2026-12-13 01:24Z(10:24 JST)にユーザーが「全ておすすめでお願いします」と答えた。あわせて「行ごとの高さを効かせる(上限を設けない)は、ブラウザの高さの上限に引っかかって以前に断念した気がする。どう解決するかは後で聞く。慎重に実装し、入念に検証する」。

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 0 | 以前に断念した経緯の確認・作り方・ベースライン | 済み(下の「高さの上限」と「ベースライン」) |
| 1a | core: 高さの累積和を縮めて写す(`computeAutoHeightVerticalGeometry` の scaling)・`getRowHeight` の高さの表・ラベル行と展開行の上限を外す・見ている行を保つ(上の行の高さの変化)・auto-height の測り直しの縮めた表への対応 | 済み(下の「段 1a の確かめ」) |
| 1b | core: 行単位の編集の状態とコマンド(`editMode: 'row'`・`validateRow`・保存 / 取消・まとめて書く操作の行の検査) | まだ |
| 2 | React 版 | まだ |
| 3 | Solid 版 | まだ |
| 4 | ドキュメント(日英)・CHANGELOG・Skill・ガイドとデモ・プレイグラウンド・型のテスト | まだ |
| 5 | 別視点の見直しの修正 | まだ |
| 6 | ハーネス・3 ブラウザ・実アプリ 6 本の点検 | まだ |
| 7 | `audit:test` 全体・1.19.0 との回帰比較・全ゲート・大きさ・PR | まだ |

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