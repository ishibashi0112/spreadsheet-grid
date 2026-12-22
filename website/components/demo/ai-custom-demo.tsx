'use client';

// 追加(2.6.0): カスタムした表を AI に見せるデモ。状態はバッジ(renderCell)、担当はオブジェクトの値、金額は自前の絞り込み、
//   「承認する」は自前のボタン。どれも列の ai と道具の actions で AI に伝えてある。操作盤(agent-tools-console)の例の頼みは
//   決めておいた手順で道具を呼ぶだけ(AI は呼ばない)だが、道具の実行・確認・表への反映・結果は本物。
import { useMemo, useRef, useState } from 'react';
import {
  SpreadsheetGrid,
  type GridColumn,
  type GridFilterContext,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import type { GridAgentAction } from '@ishibashi0112/spreadsheet-grid/ai';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { pick, type Lang } from '@/lib/i18n';
import { useLang } from '@/lib/use-lang';
import { AgentToolsConsole, type AgentScript } from './agent-tools-console';

type Status = 'waiting' | 'approved' | 'rejected';
type Order = { id: string; customer: string; amount: number; status: Status; owner: { id: number; name: string } };
type Range = { min: number | null; max: number | null };

const STATUS_LABELS: Record<Lang, Record<Status, string>> = {
  ja: { waiting: '承認待ち', approved: '承認済み', rejected: '差し戻し' },
  en: { waiting: 'Waiting for approval', approved: 'Approved', rejected: 'Sent back' },
};
const STATUS_COLORS: Record<Status, string> = { waiting: '#d97706', approved: '#16a34a', rejected: '#dc2626' };
const OWNERS: Record<Lang, string[]> = { ja: ['青木', '石田', '上野'], en: ['Aoki', 'Ishida', 'Ueno'] };
const CUSTOMERS: Record<Lang, string[]> = {
  ja: ['山田商店', '北川工業', '大空物産', '森田製作所'],
  en: ['Yamada Store', 'Kitagawa Industries', 'Ozora Trading', 'Morita Works'],
};
const AMOUNTS = [48_000, 126_000, 9_800, 73_500, 51_200, 15_400, 230_000, 64_000, 32_000, 88_000];
const STATUSES: Status[] = ['waiting', 'waiting', 'approved', 'waiting', 'rejected'];

const createOrders = (lang: Lang): Order[] =>
  AMOUNTS.map((amount, index) => ({
    id: `A-${String(index + 1).padStart(3, '0')}`,
    customer: CUSTOMERS[lang][index % CUSTOMERS[lang].length],
    amount,
    status: STATUSES[index % STATUSES.length],
    owner: { id: index % 3, name: OWNERS[lang][index % 3] },
  }));

const formatAmount = (value: number) => `¥${value.toLocaleString('en-US')}`;
const formatRange = ({ min, max }: Range) =>
  `${min === null ? '' : formatAmount(min)}〜${max === null ? '' : formatAmount(max)}`;

// 金額の自前の絞り込みの画面。押すとすぐ効く。
function AmountFilter({ ctx, lang }: { ctx: GridFilterContext; lang: Lang }) {
  const presets: { label: string; value: Range }[] = [
    { label: pick(lang, '5 万円未満', 'Under ¥50,000'), value: { min: null, max: 49_999 } },
    { label: pick(lang, '5 万円以上', '¥50,000 or more'), value: { min: 50_000, max: null } },
    { label: pick(lang, '10 万円以上', '¥100,000 or more'), value: { min: 100_000, max: null } },
  ];
  const current = ctx.value as Range | undefined;
  return (
    <div className="flex w-[200px] flex-col gap-1.5 text-[13px]">
      <div className="text-[12px] font-semibold text-[var(--ssg-panel-text-muted)]">{ctx.texts.title}</div>
      {presets.map(({ label, value }) => {
        const on = current?.min === value.min && current?.max === value.max;
        return (
          <button
            key={label}
            type="button"
            aria-pressed={on}
            onClick={() => (on ? ctx.clear() : ctx.apply(value))}
            className={[
              'rounded-md border px-2.5 py-1 text-left hover:bg-[var(--ssg-panel-hover-bg)]',
              on ? 'border-[var(--ssg-panel-accent)] font-semibold' : 'border-[var(--ssg-panel-border)]',
            ].join(' ')}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

const makeColumns = (lang: Lang, approve: (rows: Order[]) => void): GridColumn<Order>[] => [
  { key: 'id', title: pick(lang, '注文番号', 'Order'), width: 80 },
  { key: 'customer', title: pick(lang, '取引先', 'Customer'), width: 140 },
  {
    key: 'amount',
    title: pick(lang, '金額', 'Amount'),
    width: 105,
    align: 'right',
    valueFormatter: ({ value }) => (typeof value === 'number' ? formatAmount(value) : ''),
    filterType: 'custom',
    renderFilter: (ctx) => <AmountFilter ctx={ctx} lang={lang} />,
    filterValueFormatter: (value) => formatRange(value as Range),
    filterFn: (row, filter) => {
      const { min, max } = (filter as { value: Range }).value;
      return (min === null || row.amount >= min) && (max === null || row.amount <= max);
    },
    ai: {
      hint: pick(lang, '税抜・円', 'yen, before tax'),
      filter: {
        description: pick(
          lang,
          '金額の範囲(円)。片側だけのときは、もう片方を null にする',
          'Range of the amount in yen. Use null for an open side',
        ),
        // Zod の部品もそのまま渡せる(デモの JS を増やさないよう JSON Schema で書いている)。
        schema: {
          type: 'object',
          properties: { min: { type: ['number', 'null'] }, max: { type: ['number', 'null'] } },
          required: ['min', 'max'],
          additionalProperties: false,
        },
      },
    },
  },
  {
    key: 'status',
    title: pick(lang, '状態', 'Status'),
    width: pick(lang, 100, 160),
    renderCell: ({ row }) => (
      <span
        className="rounded-full px-2 py-0.5 text-xs font-semibold text-white"
        style={{ backgroundColor: STATUS_COLORS[row.status] }}
      >
        {STATUS_LABELS[lang][row.status]}
      </span>
    ),
    ai: { read: (row) => STATUS_LABELS[lang][row.status] },
  },
  {
    key: 'owner',
    title: pick(lang, '担当', 'Owner'),
    width: 80,
    renderCell: ({ row }) => row.owner.name,
    ai: { read: (row) => row.owner.name },
  },
  {
    key: 'approve',
    title: ' ',
    width: 95,
    getValue: () => '',
    renderCell: ({ row }) =>
      row.status === 'waiting' ? (
        <button
          type="button"
          className="rounded border border-current px-2 text-xs leading-5 hover:opacity-70"
          onClick={() => approve([row])}
        >
          {pick(lang, '承認する', 'Approve')}
        </button>
      ) : null,
  },
];

const CLEAR_VIEW = { mode: 'replace', filters: [], sort: [], search: null, hide: [], show: [], customFilters: [] };

// 結果の rows[].cells は columns の並びの文字。
type RowsOutput = { columns: string[]; rows: { key: string; cells: string[] }[] };

const makeScripts = (lang: Lang): AgentScript[] => {
  const t = (ja: string, en: string) => pick(lang, ja, en);
  return [
    {
      text: t('青木さんの注文はどうなっている?', 'How are the orders Aoki is in charge of?'),
      needs: ['read_rows'],
      run: async (call) => {
        await call('set_view', CLEAR_VIEW);
        const output = await call('read_rows', { start: 0, count: 50, columns: ['status', 'owner'] });
        if (!output?.ok) return t('行を読めませんでした。', 'Could not read the rows.');
        const { columns, rows } = output as unknown as RowsOutput;
        const cell = (row: { cells: string[] }, key: string) => row.cells[columns.indexOf(key)];
        const own = rows.filter((row) => cell(row, 'owner') === OWNERS[lang][0]);
        const lines = own.map((row) => `${row.key} ${cell(row, 'status')}`).join(t('、', ', '));
        return lang === 'en' ? `${own.length} orders: ${lines}.` : `${own.length} 件あります。${lines}。`;
      },
    },
    {
      text: t(
        '承認待ちで 5 万円以上の注文を見せて、承認して',
        'Show orders waiting for approval at ¥50,000 or more, and approve them',
      ),
      needs: ['read_rows', 'approve'],
      run: async (call) => {
        await call('set_view', { ...CLEAR_VIEW, customFilters: [{ column: 'amount', value: { min: 50_000, max: null } }] });
        const output = await call('read_rows', { start: 0, count: 50, columns: ['amount', 'status'] });
        if (!output?.ok) return t('行を読めませんでした。', 'Could not read the rows.');
        const { columns, rows } = output as unknown as RowsOutput;
        const waiting = rows.filter((row) => row.cells[columns.indexOf('status')] === STATUS_LABELS[lang].waiting);
        if (waiting.length === 0) {
          return t('5 万円以上の承認待ちの注文は、もうありません。', 'No order of ¥50,000 or more is waiting any more.');
        }
        const keys = waiting.map((row) => row.key);
        const done = await call('approve', { rowKeys: keys });
        if (!done?.ok) {
          return `${t('承認していません', 'Nothing was approved')}: ${done && !done.ok ? done.error : ''}`;
        }
        return lang === 'en' ? `Approved ${keys.join(', ')}.` : `${keys.join('、')} を承認しました。`;
      },
    },
    {
      text: t('A-003 を承認して', 'Approve A-003'),
      needs: ['approve'],
      run: async (call) => {
        await call('set_view', CLEAR_VIEW);
        const output = await call('approve', { rowKeys: ['A-003'] });
        if (!output?.ok) return t('承認できませんでした。', 'Could not approve it.');
        const [skipped] = (output.skipped ?? []) as { reason: string }[];
        return skipped
          ? `${t('A-003 は承認できません', 'A-003 can’t be approved')}: ${skipped.reason}`
          : t('A-003 を承認しました。', 'Approved A-003.');
      },
    },
  ];
};

export function AiCustomDemo() {
  const lang = useLang();
  const gridRef = useRef<SpreadsheetGridHandle<Order>>(null);
  const [rows, setRows] = useState(() => createOrders(lang));

  const { columns, actions, scripts } = useMemo(() => {
    // 画面のボタンと AI の道具で同じ関数を使う。
    const approve = (targets: Order[]) => {
      const ids = new Set(targets.map((row) => row.id));
      setRows((current) => current.map((row) => (ids.has(row.id) ? { ...row, status: 'approved' } : row)));
    };
    const approveAction: GridAgentAction<Order> = {
      name: 'approve',
      title: pick(lang, '承認する', 'Approve'),
      description: pick(lang, '注文を承認する。承認すると取り消せない', 'Approve orders. An approval cannot be undone'),
      available: (row) =>
        row.status === 'waiting' ||
        pick(lang, '承認待ちの注文だけ承認できます', 'Only orders waiting for approval can be approved'),
      run: ({ rows: targets }) => approve(targets),
    };
    return { columns: makeColumns(lang, approve), actions: [approveAction], scripts: makeScripts(lang) };
  }, [lang]);
  const [gridColumns, setGridColumns] = useState(columns);

  return (
    <div className="not-prose flex flex-col gap-3">
      <SpreadsheetGrid
        ref={gridRef}
        rows={rows}
        columns={gridColumns}
        onColumnsChange={setGridColumns}
        rowKeyGetter={(row) => row.id}
        readOnly
        localeText={lang === 'en' ? localeTextEn : undefined}
        height={330}
        theme="class"
      />
      <AgentToolsConsole
        grid={gridRef}
        columns={gridColumns}
        name="orders"
        description={pick(lang, '注文の表', 'Orders')}
        scripts={scripts}
        actions={actions}
        readOnlyTable
      />
    </div>
  );
}