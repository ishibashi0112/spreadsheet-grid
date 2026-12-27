// A template for the explosion screen. Copy it into your app and change anything you like.
//   spreadsheet-grid-bom does the counting and spreadsheet-grid draws the table. Only the columns and the look live here.
import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, numberFormatter, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { explode, partTotals, productsUsing, type Bom, type BomRow, type BomTotal } from '@ishibashi0112/spreadsheet-grid-bom';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import type { Part } from './part';
import './bom.css';

type Props = {
  bom: Bom<Part>;
  /** The item to start from. A finished product or any assembly below it. */
  code: string;
  /** Called from the "Used in" column. Use it to move to the where-used screen. */
  onOpenWhereUsed: (code: string) => void;
};

const number = numberFormatter({ maximumFractionDigits: 6 });

export function BomExplosion({ bom, code, onOpenWhereUsed }: Props) {
  const [view, setView] = useState<'tree' | 'totals'>('tree');
  const [depth, setDepth] = useState(0); // 0 = all the way down
  const [unitsText, setUnitsText] = useState('1'); // kept as text so the box can be empty while typing
  const units = Math.max(1, Number(unitsText) || 1);
  const treeRef = useRef<SpreadsheetGridHandle<BomRow<Part>>>(null);
  const totalsRef = useRef<SpreadsheetGridHandle<BomTotal<Part>>>(null);

  const listing = useMemo(() => explode(bom, code, { units, depth: depth || undefined }), [bom, code, units, depth]);
  const totals = useMemo(() => partTotals(bom, code, { units }), [bom, code, units]);

  // ---- Columns (change these to the form your company uses) ----
  const perUnits = units === 1 ? '' : ` (${units.toLocaleString()} units)`;
  const treeColumns = useMemo<GridColumn<BomRow<Part>>[]>(
    () => [
      { key: 'code', title: 'Part no.', width: 190, pinned: 'left' },
      { key: 'name', title: 'Name', width: 200, flex: 1, minWidth: 160, getValue: (row) => row.data?.name, renderCell: ({ row }) => <Name row={row} /> },
      { key: 'level', title: 'Level', width: 64, align: 'right' },
      { key: 'qty', title: 'Qty', width: 72, align: 'right', valueFormatter: number },
      { key: 'totalQty', title: `Total qty${perUnits}`, width: perUnits ? 160 : 84, align: 'right', valueFormatter: number },
      { key: 'pos', title: 'Position', width: 72 },
      { key: 'supply', title: 'Supply', width: 72, getValue: (row) => row.data?.supply },
      whereUsedColumn(bom, onOpenWhereUsed),
    ],
    [bom, onOpenWhereUsed, perUnits],
  );
  const totalsColumns = useMemo<GridColumn<BomTotal<Part>>[]>(
    () => [
      { key: 'code', title: 'Part no.', width: 120, pinned: 'left' },
      { key: 'name', title: 'Name', width: 200, flex: 1, minWidth: 160, getValue: (row) => row.data?.name },
      { key: 'totalQty', title: `Needed${perUnits}`, width: perUnits ? 160 : 100, align: 'right', valueFormatter: number },
      { key: 'places', title: 'Places', width: 104, align: 'right', valueFormatter: ({ value }) => `${String(value)}` },
      whereUsedColumn(bom, onOpenWhereUsed),
    ],
    [bom, onOpenWhereUsed, perUnits],
  );

  return (
    <section className="bom-screen">
      <div className="bom-bar">
        <fieldset className="bom-seg">
          <legend>View</legend>
          <button type="button" aria-pressed={view === 'tree'} onClick={() => setView('tree')}>
            By level
          </button>
          <button type="button" aria-pressed={view === 'totals'} onClick={() => setView('totals')}>
            Totals by part
          </button>
        </fieldset>
        {view === 'tree' && (
          <label>
            Levels
            <select value={depth} onChange={(event) => setDepth(Number(event.target.value))}>
              <option value={0}>All</option>
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value} down
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Units
          <input type="number" min={1} value={unitsText} onChange={(event) => setUnitsText(event.target.value)} onBlur={() => setUnitsText(String(units))} />
        </label>
        <button
          type="button"
          onClick={() => (view === 'tree' ? treeRef : totalsRef).current?.downloadCsv(`${code}-${view === 'tree' ? 'explosion' : 'totals'}.csv`)}
        >
          Save as CSV
        </button>
      </div>

      {listing.truncated && <p className="bom-warning">Stopped early because there are too many rows. Limit the levels, or open an assembly further down.</p>}
      {totals.uncounted.length > 0 && <p className="bom-warning">Some items contain themselves, so the totals are incomplete: {totals.uncounted.join(', ')}</p>}

      {view === 'tree' ? (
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
      ) : (
        <SpreadsheetGrid
          ref={totalsRef}
          rows={totals.rows}
          columns={totalsColumns}
          rowKeyGetter={(row) => row.id}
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

/** How many products use the item. Click to open where-used. Shared by both tables. */
function whereUsedColumn<Row extends { code: string }>(bom: Bom<Part>, onOpen: (code: string) => void): GridColumn<Row> {
  const counts = new Map<string, number>();
  const countOf = (code: string) => {
    const count = counts.get(code) ?? productsUsing(bom, code).rows.length;
    counts.set(code, count);
    return count;
  };
  return {
    key: 'usedIn',
    title: 'Used in',
    width: 128,
    getValue: (row) => countOf(row.code),
    renderCell: ({ row }) =>
      countOf(row.code) > 0 && (
        <button type="button" className="bom-link" aria-label={`See where ${row.code} is used`} onClick={() => onOpen(row.code)}>
          {countOf(row.code)} prod.
        </button>
      ),
  };
}