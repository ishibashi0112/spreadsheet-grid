# AI エージェントの道具を広げる 2(メモの書き込みと行の追加・削除)

2026-12-20 開始。PR #125(`docs/audits/2026-12-20-agent-tools-2/README.md`)の続き。メモの書き込みと行の追加・削除は今のハンドルにメソッドが無いので、ハンドルの形を見本で選んでもらってから作る(設計の Claude Doc「AI エージェントの道具を広げる設計(目標 2)」https://claude.ai/artifact/TVxPFFcFnWJLjDyVoMGVfv の「大」)。

見本は Claude Doc「メモの書き込みと行の追加・削除の形(PR 2 の見本)」https://claude.ai/artifact/5d2tHrNX3sRiwvkiXPFf1P 。4 つの問いのカードの答えは「すべて A で作る」(2026-12-20): Q1 `getCellNotes` は画面で書けるメモだけ / Q2 `insertRows` は値を受け取る(1 回の変更・元に戻す 1 回)/ Q3 位置は行のキーの `before` / `after`(既定は最後)/ Q4 足した最初の行のセルを選んで動かす(右クリックの「行を挿入」と同じ)。PR #125 と一緒に 1 つの 2.2.0 で出す(2026-12-20 のカード「PR 2 と一緒に出す」)。

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | 基準のゲート・この記録 | 済み(8ff60fd = PR #125 のマージ: tsc ×2 0・eslint 0・`vp test` 396 ファイル / 4,819 件) |
| 2 | ハンドルの `insertRows` / `deleteRows` / `getCellNotes` / `setCellNotes`・`getCapabilities` の `insertRows` / `deleteRows` / `editNotes`(core・React 版・Solid 版)・テスト・API リファレンス(日本語・英語)・型のテスト | 済み(下の「段 2」) |
| 3 | 道具 `set_notes` / `add_rows` / `delete_rows`(opt-in、`confirm` を通す)・`read_rows` のメモ | まだ |
| 4 | ガイド・サイトのデモとプレイグラウンド・CHANGELOG・Skill | まだ |
| 5 | 全ゲート・ハーネス `t-agent-tools.mjs`(React 版・Solid 版 × Chromium / Firefox / WebKitGTK)・2.1.0 との `t-diff.mjs`・別視点のレビュー 2 系統・実アプリ 4 本 | まだ |
| 6 | PR・マージの OK | まだ |

## 決めたこと

| 場面 | 決まり |
| --- | --- |
| 使える表 | 右クリックの標準の項目と同じ。足す = clientSide・`onRowsChange`・`createRow`・`readOnly` でない・ツリーデータでも行グルーピングでもない。消す = clientSide・`onRowsChange`・`readOnly` でない・ツリーデータでない(行グルーピングは消せる)。どちらも `loading` と serverSide の `keep` の取り直しの間は `'busy'`。`/lite` でも本体にある(右クリックの機能が無くてもハンドルで使える) |
| 対象の行 | 今の表示にあるデータの行(`getViewRowIndex` で見つかり、ラベル行・グループ行・削除の行・入力行でない)。ほかのページの行も対象(`setCellValues` と同じ) |
| 値 | `setCellValues` と同じ規則(`resolveCellValueWrite`)。足す行では「作った行と同じ値」は理由に出さない。`validateRow` で新しくエラーが出る行は値を入れずに空の行を足す |
| メモ | `onCellNotesChange` を変更ごとに 1 回、`next` は前の変更を重ねた配列(描き直す前に続けて呼んでも重なる)。元に戻すの履歴に入らない。`readOnly` prop の表でも書ける(画面と同じ) |
| 見本から変えたこと | `insertRows` の結果から `hidden` を外し `reason` と `marked` を足した(足した行が絞り込みで隠れるかは描いた後でないと分からない = 道具 `add_rows` が描いた後に `getViewRowIndex` で見る)。`dryRun` でも `createRow` は呼び、`rowKeys` は空。`before` と `after` の両方があれば `before` |

## 段 2(2026-12-20)

- core `engine/gridApi`: `insertRows` / `deleteRows` / `getCellNotes` / `setCellNotes`。シェルから `rowInsertDelete`(`createRow` / `onRowsChange` の有無 / `readOnly` / 読み込み中 / 行グルーピング)と `cellNotesSource`(`cellNotes` / `onCellNotesChange`)を受け取る。書くのは履歴の `applyRowsChange` の関数の形 1 回(元に戻す 1 回・変更の追跡の印)。足した後は `deferUnknownReveal` で足した最初の行を選んで動かし、消した後は消した最初の行の位置のセルを選ぶ。外したハンドルは足さず・消さず・書かない。
- 型(core `model/gridTypes.core.ts`): `GridRowsChangeBlockReason` / `GridInsertRowsOptions` / `GridInsertRowsSkip` / `GridInsertRowsResult` / `GridDryRunOptions` / `GridDeleteRowsSkip` / `GridDeleteRowsResult` / `GridCellNoteEdit` / `GridCellNoteSkipReason` / `GridCellNoteSkip` / `GridSetCellNotesResult`、`GridCapabilities` の `insertRows` / `deleteRows` / `editNotes`。React 版・Solid 版の `common.ts` から公開。`/lazy` はメモの機能を読む前に `getCellNotes` / `setCellNotes` を止める(`LAZY_FEATURE_METHODS`)。
- テスト: React 版 `SpreadsheetGrid.rowsAndNotes.integration.test.tsx`(19 件)、Solid 版 `parity/rowsAndNotes.parity.test.tsx`(3 件。行を足す・消すの `onChangesChange` と `onActiveCellChange` の順は React 版と違うので `callOrder: 'byName'` = `docs/solid/README.md`「残した違い(通知の順番)」)、`getCapabilities` の 2 ファイル、型のテスト `type-tests/src/agentTools.tsx` / `type-tests/solid/src/agentTools.tsx`。
- ドキュメント: API リファレンス(日本語・英語)のハンドルの表に 4 行・外したハンドル・メモの節・`GridCapabilities`、`docs:jsdoc` / `docs:api` で再生成。
- ゲート: tsc ×2 0・eslint 0・`vp test` 397 ファイル / 4,838 件。