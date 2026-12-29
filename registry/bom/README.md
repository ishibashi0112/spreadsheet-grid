# BOM(部品構成表)の見本

部品構成表の**正展開**・**逆展開**・**比較**を、このリポジトリのグリッドで作った見本です。npm のパッケージではなく、コードをまるごと自分のアプリへ写し、書き換えて使います。動くデモと使い方は [spreadsheet-grid.dev/docs/bom](https://spreadsheet-grid.dev/docs/bom) にあります。

```sh
npx shadcn@latest add ishibashi0112/spreadsheet-grid/bom
```

`src/bom` に写ります。shadcn/ui を使っていないアプリでも動きます。

| 名前 | 写すもの |
| --- | --- |
| `bom` / `bom-en` | 画面と計算(日本語 / 英語) |
| `bom-calc` / `bom-calc-en` | 計算だけ。Solid やサーバーで使うとき |

## English

Sample screens and calculations for bills of materials: multi-level explosion, where-used and comparison. This is not an npm package. Copy the code with `npx shadcn@latest add ishibashi0112/spreadsheet-grid/bom-en` and change anything. Live demo and guide: [spreadsheet-grid.dev/en/docs/bom](https://spreadsheet-grid.dev/en/docs/bom).

## この見本を直すとき

- `ja/` と `en/` は、言葉とコメントのほかは同じコードです。片方を直したら、もう片方も直します。ファイルを足したら、ルートの `registry.json` にも足します。どちらも `test/copies.test.ts` が確かめます。
- `calc/` は計算だけです。React・グリッド・DOM・Node.js のどれも使いません。写した先の厳しい設定でも通るように、`tsconfig.json` で厳しく検査します。
- 画面は、列と見た目だけの薄いコードにします。数え方の違いは、`calc/` に渡す設定で受けます。
- `test/` と設定のファイルは写りません。

MIT License