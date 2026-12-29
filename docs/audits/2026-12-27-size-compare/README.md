# ほかの表との大きさの比較(2026-12-27)

ドキュメントサイトのトップの区画「必要な機能だけを、足していけます」と、ガイド `guides/lite` の「ほかの表と比べる」に載せた数字の記録。

ユーザーの相談「全部入り 約 320KB と表示するのは、使う人が少なくなるか。他社でもそれくらいとわかっているなら記載しておいても良い」から、npm の最新版で測り直した(前回は 2026-12-17)。

## 測り方

- 各社の表を npm の最新版で 1 つのフォルダに入れ、入口だけを export する 1 行のコードを esbuild 0.28.2 で束ねて minify した。
- `react` / `react-dom` は外部化、`NODE_ENV` は production、`splitting` は on。
- 最初に読む JS = 入口から静的な import でたどれるチャンク。つないで gzip(9)した。KB = 1024。`scripts/measure-size.mjs` と同じ数え方で、SpreadsheetGrid の値もそろう(差は 1KB 以内。全部入り 320.14KB と 319.8KB)。サイトに載せた SpreadsheetGrid の値は、ほかのページと同じく `scripts/measure-size.mjs` の方(142 / 176 / 202 / 320KB)。
- 「後から読む」は、動的 import でしか届かないチャンクの合計。

```bash
mkdir app && cd app && npm init -y
npm i esbuild react react-dom @ishibashi0112/spreadsheet-grid \
  ag-grid-react ag-grid-community ag-grid-enterprise \
  @mui/x-data-grid @mui/x-data-grid-pro @mui/x-data-grid-premium @mui/material @emotion/react @emotion/styled \
  handsontable @handsontable/react-wrapper \
  @glideapps/glide-data-grid lodash marked react-responsive-carousel \
  react-data-grid @tanstack/react-table @tanstack/react-virtual
node ../measure.mjs .
```

## 結果(KB、gzip)

| 表と版 | 中身 | 最初に読む JS | 後から読む |
| --- | --- | --- | --- |
| SpreadsheetGrid 2.10.0 | `/lite` 機能なし | 141.8 | |
| | `/lite` + `standardFeatures` | 174.9 | |
| | `/lazy`(後から読む機能を使わない表) | 201.5 | |
| | 全部入り | 319.8 | 45 |
| AG Grid 37.0.0 | `ClientSideRowModelModule` だけ | 234.5 | |
| | 無料版の編集・フィルター・元に戻す・CSV を選んだ形 | 333.2 | |
| | `AllCommunityModule` | 376.8 | |
| | `standardFeatures` に近い形(Enterprise の部品を含む) | 452.5 | |
| | `AllCommunityModule` + SpreadsheetGrid と同じ機能の Enterprise の部品 | 623.2 | |
| | `AllEnterpriseModule`(グラフを除く) | 821.7 | |
| MUI X 9.20.0 | `DataGrid`(Community) | 239.5 | |
| | 同じ。Material UI と Emotion を除く | 135.3 | |
| | `DataGridPro` | 288.0 | |
| | `DataGridPremium` | 339.4 | 300.7 |
| Handsontable 19.0.0 | プラグインなし | 249.2 | |
| | `registerAllModules()` | 693.5 | |
| Glide Data Grid 6.0.3 | `DataEditor` | 106.8 | |
| TanStack Table 9.3.8 + Virtual 3.15 | | 49.3 | |
| react-data-grid 7.0.0-beta.64 | `DataGrid` | 23.2 | |

CSS(gzip)は別: SpreadsheetGrid 約 23KB、Handsontable 約 29KB(本体 約 22 + テーマ 約 7)。AG Grid と MUI X はスタイルを JS に含む。

## 読み方と、サイトでの見せ方

- 同じくらい機能のある表の中では小さい方だが、「軽量」ではない。機能の少ない表(react-data-grid など)はもっと小さい。サイトでも「軽量」とは書かない。
- トップでは機能なしの 約 142KB から足していけることを主に見せ、全部入りの 約 320KB はほかの表と並べた棒の 1 本として見せる。
- 入っている機能は表と版ごとに違う(AG Grid Enterprise のピボットなど、SpreadsheetGrid に無いものもある)。棒の下とガイドに書いた。
- 数字を載せている所: `website/components/pick-features.tsx`、`website/content/docs/guides/lite.mdx` / `lite.en.mdx`。SpreadsheetGrid の値はインストールのページと `index.mdx` などにもある。測り直したらまとめて直す。