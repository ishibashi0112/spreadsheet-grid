// A template for the comparison screen. Copy it into your app and change anything you like.
//   spreadsheet-grid-bom does the comparing and spreadsheet-grid draws the table. Only the columns and the look live here.
//   The part number and name appear once, and each field puts before and after next to each other. To compare one more field, add a line to PAIRS below.
import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type GridColumnGroup, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { affectedProducts, changedRows, compareBom, explode, findChange, type Bom, type BomChangePlace, type BomCompareRow, type BomComparison, type BomRow } from '@ishibashi0112/spreadsheet-grid-bom';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import type { Part } from './part';
import './bom.css';

type Side = {
  bom: Bom<Part>;
  /** The item to compare. A finished product or any assembly below it. */
  code: string;
};
type Props = {
  before: Side;
  after: Side;
  /** Called when another product is clicked. Use it to move to the explosion screen. */
  onOpenExplosion: (code: string) => void;
};
type Row = BomCompareRow<Part>;

/** Fields to compare besides the part number, quantity and position. Add a name to LABELS below too. */
const FIELDS = { supply: 'supply' } as const;
const LABELS: Record<string, string> = { code: 'Part no.', qty: 'Qty', pos: 'Position', supply: 'Supply' };
const digits = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
const show = (value: unknown) => (typeof value === 'number' ? digits.format(value) : String(value ?? ''));

// ---- Columns (change these to the form your company uses) ----
/** Fields shown as a before / after pair. `field` is a name from FIELDS above, or `qty` or `totalQty`. */
const PAIRS: { field: string; title: string; width: number; align?: 'right'; read: (row: BomRow<Part>) => string | number | undefined }[] = [
  { field: 'qty', title: 'Qty', width: 60, align: 'right', read: (row) => row.qty },
  { field: 'totalQty', title: 'Total qty', width: 60, align: 'right', read: (row) => row.totalQty },
  { field: 'supply', title: 'Supply', width: 68, read: (row) => row.data?.supply },
];
const SIDES = [
  { from: 'before', title: 'Before', className: 'bom-was' },
  { from: 'after', title: 'After', className: 'bom-is' },
] as const;
const hasColumn = (field: string) => PAIRS.some((pair) => pair.field === field);
/** Whether to color the pair. Added and removed rows are colored in every field. */
const isColored = (row: Row, field: string) => row.kind === 'added' || row.kind === 'removed' || row.changes.some((change) => change.field === field);

/** Shows "P330 → P331" when before and after differ. A row that exists on one side only shows that side. */
const once = (key: string, title: string, width: number, read: (row: BomRow<Part>) => string | undefined, more: Partial<GridColumn<Row>>): GridColumn<Row> => {
  const texts = (row: Row) => [row.before && read(row.before), row.after && read(row.after)];
  return {
    key,
    title,
    width,
    getValue: (row) => [...new Set(texts(row).filter(Boolean))].join(' → '),
    renderCell: ({ row }) => {
      const [was, is] = texts(row);
      return was === is ? (
        <span>{is}</span>
      ) : (
        <span className="bom-twice">
          {was && <del>{was}</del>} {is && <ins>{is}</ins>}
        </span>
      );
    },
    ...more,
  };
};
const COLUMNS: GridColumn<Row>[] = [
  once('code', 'Part no.', 200, (row) => row.code, { pinned: 'left' }),
  once('name', 'Name', 200, (row) => row.data?.name, { flex: 1, minWidth: 130 }),
  ...PAIRS.flatMap(({ field, width, align, read }) =>
    SIDES.map(
      (side): GridColumn<Row> => ({
        key: `${field}.${side.from}`,
        title: side.title,
        width,
        align,
        getValue: (row) => row[side.from] && read(row[side.from]!),
        valueFormatter: ({ value }) => show(value),
        cellClassName: ({ row }) => (!row[side.from] ? undefined : isColored(row, field) ? side.className : 'bom-soft'),
      }),
    ),
  ),
  {
    key: 'difference',
    title: 'Difference',
    width: 130,
    // A difference in a field without its own columns, such as the position, is written here as "Position C1 → C2".
    getValue: (row) =>
      [
        row.kind === 'added' ? 'Added' : row.kind === 'removed' ? 'Removed' : row.changes.map(({ field, before, after }) => (field === 'code' || hasColumn(field) ? LABELS[field] : `${LABELS[field] ?? field} ${show(before) || 'none'} → ${show(after) || 'none'}`)).join(' / '),
        row.changesBelow > 0 && `${row.changesBelow.toLocaleString()} below`,
        row.uncompared && 'contents not compared',
      ]
        .filter(Boolean)
        .join(', '),
    cellClassName: ({ row }) => (row.kind === 'same' ? 'bom-soft' : 'bom-kind'),
  },
];
const GROUPS: GridColumnGroup[] = PAIRS.map(({ field, title }) => ({ key: field, title, children: SIDES.map(({ from }) => `${field}.${from}`) }));

export function BomCompare({ before, after, onOpenExplosion }: Props) {
  const [onlyChanges, setOnlyChanges] = useState(true);
  const [activeKey, setActiveKey] = useState<string>();
  const [place, setPlace] = useState<BomChangePlace & { of: BomComparison<Part> }>();
  const gridRef = useRef<SpreadsheetGridHandle<Row>>(null);

  const comparison = useMemo(
    () => compareBom(explode(before.bom, before.code), explode(after.bom, after.code), { fields: FIELDS }),
    [before.bom, before.code, after.bom, after.code],
  );
  const { summary } = comparison;
  const total = summary.changed + summary.added + summary.removed;
  const rows = useMemo(() => (onlyChanges ? changedRows(comparison.rows) : comparison.rows), [onlyChanges, comparison]);
  const products = useMemo(() => affectedProducts(after.bom, comparison), [after.bom, comparison]);
  const nameOf = (code: string) => `${code} ${after.bom.byCode.get(code)?.[0]?.data?.name ?? ''}`.trim();

  const move = (direction: 'next' | 'previous') => {
    const found = findChange(rows, activeKey, direction);
    if (!found) return;
    setPlace({ ...found, of: comparison });
    setActiveKey(found.key);
    // Selects the cell that differs (the Difference column when the field has no columns).
    const field = rows.find((row) => row.key === found.key)?.changes[0]?.field ?? 'code';
    gridRef.current?.revealRow(found.key, { columnKey: field === 'code' ? 'code' : hasColumn(field) ? `${field}.after` : 'difference' });
  };

  return (
    <section className="bom-screen">
      <div className="bom-bar">
        <fieldset className="bom-seg">
          <legend>Rows</legend>
          <button type="button" aria-pressed={onlyChanges} onClick={() => setOnlyChanges(true)}>
            Differences
          </button>
          <button type="button" aria-pressed={!onlyChanges} onClick={() => setOnlyChanges(false)}>
            All
          </button>
        </fieldset>
        <div className="bom-move">
          <button type="button" disabled={total === 0} onClick={() => move('previous')}>
            Previous
          </button>
          <button type="button" disabled={total === 0} onClick={() => move('next')}>
            Next
          </button>
          <output>
            {place?.of === comparison && place.key === activeKey ? place.number : '–'} / {total}
          </output>
        </div>
        <button type="button" onClick={() => gridRef.current?.downloadCsv(`${after.code}-compare.csv`, { includeColumnGroups: true })}>
          Save as CSV
        </button>
      </div>

      <p className="bom-note">
        {total === 0 ? (
          'No differences.'
        ) : (
          <>
            <b>Differences: {total.toLocaleString()}</b> (changed {summary.changed.toLocaleString()}, added {summary.added.toLocaleString()}, removed {summary.removed.toLocaleString()}).
            {summary.distinct < total && ` ${summary.distinct.toLocaleString()} when the same change in a shared assembly is counted once.`}
          </>
        )}
      </p>
      {comparison.truncated && <p className="bom-warning">Stopped early because there are too many rows. Compare two assemblies further down.</p>}
      {summary.uncompared > 0 && <p className="bom-warning">Assemblies whose contents are not loaded, so nothing below them was compared: {summary.uncompared.toLocaleString()}.</p>}
      {comparison.skippedFields.length > 0 && (
        <p className="bom-warning">Not compared because only one side has the field: {comparison.skippedFields.map((field) => LABELS[field] ?? field).join(', ')}</p>
      )}

      <SpreadsheetGrid
        ref={gridRef}
        rows={rows}
        columns={COLUMNS}
        columnGroups={GROUPS}
        rowKeyGetter={(row) => row.key}
        treeData={{ getParentKey: (row) => row.parentKey, column: 'code' }}
        activeCellFollows="row"
        onActiveCellChange={(cell) => setActiveKey(cell?.row.key)}
        showTopBar={false}
        rowHeaderWidth={44}
        enableGlobalFilter={false} // "Next" cannot move to filtered-out rows, so searching is left to Ctrl+F
        readOnly
        find
        localeText={localeTextEn}
        theme="class"
        height={520}
        noRowsText="No differences"
      />

      {products.length > 0 && (
        <div className="bom-affected">
          <h3>Other products that also get this change: {products.length.toLocaleString()}</h3>
          <ul>
            {products.map((product) => (
              <li key={product.id}>
                <button type="button" className="bom-link" onClick={() => onOpenExplosion(product.code)}>
                  {product.code} {product.data?.name}
                </button>
                <span>Changed assemblies: {product.assemblies.map(nameOf).join(', ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}