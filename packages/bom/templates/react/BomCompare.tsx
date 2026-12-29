// 比較の画面のテンプレートです。自分のアプリへ写して、自由に書き換えてください。
//   比べるのは spreadsheet-grid-bom、表は spreadsheet-grid です。ここにあるのは、列と見た目だけです。
//   品番と品名は 1 回だけ出し、員数などの項目ごとに、前と後を隣に並べます。比べる項目を足すときは、下の PAIRS に 1 行足します。
import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type GridColumnGroup, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { affectedProducts, changedRows, compareBom, explode, findChange, type Bom, type BomChangePlace, type BomCompareRow, type BomComparison, type BomRow } from '@ishibashi0112/spreadsheet-grid-bom';
import type { Part } from './part';
import './bom.css';

type Side = {
  bom: Bom<Part>;
  /** 比べる品番。製品でも、途中の組立でもかまいません。 */
  code: string;
};
type Props = {
  before: Side;
  after: Side;
  /** 「ほかの製品」を押したとき。正展開の画面へ移るのに使います。 */
  onOpenExplosion: (code: string) => void;
};
type Row = BomCompareRow<Part>;

/** 品番・員数・位置のほかに比べる項目。足したら、下の LABELS に名前も書きます。 */
const FIELDS = { supply: 'supply' } as const;
const LABELS: Record<string, string> = { code: '品番', qty: '員数', pos: '位置', supply: '支給' };
const digits = new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 6 });
const show = (value: unknown) => (typeof value === 'number' ? digits.format(value) : String(value ?? ''));

// ---- 列(ここを自分の会社の型に書き換えます)----
/** 前と後を隣に並べる項目。`field` は、上の FIELDS に書いた名前か、`qty`(員数)・`totalQty`(累積数)です。 */
const PAIRS: { field: string; title: string; width: number; align?: 'right'; read: (row: BomRow<Part>) => string | number | undefined }[] = [
  { field: 'qty', title: '員数', width: 60, align: 'right', read: (row) => row.qty },
  { field: 'totalQty', title: '累積数', width: 60, align: 'right', read: (row) => row.totalQty },
  { field: 'supply', title: '支給', width: 68, read: (row) => row.data?.supply },
];
const SIDES = [
  { from: 'before', title: '前', className: 'bom-was' },
  { from: 'after', title: '後', className: 'bom-is' },
] as const;
const hasColumn = (field: string) => PAIRS.some((pair) => pair.field === field);
/** 色を付ける行か。足した行と消した行は、すべての項目に付けます。 */
const isColored = (row: Row, field: string) => row.kind === 'added' || row.kind === 'removed' || row.changes.some((change) => change.field === field);

/** 前と後で違えば「P330 → P331」。片方にしか無い行は、ある方だけを出します。 */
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
  once('code', '品番', 200, (row) => row.code, { pinned: 'left' }),
  once('name', '品名', 200, (row) => row.data?.name, { flex: 1, minWidth: 130 }),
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
    title: '違い',
    width: 130,
    // 列に無い項目(位置など)の違いは、ここに「位置 C1 → C2」と出します。
    getValue: (row) =>
      [
        row.kind === 'added' ? '追加' : row.kind === 'removed' ? '削除' : row.changes.map(({ field, before, after }) => (field === 'code' || hasColumn(field) ? LABELS[field] : `${LABELS[field] ?? field} ${show(before) || 'なし'} → ${show(after) || 'なし'}`)).join('・'),
        row.changesBelow > 0 && `下に ${row.changesBelow.toLocaleString()} 件`,
        row.uncompared && '中身は比べていません',
      ]
        .filter(Boolean)
        .join('、'),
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
    // 違う値のセルを選びます(列の無い項目は「違い」の列)。
    const field = rows.find((row) => row.key === found.key)?.changes[0]?.field ?? 'code';
    gridRef.current?.revealRow(found.key, { columnKey: field === 'code' ? 'code' : hasColumn(field) ? `${field}.after` : 'difference' });
  };

  return (
    <section className="bom-screen">
      <div className="bom-bar">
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
        <button type="button" onClick={() => gridRef.current?.downloadCsv(`${after.code}-比較.csv`, { includeColumnGroups: true })}>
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
        columns={COLUMNS}
        columnGroups={GROUPS}
        rowKeyGetter={(row) => row.key}
        treeData={{ getParentKey: (row) => row.parentKey, column: 'code' }}
        activeCellFollows="row"
        onActiveCellChange={(cell) => setActiveKey(cell?.row.key)}
        showTopBar={false}
        rowHeaderWidth={44}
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