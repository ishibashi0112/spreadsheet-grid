// 比較の画面のテンプレートです。自分のアプリへ写して、自由に書き換えてください。
//   比べるのは spreadsheet-grid-bom、表は spreadsheet-grid です。ここにあるのは、列と見た目だけです。
//   前と後は 1 つの表に並べるので、左右でスクロールや開閉がずれることはありません。
//   「左右に並べる」と「1 つにまとめる」のどちらかしか使わないなら、もう一方の列と、切り替えのボタンを消してください。
import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type GridColumnGroup, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { affectedProducts, changedRows, compareBom, explode, findChange, type Bom, type BomChangePlace, type BomCompareRow, type BomComparison, type BomRow } from '@ishibashi0112/spreadsheet-grid-bom';
import type { Part } from './part';
import './bom.css';

type Side = {
  bom: Bom<Part>;
  /** 比べる品番。製品でも、途中の組立でもかまいません。 */
  code: string;
  /** 見出しに出す名前(「変更前」「改訂 B」など)。 */
  title: string;
};
type Props = {
  before: Side;
  after: Side;
  /** 「ほかの製品」を押したとき。正展開の画面へ移るのに使います。 */
  onOpenExplosion: (code: string) => void;
};
type Row = BomCompareRow<Part>;
type Read = (row: BomRow<Part>) => string | number | undefined;

/** 品番・員数・位置のほかに比べる項目。足したら、下の LABELS に名前も書きます。 */
const FIELDS = { supply: 'supply' } as const;
const LABELS: Record<string, string> = { code: '品番', qty: '員数', pos: '位置', supply: '支給' };
const digits = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 6 });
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
          <legend>見方</legend>
          <button type="button" aria-pressed={view === 'sides'} onClick={() => setView('sides')}>
            左右に並べる
          </button>
          <button type="button" aria-pressed={view === 'merged'} onClick={() => setView('merged')}>
            1 つにまとめる
          </button>
        </fieldset>
        <fieldset className="bom-seg">
          <legend>見せる行</legend>
          <button type="button" aria-pressed={onlyChanges} onClick={() => setOnlyChanges(true)}>
            違いだけ
          </button>
          <button type="button" aria-pressed={!onlyChanges} onClick={() => setOnlyChanges(false)}>
            全部
          </button>
        </fieldset>
        <div className="bom-move">
          <button type="button" disabled={total === 0} onClick={() => move('previous')}>
            前の違い
          </button>
          <button type="button" disabled={total === 0} onClick={() => move('next')}>
            次の違い
          </button>
          <output>
            {place?.of === comparison && place.key === activeKey ? place.number : '–'} / {total}
          </output>
        </div>
        <button type="button" onClick={() => gridRef.current?.downloadCsv(`${after.code}-比較.csv`, { includeColumnGroups: view === 'sides' })}>
          CSV で保存
        </button>
      </div>

      <p className="bom-note">
        {total === 0 ? (
          '違いはありません。'
        ) : (
          <>
            <b>違い {total.toLocaleString()} か所</b>(変更 {summary.changed.toLocaleString()}、追加 {summary.added.toLocaleString()}、削除 {summary.removed.toLocaleString()})。
            {summary.distinct < total && `同じ組立の中の同じ違いをまとめると ${summary.distinct.toLocaleString()} 種類です。`}
          </>
        )}
      </p>
      {comparison.truncated && <p className="bom-warning">行が多いので途中で止めました。途中の組立どうしを比べてください。</p>}
      {summary.uncompared > 0 && <p className="bom-warning">中身を読み込んでいない組立が {summary.uncompared.toLocaleString()} 件あり、その下は比べていません。</p>}
      {comparison.skippedFields.length > 0 && (
        <p className="bom-warning">片方のデータにしか無いので、比べていない項目: {comparison.skippedFields.map((field) => LABELS[field] ?? field).join('、')}</p>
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
        enableGlobalFilter={false} // 絞り込んで隠れた行へは「次の違い」で移れないので、探すのは Ctrl+F にする
        readOnly
        find
        theme="class"
        height={520}
        noRowsText="違いはありません"
      />

      {products.length > 0 && (
        <div className="bom-affected">
          <h3>この変更は、ほかの {products.length.toLocaleString()} 製品にも入ります</h3>
          <ul>
            {products.map((product) => (
              <li key={product.id}>
                <button type="button" className="bom-link" onClick={() => onOpenExplosion(product.code)}>
                  {product.code} {product.data?.name}
                </button>
                <span>変わった組立: {product.assemblies.map(nameOf).join('、')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

// ---- 列(ここを自分の会社の型に書き換えます)----
const isChanged = (row: Row, field: string) => row.changes.some((change) => change.field === field);

/** 「員数、下に 3 件」のように、その行の違いを言葉にする列。左右の境目にも、まとめた形にも置きます。 */
const DIFFERENCE: GridColumn<Row> = {
  key: 'difference',
  title: '違い',
  width: 144,
  getValue: (row) =>
    [
      row.kind === 'added' ? '追加' : row.kind === 'removed' ? '削除' : row.changes.map(({ field }) => LABELS[field] ?? field).join('・'),
      row.changesBelow > 0 && `下に ${row.changesBelow.toLocaleString()} 件`,
      row.uncompared && '中身は比べていません',
    ]
      .filter(Boolean)
      .join('、'),
  cellClassName: ({ row }) => (row.kind === 'same' ? 'bom-soft' : 'bom-kind'),
};

// 左右に並べる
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
  side(from, 'code', '品番', 150, (row) => row.code, from === 'after' ? { renderCell: AfterCode } : undefined),
  side(from, 'name', '品名', 130, (row) => row.data?.name, { flex: 1, minWidth: 120 }),
  side(from, 'qty', '員数', 52, (row) => row.qty, { align: 'right' }),
  side(from, 'totalQty', '累積数', 64, (row) => row.totalQty, { align: 'right' }),
  side(from, 'pos', '位置', 50, (row) => row.pos),
  side(from, 'supply', '支給', 84, (row) => row.data?.supply),
];
const BEFORE = sideColumns('before');
const AFTER = sideColumns('after');
const SIDES = [...BEFORE, DIFFERENCE, ...AFTER];

/** 右側の品番。字下げと開閉の印は、表が左の品番の列にだけ付けるので、右側は自分で描きます(開閉は左と同じもの)。 */
function AfterCode({ row, tree }: Parameters<NonNullable<GridColumn<Row>['renderCell']>>[0]) {
  return (
    <span className="bom-tree" style={{ paddingLeft: `calc(var(--ssg-tree-indent) * ${row.level})` }}>
      {tree?.hasChildren && row.after ? (
        <button type="button" tabIndex={-1} aria-label={`${row.after.code} を${tree.open ? '閉じる' : '開く'}`} onClick={() => tree.setOpen(!tree.open)}>
          {tree.open ? '▾' : '▸'}
        </button>
      ) : (
        <i />
      )}
      {row.after?.code}
    </span>
  );
}

// 1 つにまとめる(違う所は「2 → 3」)
const both = (field: string, title: string, width: number, read: Read, more?: Partial<GridColumn<Row>>): GridColumn<Row> => {
  const texts = (row: Row) => {
    const [was, is] = [row.before, row.after].map((from) => from && show(read(from)));
    return was !== undefined && is !== undefined && was !== is ? { was: was || 'なし', is: is || 'なし' } : { is: is ?? was };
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
  both('code', '品番', 230, (row) => row.code, { pinned: 'left' }),
  both('name', '品名', 220, (row) => row.data?.name, { flex: 1, minWidth: 180 }),
  DIFFERENCE,
  { key: 'level', title: '階層', width: 60, align: 'right' },
  both('qty', '員数', 90, (row) => row.qty, { align: 'right' }),
  both('totalQty', '累積数', 100, (row) => row.totalQty, { align: 'right' }),
  both('pos', '位置', 80, (row) => row.pos),
  both('supply', '支給', 110, (row) => row.data?.supply),
];