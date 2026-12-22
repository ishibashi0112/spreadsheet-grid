'use client';

// ポップアップの中身を描く口の 3 回目のデモ(2.5.0): 受注の一覧。「描いた画面」は、状態の列を押すたびに効くチップ、
//   金額の列を打ちかけ(スライダー 2 本と金額の分布)+「適用」の画面にする(列の renderFilter)。枠・位置・開け閉め・
//   フォーカス・条件の状態はグリッドのまま。色はグリッドのトークン(--ssg-*)で付ける。
import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { SpreadsheetGrid, type GridColumn, type GridFilterContext } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { trDeep } from '@/lib/demo-text';
import { useT } from '@/lib/use-lang';
import type { Lang } from '@/lib/i18n';

type Order = { id: number; customer: string; status: string; amount: number };
type Range = { min: number; max: number };
type Mode = 'default' | 'drawn';

const ORDERS: [string, string, number][] = [
  ['青葉商事', '受付', 48_000],
  ['みなと機械', '作業中', 126_000],
  ['北野電機', '完了', 82_000],
  ['さくら工業', '受付', 215_000],
  ['東山物産', '保留', 33_000],
  ['青葉商事', '作業中', 97_000],
  ['みなと機械', '完了', 154_000],
  ['北野電機', '受付', 71_000],
  ['さくら工業', '作業中', 188_000],
  ['東山物産', '完了', 59_000],
  ['青葉商事', '保留', 142_000],
  ['みなと機械', '受付', 108_000],
];

const EN_WORDS: Record<string, string> = {
  青葉商事: 'Aoba Trading',
  みなと機械: 'Minato Machinery',
  北野電機: 'Kitano Electric',
  さくら工業: 'Sakura Industries',
  東山物産: 'Higashiyama & Co.',
  受付: 'Received',
  作業中: 'In progress',
  完了: 'Done',
  保留: 'On hold',
  取引先: 'Customer',
  状態: 'Status',
  金額: 'Amount',
};

const STATUS_COLORS: Record<string, string> = {
  受付: '#2563eb',
  作業中: '#d97706',
  完了: '#16a34a',
  保留: '#7c3aed',
  Received: '#2563eb',
  'In progress': '#d97706',
  Done: '#16a34a',
  'On hold': '#7c3aed',
};

const MAX_AMOUNT = 250_000;
const STEP = 10_000;
const BINS = 10;
// 金額の分布(スライダーの上の棒)。
const HISTOGRAM = Array.from({ length: BINS }, (_, bin) => {
  const size = MAX_AMOUNT / BINS;
  return ORDERS.filter(([, , amount]) => amount >= bin * size && amount < (bin + 1) * size).length;
});
const HISTOGRAM_MAX = Math.max(...HISTOGRAM);

const formatAmount = (value: number) => `¥${value.toLocaleString('en-US')}`;
// 列の filterFn が受け取るのは { kind: 'custom', value }。
const readValue = (filter: unknown) => (filter as { value: unknown }).value;

// 状態の画面: 押すたびに効く(ctx.apply。画面は開いたまま)。候補は列の値から集めたもの(ctx.options)。
function StatusFilter({ ctx }: { ctx: GridFilterContext }) {
  const selected = (ctx.value ?? []) as string[];
  return (
    <div className="flex w-[220px] flex-col gap-2 text-[13px]">
      <div className="text-[12px] font-semibold text-[var(--ssg-panel-text-muted)]">{ctx.texts.title}</div>
      <div className="flex flex-wrap gap-1.5">
        {ctx.options?.items.map((option) => {
          const on = selected.includes(option.value);
          const next = on ? selected.filter((value) => value !== option.value) : [...selected, option.value];
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              onClick={() => (next.length > 0 ? ctx.apply(next) : ctx.clear())}
              className={[
                'flex items-center gap-1.5 rounded-full border px-2.5 py-1 hover:bg-[var(--ssg-panel-hover-bg)]',
                on ? 'border-[var(--ssg-panel-accent)] font-semibold' : 'border-[var(--ssg-panel-border)]',
              ].join(' ')}
            >
              {on ? (
                <Check aria-hidden="true" size={12} className="text-[var(--ssg-panel-accent)]" />
              ) : (
                <span aria-hidden="true" className="mx-0.5 size-2 rounded-full" style={{ background: STATUS_COLORS[option.value] }} />
              )}
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// 金額の画面: 動かしている間は打ちかけ(ctx.draft)。下の「クリア」「適用」はグリッドの行(ctx.footer)。
function AmountFilter({ ctx, minLabel, maxLabel }: { ctx: GridFilterContext; minLabel: string; maxLabel: string }) {
  const range = (ctx.draft ?? { min: 0, max: MAX_AMOUNT }) as Range;
  const size = MAX_AMOUNT / BINS;
  return (
    <div className="flex w-[260px] flex-col gap-2 text-[13px]">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-semibold text-[var(--ssg-panel-text-muted)]">{ctx.texts.title}</span>
        <span className="tabular-nums">
          {formatAmount(range.min)}〜{formatAmount(range.max)}
        </span>
      </div>
      <div aria-hidden="true" className="flex h-12 items-end gap-0.5">
        {HISTOGRAM.map((count, bin) => {
          const inside = (bin + 1) * size > range.min && bin * size < range.max;
          return (
            <span
              key={bin}
              className={['flex-1 rounded-t-sm', inside ? 'bg-[var(--ssg-panel-accent)]' : 'bg-[var(--ssg-panel-border)]'].join(' ')}
              style={{ height: `${Math.max(4, (count / HISTOGRAM_MAX) * 100)}%` }}
            />
          );
        })}
      </div>
      <label className="flex items-center gap-2">
        <span className="w-10 shrink-0">{minLabel}</span>
        <input
          type="range"
          className="min-w-0 flex-1 accent-[var(--ssg-panel-accent)]"
          min={0}
          max={MAX_AMOUNT}
          step={STEP}
          value={range.min}
          aria-valuetext={formatAmount(range.min)}
          onChange={(event) => ctx.setDraft({ min: Math.min(Number(event.currentTarget.value), range.max), max: range.max })}
        />
      </label>
      <label className="flex items-center gap-2">
        <span className="w-10 shrink-0">{maxLabel}</span>
        <input
          type="range"
          className="min-w-0 flex-1 accent-[var(--ssg-panel-accent)]"
          min={0}
          max={MAX_AMOUNT}
          step={STEP}
          value={range.max}
          aria-valuetext={formatAmount(range.max)}
          onChange={(event) => ctx.setDraft({ min: range.min, max: Math.max(Number(event.currentTarget.value), range.min) })}
        />
      </label>
      {ctx.footer}
    </div>
  );
}

const buildColumns = (lang: Lang, mode: Mode, minLabel: string, maxLabel: string): GridColumn<Order>[] => {
  const status: GridColumn<Order> = { key: 'status', title: '状態', width: 130, filterType: 'set' };
  const amount: GridColumn<Order> = {
    key: 'amount',
    title: '金額',
    width: 140,
    align: 'right',
    filterType: 'number',
    valueFormatter: ({ value }) => (typeof value === 'number' ? formatAmount(value) : ''),
  };
  const drawn = mode === 'drawn';
  return [
    { ...trDeep(lang, { key: 'customer', title: '取引先' }, EN_WORDS), width: 190, filterType: 'text' },
    {
      ...status,
      title: trDeep(lang, status.title, EN_WORDS),
      ...(drawn
        ? {
            filterType: 'custom',
            collectFilterOptions: true,
            filterFn: (row, filter) => (readValue(filter) as string[]).includes(row.status),
            filterValueFormatter: (value) => (value as string[]).join(lang === 'en' ? ', ' : '・'),
            renderFilter: (ctx) => <StatusFilter ctx={ctx} />,
          }
        : null),
    },
    {
      ...amount,
      title: trDeep(lang, amount.title, EN_WORDS),
      ...(drawn
        ? {
            filterType: 'custom',
            filterFn: (row, filter) => {
              const range = readValue(filter) as Range;
              return row.amount >= range.min && row.amount <= range.max;
            },
            filterValueFormatter: (value) => {
              const range = value as Range;
              return `${formatAmount(range.min)}〜${formatAmount(range.max)}`;
            },
            renderFilter: (ctx) => <AmountFilter ctx={ctx} minLabel={minLabel} maxLabel={maxLabel} />,
          }
        : null),
    },
  ];
};

export function PopupSlotsFilterDemo() {
  const { lang, t } = useT();
  const [mode, setMode] = useState<Mode>('drawn');
  const rows = useMemo(
    () => trDeep(lang, ORDERS.map(([customer, status, amount], i): Order => ({ id: i + 1, customer, status, amount })), EN_WORDS),
    [lang],
  );
  const minLabel = t('下限', 'Min');
  const maxLabel = t('上限', 'Max');
  const columns = useMemo(() => buildColumns(lang, mode, minLabel, maxLabel), [lang, mode, minLabel, maxLabel]);
  const modes: { value: Mode; label: string }[] = [
    { value: 'default', label: t('既定', 'Default') },
    { value: 'drawn', label: t('描いた画面', 'Rendered screens') },
  ];

  return (
    <div className="not-prose flex flex-col gap-2">
      <div role="radiogroup" aria-label={t('描き方', 'Rendering')} className="flex flex-wrap gap-1 text-sm">
        {modes.map((item) => (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={mode === item.value}
            onClick={() => setMode(item.value)}
            className={[
              'rounded-full border px-3 py-1',
              mode === item.value ? 'border-fd-primary bg-fd-primary text-fd-primary-foreground' : 'border-fd-border hover:bg-fd-accent',
            ].join(' ')}
          >
            {item.label}
          </button>
        ))}
      </div>
      {/* 列の種別ごとに条件の形が変わるので、切り替えたら表を作り直して条件も空に戻す */}
      <SpreadsheetGrid
        key={mode}
        rows={rows}
        columns={columns}
        readOnly
        theme="class"
        localeText={lang === 'en' ? localeTextEn : undefined}
        rowKeyGetter={(row) => row.id}
        height={352}
        headerFilters
        showFilterChipBar
      />
      <p className="text-sm text-fd-muted-foreground">
        {t(
          '状態と金額の見出しの下の欄を押すと、描いた画面が開きます(列メニューの「フィルター」からも開けます)。状態は押すたびに、金額は「適用」で絞ります。',
          'Press the box under the Status or Amount header to open the rendered screen (or use Filter in the column menu). Status filters on every press, Amount when you press Apply.',
        )}
      </p>
    </div>
  );
}