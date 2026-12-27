// 正展開の画面のテンプレートです。自分のアプリへ写して、自由に書き換えてください。
//   数えるのは spreadsheet-grid-bom、表は spreadsheet-grid です。ここにあるのは、列と見た目だけです。
import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, numberFormatter, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { explode, partTotals, productsUsing, type Bom, type BomRow, type BomTotal } from '@ishibashi0112/spreadsheet-grid-bom';
import type { Part } from './part';
import './bom.css';

type Props = {
  bom: Bom<Part>;
  /** 展開を始める品番。製品でも、途中の組立でもかまいません。 */
  code: string;
  /** 「使われている所」を押したとき。逆展開の画面へ移るのに使います。 */
  onOpenWhereUsed: (code: string) => void;
};

const number = numberFormatter({ maximumFractionDigits: 6 });

export function BomExplosion({ bom, code, onOpenWhereUsed }: Props) {
  const [view, setView] = useState<'tree' | 'totals'>('tree');
  const [depth, setDepth] = useState(0); // 0 は一番下まで
  const [unitsText, setUnitsText] = useState('1'); // 打つ途中の空欄も残せるように、文字のまま持つ
  const units = Math.max(1, Number(unitsText) || 1);
  const treeRef = useRef<SpreadsheetGridHandle<BomRow<Part>>>(null);
  const totalsRef = useRef<SpreadsheetGridHandle<BomTotal<Part>>>(null);

  const listing = useMemo(() => explode(bom, code, { units, depth: depth || undefined }), [bom, code, units, depth]);
  const totals = useMemo(() => partTotals(bom, code, { units }), [bom, code, units]);

  // ---- 列(ここを自分の会社の型に書き換えます)----
  const perUnits = units === 1 ? '' : `(${units.toLocaleString()} 台分)`;
  const treeColumns = useMemo<GridColumn<BomRow<Part>>[]>(
    () => [
      { key: 'code', title: '品番', width: 190, pinned: 'left' },
      { key: 'name', title: '品名', width: 200, flex: 1, minWidth: 160, getValue: (row) => row.data?.name, renderCell: ({ row }) => <Name row={row} /> },
      { key: 'level', title: '階層', width: 64, align: 'right' },
      { key: 'qty', title: '員数', width: 72, align: 'right', valueFormatter: number },
      { key: 'totalQty', title: `累積数${perUnits}`, width: perUnits ? 160 : 84, align: 'right', valueFormatter: number },
      { key: 'pos', title: '位置', width: 72 },
      { key: 'supply', title: '支給', width: 72, getValue: (row) => row.data?.supply },
      whereUsedColumn(bom, onOpenWhereUsed),
    ],
    [bom, onOpenWhereUsed, perUnits],
  );
  const totalsColumns = useMemo<GridColumn<BomTotal<Part>>[]>(
    () => [
      { key: 'code', title: '品番', width: 120, pinned: 'left' },
      { key: 'name', title: '品名', width: 200, flex: 1, minWidth: 160, getValue: (row) => row.data?.name },
      { key: 'totalQty', title: `必要数${perUnits}`, width: perUnits ? 160 : 100, align: 'right', valueFormatter: number },
      { key: 'places', title: '出てくる所', width: 104, align: 'right', valueFormatter: ({ value }) => `${String(value)} か所` },
      whereUsedColumn(bom, onOpenWhereUsed),
    ],
    [bom, onOpenWhereUsed, perUnits],
  );

  return (
    <section className="bom-screen">
      <div className="bom-bar">
        <fieldset className="bom-seg">
          <legend>見方</legend>
          <button type="button" aria-pressed={view === 'tree'} onClick={() => setView('tree')}>
            階層のまま
          </button>
          <button type="button" aria-pressed={view === 'totals'} onClick={() => setView('totals')}>
            部品ごとの合計
          </button>
        </fieldset>
        {view === 'tree' && (
          <label>
            段数
            <select value={depth} onChange={(event) => setDepth(Number(event.target.value))}>
              <option value={0}>一番下まで</option>
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value} 段下まで
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          台数
          <input type="number" min={1} value={unitsText} onChange={(event) => setUnitsText(event.target.value)} onBlur={() => setUnitsText(String(units))} />
        </label>
        <button
          type="button"
          onClick={() => (view === 'tree' ? treeRef : totalsRef).current?.downloadCsv(`${code}-${view === 'tree' ? '正展開' : '部品合計'}.csv`)}
        >
          CSV で保存
        </button>
      </div>

      {listing.truncated && <p className="bom-warning">行が多いので途中で止めました。段数を絞るか、途中の組立から開いてください。</p>}
      {totals.uncounted.length > 0 && <p className="bom-warning">親子が輪になっている品番があり、合計が足りません: {totals.uncounted.join('、')}</p>}

      {view === 'tree' ? (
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
      ) : (
        <SpreadsheetGrid
          ref={totalsRef}
          rows={totals.rows}
          columns={totalsColumns}
          rowKeyGetter={(row) => row.id}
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

/** 「3 製品」のように出し、押すと逆展開へ移る列。階層の表と合計の表の両方で使います。 */
function whereUsedColumn<Row extends { code: string }>(bom: Bom<Part>, onOpen: (code: string) => void): GridColumn<Row> {
  const counts = new Map<string, number>();
  const countOf = (code: string) => {
    const count = counts.get(code) ?? productsUsing(bom, code).rows.length;
    counts.set(code, count);
    return count;
  };
  return {
    key: 'usedIn',
    title: '使われている所',
    width: 128,
    getValue: (row) => countOf(row.code),
    renderCell: ({ row }) =>
      countOf(row.code) > 0 && (
        <button type="button" className="bom-link" aria-label={`${row.code} が使われている所を見る`} onClick={() => onOpen(row.code)}>
          {countOf(row.code)} 製品
        </button>
      ),
  };
}