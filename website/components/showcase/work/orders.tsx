'use client';

import { useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type GridRowKey } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import './orders.css';
import type { SampleProps } from '../types';
import { makeTranslate } from '../translate';

const translate = makeTranslate({
  '受注': 'Ordered',
  '手配': 'Sourcing',
  '出荷': 'Shipped',
  '納品': 'Delivered',
  '丸井金物店': 'Marui Hardware',
  '丸井': 'T. Marui',
  '北野ホーム設備': 'Kitano Home Supply',
  '佐伯': 'R. Saeki',
  'タカラ工務店': 'Takara Builders',
  '宝田': 'K. Takarada',
  'みなと電材': 'Minato Electric',
  '湊': 'S. Minato',
  '日の出リフォーム': 'Hinode Renovation',
  '朝倉': 'M. Asakura',
  '青葉建設': 'Aoba Construction',
  '青木': 'Y. Aoki',
  'ヤマト内装': 'Yamato Interiors',
  '大和': 'N. Yamato',
  '川端製作所': 'Kawabata Works',
  '川端': 'H. Kawabata',
  'アルミ脚立 6 尺 ほか 3 点': 'Aluminium ladder and 3 more',
  'LED 投光器 50W × 12': 'LED floodlight 50W × 12',
  '作業台セット × 4': 'Workbench set × 4',
  '防水コンセント × 60': 'Weatherproof outlet × 60',
  '床材サンプル一式': 'Flooring sample kit',
  '換気扇 φ150 × 8': 'Vent fan φ150 × 8',
  'ステンレス蝶番 × 200': 'Stainless hinge × 200',
  '養生シート × 30 巻': 'Protective sheet × 30 rolls',
  '電動ドライバー × 5': 'Cordless driver × 5',
  'すべて': 'All',
  '遅れ': 'Late',
  '今日と明日': 'Today and tomorrow',
  '納品済み': 'Delivered',
  '納期': 'Due',
  'お客様': 'Customer',
  '内容': 'Items',
  '金額': 'Amount',
  '進み具合': 'Progress',
  '受注番号': 'Order no.',
  '絞り込み': 'Filter',
  '今日': 'Today',
  '明日': 'Tomorrow',
  '左端のますで行を選べます': 'Select rows with the boxes on the left',
  '選んだ受注を次の段階へ進める': 'Move selected orders to the next step',
});

const STEPS = ['受注', '手配', '出荷', '納品'];
type Order = { id: string; client: string; person: string; item: string; amount: number; due: number; step: number };
const CLIENTS: [string, string][] = [['丸井金物店', '丸井'], ['北野ホーム設備', '佐伯'], ['タカラ工務店', '宝田'], ['みなと電材', '湊'], ['日の出リフォーム', '朝倉'], ['青葉建設', '青木'], ['ヤマト内装', '大和'], ['川端製作所', '川端']];
const ITEMS: [string, number][] = [['アルミ脚立 6 尺 ほか 3 点', 48600], ['LED 投光器 50W × 12', 118800], ['作業台セット × 4', 92000], ['防水コンセント × 60', 41400], ['床材サンプル一式', 8800], ['換気扇 φ150 × 8', 156800], ['ステンレス蝶番 × 200', 73000], ['養生シート × 30 巻', 26400], ['電動ドライバー × 5', 134500]];
const DUES = [-3, 0, 1, -1, 4, 2, 0, 7, 3, 1, 12, 5, -2, 9, 2, 6, 14, 1, 8, 3, 10, 0, 5, 11];
const STEP = [1, 2, 1, 2, 0, 1, 2, 0, 1, 0, 0, 1, 3, 0, 2, 0, 0, 3, 0, 1, 0, 3, 3, 0];
const SRC: Order[] = DUES.map((due, i) => { const [client, person] = CLIENTS[(i * 3) % 8]!, [item, amount] = ITEMS[(i * 5) % 9]!; return { id: `S-${2418 - i}`, client, person, item, amount: amount + (i % 4) * 5500, due, step: STEP[i]! }; });
SRC.sort((a, b) => Number(a.step === 3) - Number(b.step === 3) || a.due - b.due);
const day = (n: number, en: boolean) => { const d = new Date(2026, 11, 25 + n); if (en) return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', weekday: 'short' }); return `${d.getMonth() + 1}/${d.getDate()}（${'日月火水木金土'[d.getDay()]}）`; };
const late = (o: Order) => o.step < 3 && o.due < 0;
const soon = (o: Order) => o.step < 3 && (o.due === 0 || o.due === 1);
const when = (o: Order, en: boolean) => (o.step === 3 ? '' : o.due < 0 ? (en ? `${-o.due}d late` : `${-o.due} 日遅れ`) : o.due === 0 ? '今日' : o.due === 1 ? '明日' : '');
const TABS: [string, (o: Order) => boolean][] = [['すべて', () => true], ['遅れ', late], ['今日と明日', soon], ['納品済み', (o) => o.step === 3]];

export default function Orders({ bare, lang }: SampleProps) {
  const t = translate(lang), en = lang === 'en';
  const [all, setAll] = useState(() => SRC.map((o) => ({ ...o, client: t(o.client), person: t(o.person), item: t(o.item) })));
  const [tab, setTab] = useState(0);
  const [picked, setPicked] = useState<GridRowKey[]>([]);
  const rows = useMemo(() => all.filter(TABS[tab]![1]), [all, tab]);
  const targets = all.filter((o) => picked.includes(o.id) && o.step < 3);
  const columns = useMemo<GridColumn<Order>[]>(() => [
    { key: 'due', title: t('納期'), width: en ? 212 : 178, valueFormatter: ({ value }) => day(Number(value), en), renderCell: bare ? undefined : ({ row }) => <span className="due" data-k={late(row) ? 'late' : soon(row) ? 'soon' : undefined}>{day(row.due, en)}{when(row, en) && <em>{t(when(row, en))}</em>}</span> },
    { key: 'client', title: t('お客様'), width: 190, flex: 1, minWidth: 170, renderCell: bare ? undefined : ({ row }) => <span className="two"><b>{row.client}</b><small>{row.person}{en ? '' : ' 様'}</small></span> },
    { key: 'item', title: t('内容'), width: 230, flex: 1.3, minWidth: 200 },
    { key: 'amount', title: t('金額'), width: 120, align: 'right', cellClassName: 'num', valueFormatter: ({ value }) => Number(value).toLocaleString() },
    { key: 'step', title: t('進み具合'), width: 190, valueFormatter: ({ value }) => t(STEPS[Number(value)]!), renderCell: bare ? undefined : ({ row }) => <span className="steps4" data-late={late(row) || undefined} data-done={row.step === 3 || undefined}><span aria-hidden="true">{STEPS.map((s, i) => <i key={s} data-on={i <= row.step || undefined} />)}</span>{t(STEPS[row.step]!)}</span> },
    { key: 'id', title: t('受注番号'), width: 104, align: 'right', cellClassName: 'num' },
  ], [bare, en, t]);
  const grid = <SpreadsheetGrid localeText={lang === 'en' ? localeTextEn : undefined}
    className={bare ? undefined : 'orders'} rows={bare ? all : rows} columns={columns} rowKeyGetter={(r) => r.id} readOnly
    enableRowSelection selectedRowKeys={picked} onRowSelectionChange={(m) => setPicked(m.type === 'include' ? [...m.rowKeys] : rows.map((r) => r.id).filter((k) => ![...m.rowKeys].includes(k)))}
    height={bare ? 400 : 542} rowHeight={bare ? undefined : 42} headerHeight={bare ? undefined : 36} rowHeaderWidth={46}
    showTopBar={bare} showBottomBar={bare} />;
  if (bare) return grid;
  return (
    <div className="orders-app">
      <div className="orders-tabs" role="group" aria-label={t('絞り込み')}>{TABS.map(([name, f], i) => <button type="button" key={name} aria-pressed={i === tab} data-hot={i === 1 || undefined} onClick={() => { setTab(i); setPicked([]); }}>{t(name)}<b>{all.filter(f).length}</b></button>)}</div>
      {grid}
      <div className="orders-foot"><span>{picked.length ? (en ? `${picked.length} selected` : `${picked.length} 件を選択中`) : t('左端のますで行を選べます')}</span>
        <button type="button" disabled={!targets.length} onClick={() => { const ids = new Set(targets.map((o) => o.id)); setAll((p) => p.map((o) => (ids.has(o.id) ? { ...o, step: o.step + 1 } : o))); setPicked([]); }}>{t('選んだ受注を次の段階へ進める')}</button></div>
    </div>
  );
}