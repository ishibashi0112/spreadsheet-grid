'use client';

import { useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import './budget.css';
import type { SampleProps } from '../types';
import { makeTranslate } from '../translate';

const translate = makeTranslate({
  '売上高': 'Revenue',
  '店舗': 'Stores',
  '通販': 'Online',
  '卸': 'Wholesale',
  '売上原価': 'Cost of sales',
  '仕入れ': 'Purchases',
  '外注加工': 'Outsourcing',
  '売上総利益': 'Gross profit',
  '販売費と管理費': 'SG&A expenses',
  '人件費': 'Payroll',
  '広告宣伝費': 'Advertising',
  '地代家賃': 'Rent',
  '物流費': 'Logistics',
  '営業利益': 'Operating profit',
  '科目': 'Account',
  '予算': 'Budget',
  '実績': 'Actual',
  '予算との差': 'Variance',
  '達成率': 'Rate',
  '7 月から 12 月': 'Jul to Dec',
});

type Acc = { id: string; parent: string | null; name: string; plan: number; act: number; months: number[]; cost: boolean; kind: 'leaf' | 'sum' | 'profit' };
const leaf = (id: string, parent: string, name: string, plan: number, act: number, tilt: number): Acc => ({ id, parent, name, plan, act, cost: parent !== 'sales', kind: 'leaf', months: Array.from({ length: 6 }, (_, i) => Math.round((act / 6) * (1 + (i - 2.5) * tilt + (tilt ? [.05, -.09, .02, -.04, .03, .03][(i + plan) % 6]! : 0)))) });
const head = (id: string, name: string, kind: 'sum' | 'profit', cost = false): Acc => ({ id, parent: null, name, plan: 0, act: 0, months: [], cost, kind });
const SRC: Acc[] = [
  head('sales', '売上高', 'sum'), leaf('s1', 'sales', '店舗', 48200, 45160, -.03), leaf('s2', 'sales', '通販', 26000, 33480, .11), leaf('s3', 'sales', '卸', 18400, 18010, .01),
  head('cogs', '売上原価', 'sum', true), leaf('c1', 'cogs', '仕入れ', 35400, 36920, .04), leaf('c2', 'cogs', '外注加工', 7800, 7140, -.02),
  head('gross', '売上総利益', 'profit'),
  head('sga', '販売費と管理費', 'sum', true), leaf('g1', 'sga', '人件費', 21600, 21380, .01), leaf('g2', 'sga', '広告宣伝費', 5400, 7920, .14), leaf('g3', 'sga', '地代家賃', 6000, 6000, 0), leaf('g4', 'sga', '物流費', 4300, 5010, .09),
  head('op', '営業利益', 'profit'),
];
const add = (list: Acc[], f: (a: Acc) => number) => list.reduce((s, a) => s + f(a), 0);
// 見出しと利益の行は、いつも内訳から計算する
const roll = (rows: Acc[]): Acc[] => {
  const kids = (p: string) => rows.filter((r) => r.parent === p);
  const sum = (p: string) => ({ plan: add(kids(p), (a) => a.plan), act: add(kids(p), (a) => a.act), months: [0, 1, 2, 3, 4, 5].map((i) => add(kids(p), (a) => a.months[i]!)) });
  const s = sum('sales'), c = sum('cogs'), g = sum('sga');
  const less = (a: typeof s, b: typeof s) => ({ plan: a.plan - b.plan, act: a.act - b.act, months: a.months.map((m, i) => m - b.months[i]!) });
  const gross = less(s, c), all: Record<string, typeof s> = { sales: s, cogs: c, sga: g, gross, op: less(gross, g) };
  return rows.map((r) => (all[r.id] ? { ...r, ...all[r.id] } : r));
};
const n = (v: number) => v.toLocaleString();
const signed = (v: number) => (v === 0 ? '0' : `${v > 0 ? '+' : '−'}${n(Math.abs(v))}`);
const good = (r: Acc) => (r.act === r.plan ? undefined : r.act > r.plan !== r.cost);

// 狭い画面では、予算との差を科目のすぐ隣へ
const narrow = typeof window !== 'undefined' && matchMedia('(max-width: 640px)').matches;

export default function Budget({ bare, lang }: SampleProps) {
  const t = translate(lang);
  const [rows, setRows] = useState(() => roll(SRC).map((r) => ({ ...r, name: t(r.name) })));
  const top = Math.max(...rows.map((r) => Math.abs(r.act - r.plan)), 1);
  const columns = useMemo<GridColumn<Acc>[]>(() => ([
    { key: 'name', title: t('科目'), width: narrow ? 162 : 210, flex: 1, minWidth: 150, readOnly: true, pinned: bare ? undefined : 'left' },
    { key: 'plan', title: t('予算'), width: 110, align: 'right', readOnly: true, valueFormatter: ({ value }) => n(Number(value)) },
    { key: 'act', title: t('実績'), width: 110, align: 'right', editor: { type: 'number', integer: true }, valueFormatter: ({ value }) => n(Number(value)) },
    { key: 'diff', title: t('予算との差'), width: 300, flex: 1.4, minWidth: narrow ? 184 : 250, align: bare ? 'right' : undefined, readOnly: true, getValue: (r) => r.act - r.plan, valueFormatter: ({ value }) => signed(Number(value)),
      renderCell: bare ? undefined : ({ row }) => { const d = row.act - row.plan, w = (Math.abs(d) / top) * 50; return <span className="dv" data-good={good(row)}><span className="axis"><i style={d < 0 ? { right: '50%', width: `${w}%` } : { left: '50%', width: `${w}%` }} /></span><b>{signed(d)}</b></span>; } },
    { key: 'rate', title: t('達成率'), width: 92, align: 'right', readOnly: true, getValue: (r) => (r.act / r.plan) * 100, valueFormatter: ({ value }) => `${Number(value).toFixed(0)}%` },
    { key: 'months', title: t('7 月から 12 月'), width: 150, readOnly: true, getValue: (r) => r.months.map(n).join(' '), renderCell: bare ? undefined : ({ row }) => { const hi = Math.max(...row.months, 1); return <svg className="bars" viewBox="0 0 118 28" role="img" aria-label={row.months.map(n).join(', ')}>{row.months.map((m, i) => { const h = (Math.max(0, m) / hi) * 28; return <rect key={i} x={i * 20} y={28 - h} width="16" height={h} />; })}</svg>; } },
  ] as GridColumn<Acc>[]).sort((a, b) => (narrow && !bare ? Number(b.key === 'name') - Number(a.key === 'name') || Number(b.key === 'diff') - Number(a.key === 'diff') : 0)).map((c) => ({ ...c, cellClassName: bare ? undefined : ({ row }: { row: Acc }) => row.kind }) as GridColumn<Acc>), [bare, top, t]);
  return <SpreadsheetGrid localeText={lang === 'en' ? localeTextEn : undefined}
    className={bare ? undefined : 'budget'} rows={rows} columns={columns} rowKeyGetter={(r) => r.id} treeData={{ getParentKey: (r) => r.parent, column: 'name' }}
    onRowsChange={(next) => setRows((prev) => roll(next.map((r, i) => { const p = prev[i]; return p && p.id === r.id && p.act !== r.act && p.act ? { ...r, months: p.months.map((m) => Math.round((m * r.act) / p.act)) } : r; })))}
    canEditCell={(_r, _c, row) => row.kind === 'leaf'}
    height={bare ? 400 : 14 * 34 + 38} rowHeight={bare ? undefined : 34} headerHeight={bare ? undefined : 36} rowHeaderWidth={bare ? undefined : 0}
    showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableColumnResize={bare} />;
}