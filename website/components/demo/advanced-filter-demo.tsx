'use client';

// 詳細フィルターのデモ(1.21.0): enableAdvancedFilter で、ツールパネルの「フィルター」のタブの組み立ての画面から
//   いくつかの列の条件を「すべて / いずれか」でつなぐ。受注の表で、「例を入れる」は applyState で
//   「地域が東京 または 金額が 300,000 以上」を入れ、チップ「詳細: …」と onFiltersChange の advancedFilter を下に出す。
import { useMemo, useRef, useState } from 'react';
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridAdvancedFilter,
  type GridColumn,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { tr, trDeep } from '@/lib/demo-text';
import { useT } from '@/lib/use-lang';
import type { Lang } from '@/lib/i18n';

type Order = {
  id: number;
  orderNo: string;
  customer: string;
  area: string;
  owner: string;
  product: string;
  qty: number;
  amount: number;
  orderedAt: string;
};

const AREAS = ['東京', '大阪', '名古屋', '福岡'];
const OWNERS = ['佐藤', '鈴木', '高橋', '田中'];
const PRODUCTS: [string, number][] = [
  ['ノート PC', 168000],
  ['モニター', 42000],
  ['キーボード', 9800],
  ['マウス', 3600],
  ['ドッキングステーション', 28000],
  ['Web カメラ', 12800],
];
const CUSTOMERS = ['青葉商事', '北斗工業', '若葉物流', '大和製作所', '旭テクノ', '光洋電機'];
const CUSTOMERS_EN: Record<string, string> = {
  青葉商事: 'Aoba Trading',
  北斗工業: 'Hokuto Industries',
  若葉物流: 'Wakaba Logistics',
  大和製作所: 'Yamato Works',
  旭テクノ: 'Asahi Techno',
  光洋電機: 'Koyo Electric',
};

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const buildRows = (lang: Lang): Order[] => {
  const rand = mulberry32(21);
  const rows = Array.from({ length: 80 }, (_, i): Order => {
    const [product, unit] = PRODUCTS[Math.floor(rand() * PRODUCTS.length)]!;
    const qty = 1 + Math.floor(rand() * 12);
    const month = 10 + Math.floor(rand() * 3);
    const day = 1 + Math.floor(rand() * 28);
    return {
      id: i + 1,
      orderNo: `SO-${String(24001 + i)}`,
      customer: CUSTOMERS[Math.floor(rand() * CUSTOMERS.length)]!,
      area: AREAS[Math.floor(rand() * AREAS.length)]!,
      owner: OWNERS[i % OWNERS.length]!,
      product,
      qty,
      amount: unit * qty,
      orderedAt: `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
  });
  return trDeep(lang, rows, CUSTOMERS_EN);
};

const columnDefs: GridColumn<Order>[] = [
  { key: 'orderNo', title: '受注番号', width: 120, pinned: 'left', filterType: 'text' },
  { key: 'customer', title: '取引先', width: 150, filterType: 'textSet' },
  { key: 'area', title: '地域', width: 100, filterType: 'set' },
  { key: 'owner', title: '担当', width: 100, filterType: 'select' },
  { key: 'product', title: '商品', width: 170, filterType: 'text' },
  { key: 'qty', title: '数量', width: 90, align: 'right', filterType: 'number', editor: { type: 'number' } },
  {
    key: 'amount',
    title: '金額',
    width: 130,
    align: 'right',
    filterType: 'numberSet',
    valueFormatter: numberFormatter(),
    editor: { type: 'number' },
  },
  { key: 'orderedAt', title: '受注日', width: 130, filterType: 'dateSet', editor: { type: 'date' } },
];

// 例: 地域が東京 または 金額が 300,000 以上(列フィルターは列どうしが「かつ」なので書けない条件)。
const exampleFilter = (lang: Lang): GridAdvancedFilter => ({
  join: 'or',
  items: [
    { columnKey: 'area', filter: { kind: 'set', values: [tr(lang, '東京')] } },
    {
      columnKey: 'amount',
      filter: {
        kind: 'numberSet',
        condition: { mode: 'comparison', operator: '>=', value: 300000 },
        set: null,
      },
    },
  ],
});

export function AdvancedFilterDemo() {
  const { lang, t } = useT();
  const grid = useRef<SpreadsheetGridHandle<Order>>(null);
  const [rows, setRows] = useState<Order[]>(() => buildRows(lang));
  const [advancedFilter, setAdvancedFilter] = useState<GridAdvancedFilter | undefined>(undefined);
  const columns = useMemo(() => trDeep(lang, columnDefs), [lang]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <button
          type="button"
          className="rounded-md border px-2 py-1 hover:bg-fd-accent"
          onClick={() => grid.current?.openAdvancedFilter()}
        >
          {t('詳細フィルターを開く(openAdvancedFilter)', 'Open the advanced filter (openAdvancedFilter)')}
        </button>
        <button
          type="button"
          className="rounded-md border px-2 py-1 hover:bg-fd-accent"
          onClick={() => grid.current?.applyState({ filters: { advancedFilter: exampleFilter(lang) } })}
        >
          {t('例を入れる(applyState)', 'Apply an example (applyState)')}
        </button>
        <button
          type="button"
          className="rounded-md border px-2 py-1 hover:bg-fd-accent"
          onClick={() => grid.current?.applyState({ filters: { advancedFilter: null } })}
        >
          {t('外す', 'Clear')}
        </button>
      </div>
      <SpreadsheetGrid
        ref={grid}
        rows={rows}
        onRowsChange={setRows}
        columns={columns}
        localeText={lang === 'en' ? localeTextEn : undefined}
        rowKeyGetter={(row) => row.id}
        height={380}
        theme="class"
        enableAdvancedFilter
        showFilterChipBar
        onFiltersChange={(filters) => setAdvancedFilter(filters.advancedFilter ?? undefined)}
      />
      <div className="text-sm text-fd-muted-foreground">
        {advancedFilter === undefined ? (
          t(
            '「詳細フィルターを開く」で、ツールパネルの「フィルター」のタブに組み立ての画面が出ます。「+ 条件」で列と条件を足し、「適用」を押すと表を絞ります。',
            'Click "Open the advanced filter" to show the builder on the Filters tab of the tool panel. Add rows with "+ Condition", then click "Apply" to filter the grid.',
          )
        ) : (
          <>
            <span>{t('状態の advancedFilter(onFiltersChange):', 'advancedFilter in the state (onFiltersChange):')}</span>
            <pre className="mt-1 max-h-40 overflow-auto rounded-md border bg-fd-muted p-2 text-xs">
              {JSON.stringify(advancedFilter, null, 2)}
            </pre>
          </>
        )}
      </div>
    </div>
  );
}