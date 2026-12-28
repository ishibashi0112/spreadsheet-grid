# `/lazy` の最初の JS をさらに小さくする(2026-12-28)

書かなくても最初から効く 10 の機能のうち、エクスポート(`exportCsv()` / `getExportData()` は同期で値を返すので後から読めない)を除く 9 つを、表を描いた後に読む形にしました。React 版と Solid 版の両方です。先に React 版だけの試作で測り、ユーザーが「本実装に進む」を選んでから作りました。全部入りと `/lite` の動きは変えていません。

## 大きさ(size:check。初期 JS の gzip)

| 構成 | 2.10.0 | 今回 |
| --- | --- | --- |
| `/lazy`(React 版) | 201.83KB | 168.97KB |
| `/lazy`(Solid 版) | 220.39KB | 184.12KB |
| 全部入り(React / Solid 版) | 320.14 / 348.03KB | 320.45 / 348.10KB |
| `/lite` 機能なし(React / Solid 版) | 141.94 / 153.68KB | 142.04 / 153.80KB |
| `standardFeatures`(React / Solid 版) | 175.60 / 195.27KB | 176.07 / 195.19KB |

どれも今の上限の中です。

## 速さ(本番のビルド・Chromium・CPU 6 倍遅く・5 回の中央値。React 版の試作で測った値)

| | 2.10.0 | 今回の形 |
| --- | --- | --- |
| 最初の行が出るまで(1.6Mbps) | 7.9 秒 | 7.4 秒 |
| 同(速い回線) | 1.16 秒 | 1.14 秒 |
| 行が出た後の最長フレーム | 約 70ms | 約 190〜220ms |
| 画面のずれ(CLS) | 0 | 0 |

## 決めたこと

- ボタン・検索の欄・列見出しの掴み手の場所は最初から出す(届いてもずれない)。
- 届く前に押した列メニュー・フィルター・パネルは控えて、届いたら開く(1 回だけ。ほかの所を押すか閉じる操作で捨てる)。core `controllers/lateCommandQueue`・`controllers/pendingColumnMenu`。
- 届く前の Excel のキー(`Ctrl+R` / `Ctrl+D` など)は受け止めるだけで、後から行わない(届いたときのアクティブセルが違い、意図しないセルに書くことがあるため)。ブラウザの再読み込みやブックマークにもしない。core `engine/pendingExcelShortcutCommands`。
- 初めから絞り込みのある表・`showFilterChipBar`・`headerFilters` の表は filtering を、`autoSizeColumns` の表は columnAutosize を待つ(骨組み。SSR も骨組み)。
- 届く前に `applyState()` などで絞り込んだら、届くまで `loading` と同じ扱いにする(絞り込んでいない行を正しい結果に見せない・書かない)。その間の `getExportData()` は絞り込む前の行を返す。
- 届く前の `selectRanges()`(2 つ以上)は最後の範囲を選び、届いたら全部を選び直す。
- 使わないと分かる prop を書いた機能は読まない(core `logic/lazyFeatures` の NEEDS)。`columnReorder` は `onColumnsChange` のある表だけ。
- 9 つを読めなかったときは、その機能なしで描く(読み取り専用にはしない = 無くても誤った値は書かない)。

## テストで見つけて直したもの

- `closeFilterManager()` が、届く前に控えた `openFilterManager()` を取り消せなかった。
- Solid 版で、届いた直後の控えの実行がコントローラの最初の `update` より先に走り、列メニューとパネルが開かないことがあった(`onGridMounted` で実行する)。

## 進み具合

| 段 | 状況 |
| --- | --- |
| React 版・Solid 版・テスト | 済み |
| 説明(API リファレンス・ガイド・CHANGELOG・CLAUDE.md) | 済み |
| ハーネス・実アプリ・別の視点の見直し | 作業中 |

`scripts/` は試作を測った台本です(パスは /tmp/lz の決め打ち)。サイトや README にある大きさの数字(約 202KB / 約 220KB)は PR #146 で差し替えます。