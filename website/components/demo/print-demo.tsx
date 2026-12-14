'use client';

// 印刷のデモ(1.21.0): ハンドルの print() で表を印刷用の表にしてブラウザの印刷の画面を開く(PDF は送り先の「PDF に保存」)。
//   在庫の表(列のグループ・合計行・条件付き書式つき)で、範囲・紙の向き・要約の行を選んで印刷し、結果の status を下に出す。
//   printShortcut を入れると、表の中の Ctrl+P(Mac は ⌘P)も表の印刷になる。
import { useMemo, useRef, useState } from 'react';
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type GridColumnGroup,
  type GridPrintResult,
  type GridPrintScope,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { trDeep } from '@/lib/demo-text';
import { useT } from '@/lib/use-lang';
import type { Lang } from '@/lib/i18n';

type Stock = {
  id: number;
  code: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  value: number;
  status: string;
};

const ITEMS: [string, string, string, number][] = [
  ['BT', '六角ボルト', '締結部品', 18],
  ['NT', 'ナット', '締結部品', 6],
  ['BR', 'ベアリング', '機械部品', 1280],
  ['SP', 'スプロケット', '機械部品', 3600],
  ['RY', 'リレー', '電子部品', 980],
  ['PS', '電源ユニット', '電子部品', 18500],
  ['TB', '端子台', '電材', 640],
  ['CB', 'ケーブル', '電材', 320],
  ['BX', '梱包箱', '梱包材', 85],
];
const STATUSES = ['販売中', '販売中', '在庫僅少', '入荷待ち'];

const buildRows = (lang: Lang): Stock[] => {
  const rows = Array.from({ length: 36 }, (_, i): Stock => {
    const [prefix, name, category, basePrice] = ITEMS[i % ITEMS.length]!;
    const price = Math.round(basePrice * (1 + (i % 4) * 0.25));
    const stock = (i * 37) % 420;
    return {
      id: i + 1,
      code: `${prefix}-${String(1000 + i * 7).padStart(4, '0')}`,
      name,
      category,
      price,
      stock,
      value: price * stock,
      status: STATUSES[(i * 5) % STATUSES.length]!,
    };
  });
  return trDeep(lang, rows);
};

const yen = numberFormatter();

const columnDefs: GridColumn<Stock>[] = [
  { key: 'code', title: '品番', width: 110, filterType: 'text' },
  { key: 'name', title: '品名', width: 150, filterType: 'text' },
  { key: 'category', title: 'カテゴリ', width: 110, filterType: 'set' },
  { key: 'price', title: '単価', width: 100, align: 'right', valueFormatter: yen, aggFunc: 'avg' },
  {
    key: 'stock',
    title: '在庫数',
    width: 110,
    align: 'right',
    aggFunc: 'sum',
    conditionalFormat: { colorScale: {} },
  },
  { key: 'value', title: '在庫金額', width: 130, align: 'right', valueFormatter: yen, aggFunc: 'sum' },
  { key: 'status', title: '状態', width: 110, filterType: 'set' },
];

const columnGroupDefs: GridColumnGroup[] = [
  { key: 'item', title: '品目', children: ['code', 'name', 'category'] },
  { key: 'stock', title: '在庫', children: ['price', 'stock', 'value'] },
];

export function PrintDemo() {
  const { lang, t } = useT();
  const grid = useRef<SpreadsheetGridHandle<Stock>>(null);
  const [rows, setRows] = useState<Stock[]>(() => buildRows(lang));
  const [scope, setScope] = useState<GridPrintScope>('view');
  const [landscape, setLandscape] = useState(false);
  const [summary, setSummary] = useState(true);
  const [shortcut, setShortcut] = useState(true);
  const [result, setResult] = useState<GridPrintResult | null>(null);
  const columns = useMemo(() => trDeep(lang, columnDefs), [lang]);
  const columnGroups = useMemo(
    () =>
      columnGroupDefs.map((group) => ({
        ...group,
        title: lang === 'en' ? (group.key === 'item' ? 'Item' : 'Stock') : group.title,
      })),
    [lang],
  );

  const print = async () => {
    const next = await grid.current?.print({
      scope,
      title: t('在庫一覧', 'Stock list'),
      summary,
      orientation: landscape ? 'landscape' : 'portrait',
    });
    if (next) setResult(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <button type="button" className="rounded-md border px-2 py-1 hover:bg-fd-accent" onClick={() => void print()}>
          {t('印刷する(print)', 'Print (print)')}
        </button>
        <label className="flex items-center gap-1">
          {t('範囲', 'Scope')}
          <select
            className="rounded-md border bg-fd-background px-1 py-0.5"
            value={scope}
            onChange={(event) => setScope(event.target.value as GridPrintScope)}
          >
            <option value="view">{t('絞り込みの後のすべて(view)', 'All filtered rows (view)')}</option>
            <option value="selection">{t('選んだ範囲(selection)', 'Selection (selection)')}</option>
          </select>
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={landscape} onChange={(event) => setLandscape(event.target.checked)} />
          {t('横向き', 'Landscape')}
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={summary} onChange={(event) => setSummary(event.target.checked)} />
          {t('要約の行', 'Summary line')}
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={shortcut} onChange={(event) => setShortcut(event.target.checked)} />
          {t('表の中の Ctrl+P(printShortcut)', 'Ctrl+P inside the grid (printShortcut)')}
        </label>
      </div>
      <SpreadsheetGrid
        ref={grid}
        rows={rows}
        onRowsChange={setRows}
        columns={columns}
        columnGroups={columnGroups}
        localeText={lang === 'en' ? localeTextEn : undefined}
        rowKeyGetter={(row) => row.id}
        height={360}
        theme="class"
        totalRow
        printShortcut={shortcut}
      />
      <div className="text-sm text-fd-muted-foreground">
        {result === null
          ? t(
              '「印刷する」でブラウザの印刷の画面が開きます。PDF にするときは送り先で「PDF に保存」を選びます。列の見出しは各ページの上に繰り返します。',
              'Click "Print" to open the browser print dialog. To make a PDF, choose "Save as PDF" as the destination. Column headers repeat at the top of each page.',
            )
          : `print() → { status: '${result.status}', rowCount: ${result.rowCount} }`}
      </div>
    </div>
  );
}