# `/lazy` の最初の JS をさらに小さくする試作(2026-12-28)

書かなくても最初から効く 10 の機能のうち、書き出し(同期で値を返すので後から読めない)を除く 9 つを、表を描いた後に読む形の試作です。**まだ製品のコードではありません**(`features/late/*` は `@ts-nocheck`、Solid 版は未着手)。

| 項目 | 変更前 | 試作 |
| --- | --- | --- |
| React 版 `/lazy`(size:check) | 201.83KB | 168.5KB |
| Solid 版 `/lazy` | 220.39KB | 下限 178.9KB(9 つを外しただけ。器の分 2〜3KB が足される見込み) |
| 最初の行が出るまで(1.6Mbps・CPU 6 倍遅く・5 回の中央値) | 7.9 秒 | 7.4 秒 |
| 同(速い回線) | 1.16 秒 | 1.14 秒 |
| 行が出た後の最長フレーム(CPU 6 倍遅く) | 約 70ms | 約 190〜220ms |
| 画面のずれ(CLS) | 0 | 0 |

実ブラウザ(Chromium)で、届いた後のフィルター・列メニュー・Ctrl+D・列の並べ替え・範囲の集計は 2.10.0 と同じ結果。届く前に押した列メニューは、届くと開く。

## 本実装で残ること

- `NEEDS` を props で切る(`enableColumnFilter` と `enableGlobalFilter` が false、`excelShortcuts={false}`、`motion="off"` など)。
- 最初から絞り込みがある表・`autoSizeColumns` の表は待つ。
- 届く前の `Ctrl+R` / `Ctrl+D` などをブラウザに渡さない。
- 型・lint・テスト・`test:late`、Solid 版、API リファレンスの表、ハーネス、実アプリ。
- 台本は `scripts/`(パスは /tmp/lz の決め打ち)。