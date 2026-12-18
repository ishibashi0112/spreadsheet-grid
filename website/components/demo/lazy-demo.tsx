'use client';

// /lazy のデモ: 全部入りと同じ書き方のグリッドに、チェックした機能の prop を渡す。初めて使う機能は、そのときにグリッドが
//   機能のファイルを読み込む(届くまでは表の上の線が動き、編集を止める)。後から読んだファイルは PerformanceObserver で拾って
//   大きさ(圧縮後の転送量)と一緒に下へ並べる。一度読んだ機能はページを読み直すまで読み直さない。
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type GridColumnGroup,
} from '@ishibashi0112/spreadsheet-grid/lazy';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { trDeep } from '@/lib/demo-text';
import { useT } from '@/lib/use-lang';

type Order = {
  id: number;
  region: string;
  product: string;
  status: string;
  qty: number;
  price: number;
};

const REGIONS = ['東日本', '西日本', '九州', '北海道'];
const PRODUCTS = ['六角ボルト', 'ナイロンナット', '平座金', 'ばね座金', '止め輪', 'ベアリング'];
const STATUSES = ['受注', '出荷済', '保留'];

const ROWS: Order[] = Array.from({ length: 300 }, (_, i) => ({
  id: i + 1,
  region: REGIONS[(i * 7) % REGIONS.length],
  product: PRODUCTS[(i * 5) % PRODUCTS.length],
  status: STATUSES[(i * 7) % STATUSES.length],
  qty: (i * 37) % 500,
  price: 80 + ((i * 53) % 40) * 10,
}));

const EN_WORDS: Record<string, string> = {
  東日本: 'East',
  西日本: 'West',
  九州: 'Kyushu',
  北海道: 'Hokkaido',
  ナイロンナット: 'Nylon nut',
  ばね座金: 'Spring washer',
  止め輪: 'Retaining ring',
  受注: 'Ordered',
  出荷済: 'Shipped',
  保留: 'On hold',
  地域: 'Region',
  品名: 'Item',
  状態: 'Status',
  数量: 'Qty',
  単価: 'Unit price',
  商品: 'Product',
  在庫: 'Stock',
};

type FeatureKey =
  | 'find'
  | 'pagination'
  | 'totalRow'
  | 'conditionalFormat'
  | 'changeTracking'
  | 'fillHandle'
  | 'standardContextMenu'
  | 'columnGroups';

// 機能の一覧(キーは /lazy が読み込む機能の名前。試し方を右に出す)。
const FEATURES: { key: FeatureKey; label: string; labelEn: string; howTo: string; howToEn: string }[] = [
  { key: 'find', label: 'セル内検索', labelEn: 'Find', howTo: '表を押して Ctrl / ⌘ + F', howToEn: 'Click the grid and press Ctrl / ⌘ + F' },
  { key: 'pagination', label: 'ページ送り', labelEn: 'Pagination', howTo: '表の下にページ送り', howToEn: 'A pager below the table' },
  { key: 'totalRow', label: '合計行', labelEn: 'Total row', howTo: '表の下端に合計', howToEn: 'Totals at the bottom' },
  { key: 'conditionalFormat', label: '条件付き書式', labelEn: 'Conditional formatting', howTo: '数量の帯・状態のチップ', howToEn: 'Bars in Qty, chips in Status' },
  { key: 'changeTracking', label: '変更の追跡', labelEn: 'Change tracking', howTo: '数量を書き換えると左上に印', howToEn: 'Edit a Qty and a mark appears' },
  { key: 'fillHandle', label: 'フィルハンドル', labelEn: 'Fill handle', howTo: '選択の右下の四角を下へ引く', howToEn: 'Drag the square at the bottom right of the selection' },
  { key: 'standardContextMenu', label: '右クリックの標準の項目', labelEn: 'Standard context menu', howTo: 'セルを右クリック', howToEn: 'Right-click a cell' },
  { key: 'columnGroups', label: '列のグループ', labelEn: 'Column groups', howTo: '列見出しの上にまとめの見出し', howToEn: 'Group headers above the columns' },
];

const regionOptions = REGIONS.map((value) => ({ label: value, value }));
const statusOptions = STATUSES.map((value) => ({ label: value, value }));

const makeColumns = (conditionalFormat: boolean): GridColumn<Order>[] => [
  { key: 'id', title: 'No.', width: 70, align: 'right', readOnly: true, aggFunc: 'count' },
  { key: 'region', title: '地域', width: 100, filterType: 'set', filterOptions: regionOptions },
  { key: 'product', title: '品名', width: 150, filterType: 'text' },
  {
    key: 'status',
    title: '状態',
    width: 110,
    filterType: 'set',
    filterOptions: statusOptions,
    editor: { type: 'select', options: statusOptions },
    ...(conditionalFormat ? { conditionalFormat: { chips: { 受注: 'info', 出荷済: 'good', 保留: 'warning' } } } : {}),
  },
  {
    key: 'qty',
    title: '数量',
    width: 120,
    align: 'right',
    filterType: 'number',
    aggFunc: 'sum',
    editor: { type: 'number', min: 0 },
    ...(conditionalFormat ? { conditionalFormat: { dataBar: {} } } : {}),
  },
  { key: 'price', title: '単価', width: 110, align: 'right', aggFunc: 'avg', valueFormatter: numberFormatter() },
];

const COLUMN_GROUPS: GridColumnGroup[] = [
  { key: 'product-group', title: '商品', children: ['region', 'product', 'status'] },
  { key: 'stock-group', title: '在庫', children: ['qty', 'price'] },
];

// cause: そのファイルを読んだきっかけ(最後に入れたチェック)。
type LoadedFile = { name: string; kb: number; cause: string };

// ページを開いた後に読み込んだ JS のファイルを拾う(このデモを開く前に読んだファイルは含まない)。
function useLoadedScripts(cause: { current: string | null }): LoadedFile[] {
  const [files, setFiles] = useState<LoadedFile[]>([]);
  useEffect(() => {
    if (typeof PerformanceObserver === 'undefined') return undefined;
    const observer = new PerformanceObserver((list) => {
      // 最初のチェックの前に読んだもの(サイトのほかの部品や、手の空いたときの先読み)は数えない。
      const current = cause.current;
      if (current === null) return;
      const added: LoadedFile[] = [];
      for (const entry of list.getEntries() as PerformanceResourceTiming[]) {
        if (!/\.js(\?|$)/.test(entry.name)) continue;
        const name = entry.name.split('?')[0].split('/').pop() ?? entry.name;
        added.push({ name, kb: entry.encodedBodySize / 1024, cause: current });
      }
      if (added.length > 0) setFiles((current) => [...current, ...added]);
    });
    observer.observe({ type: 'resource' });
    return () => observer.disconnect();
  }, [cause]);
  return files;
}

// きっかけごとにまとめる(最初に出た順)。
function groupByCause(files: readonly LoadedFile[]): [string, LoadedFile[]][] {
  const groups = new Map<string, LoadedFile[]>();
  for (const file of files) {
    const group = groups.get(file.cause);
    if (group) group.push(file);
    else groups.set(file.cause, [file]);
  }
  return [...groups];
}

export function LazyDemo() {
  const { lang, t } = useT();
  const [on, setOn] = useState<FeatureKey[]>([]);
  const [rows, setRows] = useState<Order[]>(() => trDeep(lang, ROWS, EN_WORDS));
  // 読み込んだファイルを、きっかけ(最後に押したチェック)ごとに分けて見せる。
  const cause = useRef<string | null>(null);
  const files = useLoadedScripts(cause);
  const has = (key: FeatureKey) => on.includes(key);
  const conditionalFormat = has('conditionalFormat');
  const columns = useMemo(() => trDeep(lang, makeColumns(conditionalFormat), EN_WORDS), [conditionalFormat, lang]);
  const columnGroups = useMemo(() => trDeep(lang, COLUMN_GROUPS, EN_WORDS), [lang]);

  const toggle = (key: FeatureKey) => {
    const feature = FEATURES.find((item) => item.key === key);
    if (feature && !on.includes(key)) cause.current = t(`${feature.label}(${key})`, `${feature.labelEn} (${key})`);
    setOn((current) => (current.includes(key) ? current.filter((k) => k !== key) : [...current, key]));
  };

  return (
    <div className="not-prose flex flex-col gap-3 text-sm">
      <div className="flex flex-col gap-2 rounded-md border p-3">
        <span className="font-medium">{t('使う機能(prop を渡す):', 'Features in use (props passed):')}</span>
        <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {FEATURES.map((feature) => (
            <label key={feature.key} className="flex items-start gap-1.5">
              <input type="checkbox" className="mt-1" checked={has(feature.key)} onChange={() => toggle(feature.key)} />
              <span>
                {t(feature.label, feature.labelEn)} <code className="text-xs">{feature.key}</code>{' '}
                <span className="text-xs text-fd-muted-foreground">{t(feature.howTo, feature.howToEn)}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
      <SpreadsheetGrid
        rows={rows}
        onRowsChange={setRows}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        height={400}
        theme="class"
        enableGlobalFilter
        localeText={lang === 'en' ? localeTextEn : undefined}
        find={has('find')}
        pagination={has('pagination') ? { pageSize: 20 } : undefined}
        totalRow={has('totalRow') ? { label: t('合計', 'Total') } : undefined}
        trackChanges={has('changeTracking')}
        fillHandle={has('fillHandle')}
        enableContextMenu={has('standardContextMenu') ? 'standard' : undefined}
        columnGroups={has('columnGroups') ? columnGroups : undefined}
      />
      <div className="rounded-md border p-3">
        <div className="mb-1 font-medium">
          {t('チェックを入れて読み込んだ JS のファイル(圧縮後の大きさ)', 'JS files loaded by checking a feature (compressed size)')}
        </div>
        {files.length === 0 ? (
          <p className="text-fd-muted-foreground">
            {t(
              'まだありません。機能にチェックを入れると、その機能のファイルだけを読み込みます(一度読んだ機能は読み直しません)。',
              'None yet. Check a feature and only that feature’s files are loaded (a feature loaded once is not loaded again).',
            )}
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {groupByCause(files).map(([groupCause, group]) => (
              <div key={groupCause}>
                <div className="text-xs font-medium">{groupCause}</div>
                <ul className="flex flex-col gap-0.5 font-mono text-xs">
                  {group.map((file, index) => (
                    <li key={`${file.name}-${index}`}>
                      {file.name}{' '}
                      <span className="text-fd-muted-foreground">{file.kb > 0 ? `${file.kb.toFixed(1)}KB` : '—'}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}