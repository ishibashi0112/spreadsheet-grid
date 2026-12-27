// 逆展開の画面のテンプレートです。自分のアプリへ写して、自由に書き換えてください。
//   探すのは、読み込んだデータの中だけです。全製品から探すときは、データベースに問い合わせた結果を渡します。
import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, numberFormatter, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { productsUsing, whereUsed, type Bom, type BomRow, type BomTotal } from '@ishibashi0112/spreadsheet-grid-bom';
import type { Part } from './part';
import './bom.css';

type Props = {
  bom: Bom<Part>;
  /** 探す品番。部品でも、組立でもかまいません。 */
  code: string;
  /** 「開く」を押したとき。正展開の画面へ移るのに使います。 */
  onOpenExplosion: (code: string) => void;
};
type View = 'all' | 'parents' | 'products';

const VIEWS: [View, string][] = [
  ['all', '製品までたどる'],
  ['parents', 'すぐ上の親だけ'],
  ['products', '製品だけ'],
];
const number = numberFormatter({ maximumFractionDigits: 6 });

export function BomWhereUsed({ bom, code, onOpenExplosion }: Props) {
  const [view, setView] = useState<View>('all');
  const treeRef = useRef<SpreadsheetGridHandle<BomRow<Part>>>(null);
  const productsRef = useRef<SpreadsheetGridHandle<BomTotal<Part>>>(null);

  const listing = useMemo(() => whereUsed(bom, code, { depth: view === 'parents' ? 1 : undefined }), [bom, code, view]);
  const products = useMemo(() => productsUsing(bom, code), [bom, code]);

  // ---- 列(ここを自分の会社の型に書き換えます)----
  const treeColumns = useMemo<GridColumn<BomRow<Part>>[]>(
    () => [
      { key: 'code', title: '品番', width: 190, pinned: 'left' },
      { key: 'name', title: '品名', width: 200, flex: 1, minWidth: 160, getValue: (row) => row.data?.name, renderCell: ({ row }) => <Name row={row} /> },
      { key: 'level', title: '階層', width: 64, align: 'right' },
      { key: 'qty', title: '員数', width: 72, align: 'right', valueFormatter: number },
      { key: 'totalQty', title: '累積数', width: 84, align: 'right', valueFormatter: number },
      { key: 'kind', title: '種類', width: 96, getValue: (row) => (row.level === 0 ? '探す品目' : bom.items.get(row.id)?.isProduct ? '製品' : '組立') },
      explosionColumn(onOpenExplosion),
    ],
    [bom, onOpenExplosion],
  );
  const productColumns = useMemo<GridColumn<BomTotal<Part>>[]>(
    () => [
      { key: 'code', title: '製品の品番', width: 120, pinned: 'left' },
      { key: 'name', title: '品名', width: 200, flex: 1, minWidth: 160, getValue: (row) => row.data?.name },
      { key: 'totalQty', title: '1 台に入る数', width: 120, align: 'right', valueFormatter: number },
      { key: 'places', title: '使っている所', width: 120, align: 'right', valueFormatter: ({ value }) => `${String(value)} か所` },
      explosionColumn(onOpenExplosion),
    ],
    [onOpenExplosion],
  );

  return (
    <section className="bom-screen">
      <div className="bom-bar">
        <fieldset className="bom-seg">
          <legend>たどり方</legend>
          {VIEWS.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}>
              {label}
            </button>
          ))}
        </fieldset>
        <button type="button" onClick={() => (view === 'products' ? productsRef : treeRef).current?.downloadCsv(`${code}-逆展開.csv`)}>
          CSV で保存
        </button>
      </div>

      <p className="bom-note">
        {products.rows.length} 製品で使っています。
        {view !== 'products' && `累積数は、その行の品目 1 つに ${code} が何個入るかです。`}
      </p>
      {listing.truncated && <p className="bom-warning">行が多いので途中で止めました。「すぐ上の親だけ」か「製品だけ」で見てください。</p>}
      {products.uncounted.length > 0 && <p className="bom-warning">親子が輪になっている品番があり、数えられない製品があります: {products.uncounted.join('、')}</p>}

      {view === 'products' ? (
        <SpreadsheetGrid
          ref={productsRef}
          rows={products.rows}
          columns={productColumns}
          rowKeyGetter={(row) => row.id}
          readOnly
          find
          theme="class"
          height={480}
          noRowsText={`${code} を使っている製品は、読み込んだデータにありません`}
        />
      ) : (
        <SpreadsheetGrid
          ref={treeRef}
          rows={listing.rows}
          columns={treeColumns}
          rowKeyGetter={(row) => row.key}
          treeData={{ getParentKey: (row) => row.parentKey, column: 'code' }}
          readOnly
          find
          theme="class"
          height={480}
          noRowsText={`${code} は、読み込んだデータにありません`}
        />
      )}
    </section>
  );
}

function Name({ row }: { row: BomRow<Part> }) {
  return (
    <span>
      {row.data?.name}
      {row.hasMore && <small className="bom-more">続きあり</small>}
      {row.loop && <small className="bom-bad">親子が輪になっています</small>}
    </span>
  );
}

/** 押すと、その品目の正展開へ移る列。 */
const explosionColumn = <Row extends { code: string }>(onOpen: (code: string) => void): GridColumn<Row> => ({
  key: 'open',
  title: '構成',
  width: 72,
  exportable: false,
  getValue: () => null,
  renderCell: ({ row }) => (
    <button type="button" className="bom-link" aria-label={`${row.code} の構成を開く`} onClick={() => onOpen(row.code)}>
      開く
    </button>
  ),
});