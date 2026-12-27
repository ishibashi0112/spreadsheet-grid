# 変更履歴

`@ishibashi0112/spreadsheet-grid-bom` の変更履歴です。表の本体(`@ishibashi0112/spreadsheet-grid`)とは別の版で進めます。

## 未リリース

- 計算の部分を追加しました: `readBom`(7 つの持ち方の読み込み)・`explode`(正展開)・`whereUsed`(逆展開)・`compareBom`(比較)・`affectedProducts`(影響するほかの製品)・`partTotals`・`productsUsing`・`rollUp`・`checkBom`。
- 写して使う画面のテンプレート(React)を追加しました: 正展開(`BomExplosion`)と逆展開(`BomWhereUsed`)。npm には入れず、リポジトリの `packages/bom/templates/react` に置いています。