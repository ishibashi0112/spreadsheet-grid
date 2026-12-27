# @ishibashi0112/spreadsheet-grid-bom

BOM(部品構成表)の計算の部品です。いろいろな持ち方のデータをそのまま読み込み、**正展開**・**逆展開**・**比較**をします。部品の合計、単価や重さの積み上げ、データの点検もできます。

ほかのパッケージには依存しません。画面は、写して書き換える[テンプレート](#画面のテンプレート)として別に置いています。ブラウザでもサーバー(Node.js 18 以上)でも同じように動きます。

動くデモとガイドは [spreadsheet-grid.dev/docs/bom](https://spreadsheet-grid.dev/docs/bom) にあります。

> まだ npm には公開していません。0.1.0 の公開までは、名前や形が変わることがあります。English summary is [at the end](#english).

## 使い方

```ts
import { compareBom, explode, readBom, whereUsed } from '@ishibashi0112/spreadsheet-grid-bom';

const lines = [
  { parent: 'FAN', code: 'HEAD', qty: 1 },
  { parent: 'FAN', code: 'BASE', qty: 1 },
  { parent: 'HEAD', code: 'MOTOR', qty: 2 },
  { parent: 'HEAD', code: 'SCREW', qty: 6 },
  { parent: 'MOTOR', code: 'BEARING', qty: 2 },
  { parent: 'BASE', code: 'SCREW', qty: 4 },
];
const bom = readBom(lines, { shape: 'parent', parent: 'parent', code: 'code', qty: 'qty' });

// 正展開: FAN を上から下へ。累積数(totalQty)は FAN 1 台あたり
explode(bom, 'FAN').rows.map((row) => [row.level, row.code, row.qty, row.totalQty]);
// [[0, 'FAN', 1, 1], [1, 'HEAD', 1, 1], [2, 'MOTOR', 2, 2], [3, 'BEARING', 2, 4], [2, 'SCREW', 6, 6], [1, 'BASE', 1, 1], [2, 'SCREW', 4, 4]]

// 逆展開: BEARING を使っている所を下から上へ。累積数は、その組立 1 つに BEARING が何個入るか
whereUsed(bom, 'BEARING').rows.map((row) => [row.level, row.code, row.qty, row.totalQty]);
// [[0, 'BEARING', 1, 1], [1, 'MOTOR', 2, 2], [2, 'HEAD', 2, 4], [3, 'FAN', 1, 4]]

// 比較: 前と後を同じ場所どうしで比べる
const after = readBom(lines.map((line) => (line.code === 'BEARING' ? { ...line, qty: 3 } : line)), {
  shape: 'parent',
  parent: 'parent',
  code: 'code',
  qty: 'qty',
});
const result = compareBom(explode(bom, 'FAN'), explode(after, 'FAN'));
result.rows.filter((row) => row.kind !== 'same').map((row) => [row.key, row.changes]);
// [['FAN/HEAD/MOTOR/BEARING', [{ field: 'qty', before: 2, after: 3 }]]]
```

始める品目は製品でなくてもかまいません。`explode(bom, 'HEAD')` なら、装置やモジュールの途中の組立が階層 0・累積数 1 になります。

同じ品番が何か所に出てきてもかまいません。行は場所(`key` = 品番を上からつないだもの)で区別します。逆展開では、同じ組立の中に何行あっても 1 行にまとめて員数を足し、まとめた行の数を `places` に入れます。

## 読めるデータの持ち方

`shape` で持ち方を名指しし、どの列に何が入っているかを渡します。列は、名前でも `(row) => row.item.no` のような関数でもかまいません。

| `shape` | データの持ち方 | 渡す列 |
| --- | --- | --- |
| `'parent'` | 親の品番の列がある表(データベースの構成マスタ)。展開済みの一覧も読みます | `parent`・`code` |
| `'id'` | 行の ID と親の行の ID がある表 | `id`・`parentId`・`code` |
| `'level'` | 階層の深さ(`2`・`..2`・`レベル2`)がある表 | `level`・`code` |
| `'path'` | 階層キー(`111_222_333`・`001002003`)や階層番号(`1.2.3`)がある表 | `path`(と `code`) |
| `'columns'` | 階層ごとに列が分かれている表 | `columns` |
| `'nested'` | 入れ子のデータ | `children`・`code` |
| `'ready'` | サーバーで決まった形にそろえた行(下) | なし |

どの持ち方でも、`qty`(員数)・`pos`(位置番号)・`replaces`(旧品番)・`hasMore`(この先に中身がある印)を足せます。員数の列が累積数しか無いときは `qtyPer: 'top'` を渡すと、親 1 つあたりに直します。

どれで読んでも同じ形になるので、前は階層キーの CSV、後は構成マスタ、のように持ち方の違うデータどうしも比べられます。

読むときに補った所や気になった所は `bom.notices` に入ります。列の名前の書き間違いなど、読めないデータは `BomReadError` を投げます。`describeBomIssue(issue)` で文(日本語・英語)になります。

## サーバーでそろえた行を渡す

サーバー側で展開までするときは、次の形の行を並び順のまま渡します。`readBom(rows, { shape: 'ready' })` は推測も補いもせず、形を確かめて、違う行があれば何行目の何が違うかを知らせます。

| 項目 | 中身 |
| --- | --- |
| `level` | 階層。一番上が 0。親のすぐ後に子が続く順に並べます |
| `code` | 品番 |
| `parent` | すぐ上の行の品番。一番上は `null` |
| `qty` | 員数(親 1 つあたり) |
| `totalQty` | 累積数(省略可)。書けば、計算した数と合うかを確かめます |
| `pos`・`replaces`・`hasMore` | 位置番号・旧品番・この先に中身がある印(省略可) |
| `data` | 品名など、アプリの項目(省略可) |

`explode` の行もこの形なので、サーバーでこのパッケージを使って展開し、結果の `rows` を JSON で送ることもできます。

```ts
import { readBom, type BomRowInput } from '@ishibashi0112/spreadsheet-grid-bom';

const rows: BomRowInput<{ name: string }>[] = [
  { level: 0, code: 'HEAD', parent: null, qty: 1, data: { name: 'ヘッド組立' } },
  { level: 1, code: 'MOTOR', parent: 'HEAD', qty: 2, hasMore: true, data: { name: 'モーター組立' } },
  { level: 1, code: 'SCREW', parent: 'HEAD', qty: 6, data: { name: 'ねじ' } },
];
readBom(rows, { shape: 'ready' });
```

## 要る分だけのデータで動きます

全部の階層・全部の製品を読み込む必要はありません。

- **正展開・合計・比較**: 始める品目より下の行だけで動きます。
- **途中まで渡すとき**: 中身を渡していない組立に `hasMore` の印を付けると、部品と区別します。比較では、その下を「違い」ではなく「比べていない」(`uncompared`)にします。
- **逆展開・影響する製品**: 読み込んだデータの中だけを探します。全部の製品から探すときは、データベースに問い合わせた結果を渡してください。

## 画面のテンプレート

このパッケージに画面の部品は入っていません。見せる列や並びは、会社ごとに違うからです。代わりに、表の [`@ishibashi0112/spreadsheet-grid`](https://spreadsheet-grid.dev) で作った画面を [`templates/react`](https://github.com/ishibashi0112/spreadsheet-grid/tree/main/packages/bom/templates/react) に置いています。次のコマンドで `src/bom` に写し、自由に書き換えてください(shadcn/ui を使っていないアプリでも動きます)。フォルダを手で写してもかまいません。

```sh
npx shadcn@latest add ishibashi0112/spreadsheet-grid/bom-screens
```

文字が英語の版は `bom-screens-en`([`templates/react-en`](https://github.com/ishibashi0112/spreadsheet-grid/tree/main/packages/bom/templates/react-en))です。

| ファイル | 中身 |
| --- | --- |
| `BomExplosion.tsx` | 正展開。階層のまま・部品ごとの合計、段数、台数、CSV |
| `BomWhereUsed.tsx` | 逆展開。製品までたどる・すぐ上の親だけ・製品だけ、CSV |
| `BomCompare.tsx` | 比較。左右に並べる・1 つにまとめる、違いだけ・全部、前の違い・次の違い、ほかの製品への影響、CSV |
| `part.ts` | 品名や支給の区分など、自分のデータの項目 |
| `bom.css` | 操作の欄の見た目。色はページの文字の色から作ります |

```tsx
import '@ishibashi0112/spreadsheet-grid/style.css';
import { useState } from 'react';
import type { Bom } from '@ishibashi0112/spreadsheet-grid-bom';
import { BomExplosion } from './bom/BomExplosion';
import { BomWhereUsed } from './bom/BomWhereUsed';
import type { Part } from './bom/part';

export function BomPage({ bom }: { bom: Bom<Part> }) {
  const [screen, setScreen] = useState({ name: 'explosion', code: 'FAN' });
  return screen.name === 'explosion' ? (
    <BomExplosion key={screen.code} bom={bom} code={screen.code} onOpenWhereUsed={(code) => setScreen({ name: 'whereUsed', code })} />
  ) : (
    <BomWhereUsed key={screen.code} bom={bom} code={screen.code} onOpenExplosion={(code) => setScreen({ name: 'explosion', code })} />
  );
}
```

比較の画面には、比べる 2 つを渡します。持ち方の違うデータどうしでも、別の品目どうし(製品 A と製品 B など)でもかまいません。

```tsx
import type { Bom } from '@ishibashi0112/spreadsheet-grid-bom';
import { BomCompare } from './bom/BomCompare';
import type { Part } from './bom/part';

export function ChangeReview({ now, next }: { now: Bom<Part>; next: Bom<Part> }) {
  return (
    <BomCompare
      before={{ bom: now, code: 'FAN', title: '変更前' }}
      after={{ bom: next, code: 'FAN', title: '変更後' }}
      onOpenExplosion={(code) => location.assign(`/bom/${encodeURIComponent(code)}`)}
    />
  );
}
```

列や見た目はテンプレートの中で、数え方(どこで展開を止めるかなど)は `explode` などに渡す設定で変えます。写した後は自分のコードなので、このパッケージを上げても画面は変わりません。

## そのほかの計算

```ts
import { affectedProducts, checkBom, compareBom, describeBomIssue, explode, partTotals, productsUsing, readBom, rollUp } from '@ishibashi0112/spreadsheet-grid-bom';

const before = readBom([{ up: 'FAN', no: 'MOTOR', qty: 2, price: 1200 }], { shape: 'parent', parent: 'up', code: 'no', qty: 'qty' });
const after = readBom([{ up: 'FAN', no: 'MOTOR', qty: 3, price: 1200 }], { shape: 'parent', parent: 'up', code: 'no', qty: 'qty' });

partTotals(before, 'FAN', { units: 100 }); // 100 台分の、部品ごとの合計
productsUsing(before, 'MOTOR'); // どの製品に、1 つあたり何個入るか
rollUp(before, 'FAN', (row) => row?.price); // 単価や重さの積み上げ。値の無い部品は missing に入る
checkBom(before).map((issue) => describeBomIssue(issue)); // 輪・表記ゆれ・0 以下の員数・見分けられない重なりなど

// 変わった組立を使っている、ほかの製品
affectedProducts(after, compareBom(explode(before, 'FAN'), explode(after, 'FAN')));
```

## 比較の決まり

- 上から順に親を対にし、その下の行どうしを対にします。順番は、品番と位置が同じもの、品番が同じもの、旧品番(`replaces`)でつながる後継品です。
- 後継品は「品番違い」の 1 行になります。消した行と足した行に分けたいときは `successors: false` を渡します。
- 員数は親 1 つあたりで比べます。累積数の違いも出すときは `totalQty: true` を渡します。
- 足した組立・消した組立は、その組立だけを 1 つと数えます。
- `fields` でアプリの項目(材質・仕入先など)も比べます。前と後で列が違うときは `{ before, after }` で読む所を分けます。
- `summary.distinct` は、直した所の数です。同じ組立が何か所に出てきても、同じ違いは 1 つと数えます。

比較の画面を自分で作るときは、次の 2 つが使えます。どちらも行の配列を受け取るだけで、画面には触りません。

- `changedRows(rows)`: 違いのある行と、そこまでの親だけを残します。
- `findChange(rows, key, 'next')`: 今の行の次の違いの `key` と、上から何番目かを返します。`'previous'` なら前の違いです。端まで来たら反対の端へ戻ります。

## 含まないもの

版や有効日による絞り込み、品目マスタとの結合、歩留まりや端数の丸めは、アプリの側で済ませてから渡してください。承認・図面・在庫・版の管理は扱いません。

## English

Calculations for bills of materials (BOM): multi-level **explosion**, **where-used** and **comparison**, plus part totals, cost / weight roll-up and data checks. No dependencies; runs in the browser and on Node.js 18+. Not published yet; names may change until 0.1.0. Guide and live demo: [spreadsheet-grid.dev/en/docs/bom](https://spreadsheet-grid.dev/en/docs/bom).

- `readBom(rows, { shape, ... })` reads parent-child tables, row IDs, levels, paths (`111_222_333`, `1.2.3`), one column per level, nested data, or rows already prepared on the server (`shape: 'ready'`). Every shape gives the same result, so two differently stored BOMs can be compared.
- `explode(bom, item)` starts from any item, not only a finished product. `totalQty` is the cumulative quantity.
- `whereUsed(bom, code)` and `affectedProducts` search only the data you loaded. To search every product, query your database and pass the result.
- `compareBom(before, after)` pairs rows place by place, so the same part may appear in many places. `changedRows` keeps only the differences and their parents; `findChange` moves to the next or previous one.
- No UI components inside. Copy the three screens (React, built with `@ishibashi0112/spreadsheet-grid`) into `src/bom` with `npx shadcn@latest add ishibashi0112/spreadsheet-grid/bom-screens-en` and change anything. The source is in [`templates/react-en`](https://github.com/ishibashi0112/spreadsheet-grid/tree/main/packages/bom/templates/react-en).
- Messages come in Japanese and English: `describeBomIssue(issue, 'en')`.

## License

MIT