// A template for the where-used screen. Copy it into your app and change anything you like.
//   It searches only the data you loaded. To search every product, query your database and pass the result.
import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, numberFormatter, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { productsUsing, whereUsed, type Bom, type BomRow, type BomTotal } from '@ishibashi0112/spreadsheet-grid-bom';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import type { Part } from './part';
import './bom.css';

type Props = {
  bom: Bom<Part>;
  /** The item to look for. A part or an assembly. */
  code: string;
  /** Called when "Open" is clicked. Use it to move to the explosion screen. */
  onOpenExplosion: (code: string) => void;
};
type View = 'all' | 'parents' | 'products';

const VIEWS: [View, string][] = [
  ['all', 'Up to products'],
  ['parents', 'Direct parents'],
  ['products', 'Products only'],
];
const number = numberFormatter({ maximumFractionDigits: 6 });

export function BomWhereUsed({ bom, code, onOpenExplosion }: Props) {
  const [view, setView] = useState<View>('all');
  const treeRef = useRef<SpreadsheetGridHandle<BomRow<Part>>>(null);
  const productsRef = useRef<SpreadsheetGridHandle<BomTotal<Part>>>(null);

  const listing = useMemo(() => whereUsed(bom, code, { depth: view === 'parents' ? 1 : undefined }), [bom, code, view]);
  const products = useMemo(() => productsUsing(bom, code), [bom, code]);

  // ---- Columns (change these to the form your company uses) ----
  const treeColumns = useMemo<GridColumn<BomRow<Part>>[]>(
    () => [
      { key: 'code', title: 'Part no.', width: 190, pinned: 'left' },
      { key: 'name', title: 'Name', width: 200, flex: 1, minWidth: 160, getValue: (row) => row.data?.name, renderCell: ({ row }) => <Name row={row} /> },
      { key: 'level', title: 'Level', width: 64, align: 'right' },
      { key: 'qty', title: 'Qty', width: 72, align: 'right', valueFormatter: number },
      { key: 'totalQty', title: 'Total qty', width: 84, align: 'right', valueFormatter: number },
      { key: 'kind', title: 'Kind', width: 96, getValue: (row) => (row.level === 0 ? 'Searched' : bom.items.get(row.id)?.isProduct ? 'Product' : 'Assembly') },
      explosionColumn(onOpenExplosion),
    ],
    [bom, onOpenExplosion],
  );
  const productColumns = useMemo<GridColumn<BomTotal<Part>>[]>(
    () => [
      { key: 'code', title: 'Product', width: 120, pinned: 'left' },
      { key: 'name', title: 'Name', width: 200, flex: 1, minWidth: 160, getValue: (row) => row.data?.name },
      { key: 'totalQty', title: 'Qty per unit', width: 120, align: 'right', valueFormatter: number },
      { key: 'places', title: 'Places', width: 120, align: 'right', valueFormatter: ({ value }) => `${String(value)}` },
      explosionColumn(onOpenExplosion),
    ],
    [onOpenExplosion],
  );

  return (
    <section className="bom-screen">
      <div className="bom-bar">
        <fieldset className="bom-seg">
          <legend>Show</legend>
          {VIEWS.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}>
              {label}
            </button>
          ))}
        </fieldset>
        <button type="button" onClick={() => (view === 'products' ? productsRef : treeRef).current?.downloadCsv(`${code}-where-used.csv`)}>
          Save as CSV
        </button>
      </div>

      <p className="bom-note">
        Products that use it: {products.rows.length}.
        {view !== 'products' && ` Total qty is how many ${code} go into one unit of that row.`}
      </p>
      {listing.truncated && <p className="bom-warning">Stopped early because there are too many rows. Try "Direct parents" or "Products only".</p>}
      {products.uncounted.length > 0 && <p className="bom-warning">Some items contain themselves, so these products could not be counted: {products.uncounted.join(', ')}</p>}

      {view === 'products' ? (
        <SpreadsheetGrid
          ref={productsRef}
          rows={products.rows}
          columns={productColumns}
          rowKeyGetter={(row) => row.id}
          readOnly
          find
          localeText={localeTextEn}
          theme="class"
          height={480}
          noRowsText={`No product in the loaded data uses ${code}`}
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
          localeText={localeTextEn}
          theme="class"
          height={480}
          noRowsText={`${code} is not in the loaded data`}
        />
      )}
    </section>
  );
}

function Name({ row }: { row: BomRow<Part> }) {
  return (
    <span>
      {row.data?.name}
      {row.hasMore && <small className="bom-more">more below</small>}
      {row.loop && <small className="bom-bad">contains itself</small>}
    </span>
  );
}

/** A column that opens the explosion of the item. */
const explosionColumn = <Row extends { code: string }>(onOpen: (code: string) => void): GridColumn<Row> => ({
  key: 'open',
  title: 'Contents',
  width: 72,
  exportable: false,
  getValue: () => null,
  renderCell: ({ row }) => (
    <button type="button" className="bom-link" aria-label={`Open the contents of ${row.code}`} onClick={() => onOpen(row.code)}>
      Open
    </button>
  ),
});