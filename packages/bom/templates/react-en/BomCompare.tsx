// A template for the comparison screen. Copy it into your app and change anything you like.
//   spreadsheet-grid-bom does the comparing and spreadsheet-grid draws the table. Only the columns and the look live here.
//   Before and after share one table, so the two sides always scroll, open and close together.
//   If you only need "Side by side" or "Merged", delete the columns of the other one and the switch.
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
  /** The name shown in the heading ("Before", "Rev. B" and so on). */
  title: string;
};
type Props = {
  before: Side;
  after: Side;
  /** Called when another product is clicked. Use it to move to the explosion screen. */
  onOpenExplosion: (code: string) => void;
};
type Row = BomCompareRow<Part>;
type Read = (row: BomRow<Part>) => string | number | undefined;

/** Fields to compare besides the part number, quantity and position. Add a name to LABELS below too. */
const FIELDS = { supply: 'supply' } as const;
const LABELS: Record<string, string> = { code: 'Part no.', qty: 'Qty', pos: 'Position', supply: 'Supply' };
const digits = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
const show = (value: string | number | undefined) => (typeof value === 'number' ? digits.format(value) : (value ?? ''));

export function BomCompare({ before, after, onOpenExplosion }: Props) {
  const [view, setView] = useState<'sides' | 'merged'>('sides');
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
  const groups = useMemo<GridColumnGroup[]>(
    () => [
      { key: 'before', title: before.title, children: BEFORE.map((column) => column.key) },
      { key: 'after', title: after.title, children: AFTER.map((column) => column.key) },
    ],
    [before.title, after.title],
  );

  const move = (direction: 'next' | 'previous') => {
    const found = findChange(rows, activeKey, direction);
    if (!found) return;
    setPlace({ ...found, of: comparison });
    setActiveKey(found.key);
    gridRef.current?.revealRow(found.key, { columnKey: 'difference' });
  };

  return (
    <section className="bom-screen">
      <div className="bom-bar">
        <fieldset className="bom-seg">
          <legend>View</legend>
          <button type="button" aria-pressed={view === 'sides'} onClick={() => setView('sides')}>
            Side by side
          </button>
          <button type="button" aria-pressed={view === 'merged'} onClick={() => setView('merged')}>
            Merged
          </button>
        </fieldset>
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
        <button type="button" onClick={() => gridRef.current?.downloadCsv(`${after.code}-compare.csv`, { includeColumnGroups: view === 'sides' })}>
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
        columns={view === 'sides' ? SIDES : MERGED}
        columnGroups={view === 'sides' ? groups : undefined}
        rowKeyGetter={(row) => row.key}
        treeData={{ getParentKey: (row) => row.parentKey, column: view === 'sides' ? 'before.code' : 'code' }}
        getRowClassName={(row) => (row.kind === 'same' ? undefined : `bom-row-${row.kind}`)}
        activeCellFollows="row"
        onActiveCellChange={(cell) => setActiveKey(cell?.row.key)}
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

// ---- Columns (change these to the form your company uses) ----
const isChanged = (row: Row, field: string) => row.changes.some((change) => change.field === field);

/** Puts the differences of the row into words, such as "Qty, 3 below". Used in both views. */
const DIFFERENCE: GridColumn<Row> = {
  key: 'difference',
  title: 'Difference',
  width: 144,
  getValue: (row) =>
    [
      row.kind === 'added' ? 'Added' : row.kind === 'removed' ? 'Removed' : row.changes.map(({ field }) => LABELS[field] ?? field).join(' / '),
      row.changesBelow > 0 && `${row.changesBelow.toLocaleString()} below`,
      row.uncompared && 'contents not compared',
    ]
      .filter(Boolean)
      .join(', '),
  cellClassName: ({ row }) => (row.kind === 'same' ? 'bom-soft' : 'bom-kind'),
};

// Side by side
const side = (from: 'before' | 'after', field: string, title: string, width: number, read: Read, more?: Partial<GridColumn<Row>>): GridColumn<Row> => ({
  key: `${from}.${field}`,
  title,
  width,
  getValue: (row) => row[from] && read(row[from]),
  valueFormatter: ({ value }) => show(value as string | number | undefined),
  cellClassName: ({ row }) => (!row[from] ? 'bom-none' : isChanged(row, field) ? 'bom-changed' : undefined),
  ...more,
});
const sideColumns = (from: 'before' | 'after'): GridColumn<Row>[] => [
  side(from, 'code', 'Part no.', 150, (row) => row.code, from === 'after' ? { renderCell: AfterCode } : undefined),
  side(from, 'name', 'Name', 130, (row) => row.data?.name, { flex: 1, minWidth: 120 }),
  side(from, 'qty', 'Qty', 52, (row) => row.qty, { align: 'right' }),
  side(from, 'totalQty', 'Total', 64, (row) => row.totalQty, { align: 'right' }),
  side(from, 'pos', 'Pos.', 50, (row) => row.pos),
  side(from, 'supply', 'Supply', 84, (row) => row.data?.supply),
];
const BEFORE = sideColumns('before');
const AFTER = sideColumns('after');
const SIDES = [...BEFORE, DIFFERENCE, ...AFTER];

/** The part number on the right. The grid indents only the left column, so the right one draws its own (same open / close state). */
function AfterCode({ row, tree }: Parameters<NonNullable<GridColumn<Row>['renderCell']>>[0]) {
  return (
    <span className="bom-tree" style={{ paddingLeft: `calc(var(--ssg-tree-indent) * ${row.level})` }}>
      {tree?.hasChildren && row.after ? (
        <button type="button" tabIndex={-1} aria-label={`${row.after.code}: ${tree.open ? 'collapse' : 'expand'}`} onClick={() => tree.setOpen(!tree.open)}>
          {tree.open ? '▾' : '▸'}
        </button>
      ) : (
        <i />
      )}
      {row.after?.code}
    </span>
  );
}

// Merged (differences read "2 → 3")
const both = (field: string, title: string, width: number, read: Read, more?: Partial<GridColumn<Row>>): GridColumn<Row> => {
  const texts = (row: Row) => {
    const [was, is] = [row.before, row.after].map((from) => from && show(read(from)));
    return was !== undefined && is !== undefined && was !== is ? { was: was || 'none', is: is || 'none' } : { is: is ?? was };
  };
  return {
    key: field,
    title,
    width,
    getValue: (row) => {
      const { was, is } = texts(row);
      return was === undefined ? is : `${was} → ${is}`;
    },
    renderCell: ({ row }) => {
      const { was, is } = texts(row);
      return (
        <span>
          {was !== undefined && (
            <>
              <del>{was}</del> →{' '}
            </>
          )}
          {is}
        </span>
      );
    },
    cellClassName: ({ row }) => (isChanged(row, field) ? 'bom-changed' : undefined),
    ...more,
  };
};
const MERGED: GridColumn<Row>[] = [
  both('code', 'Part no.', 230, (row) => row.code, { pinned: 'left' }),
  both('name', 'Name', 220, (row) => row.data?.name, { flex: 1, minWidth: 180 }),
  DIFFERENCE,
  { key: 'level', title: 'Level', width: 60, align: 'right' },
  both('qty', 'Qty', 90, (row) => row.qty, { align: 'right' }),
  both('totalQty', 'Total qty', 100, (row) => row.totalQty, { align: 'right' }),
  both('pos', 'Position', 80, (row) => row.pos),
  both('supply', 'Supply', 110, (row) => row.data?.supply),
];