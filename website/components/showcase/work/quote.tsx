'use client';

import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import './quote.css';
import type { SampleProps } from '../types';
import { makeTranslate } from '../translate';

const translate = makeTranslate({
  '既存床の撤去と処分': 'Old floor removal',
  '約 42 ㎡': 'About 42 m²',
  '無垢フローリング 張り': 'Lay solid wood flooring',
  'ナラ 15mm 厚': 'Oak, 15 mm',
  '巾木': 'Skirting board',
  '珪藻土 塗り': 'Diatomite plaster',
  '壁 2 面': '2 walls',
  '造作棚': 'Built-in shelves',
  'W1800 × 3 段': 'W1800 × 3 tiers',
  '養生・清掃': 'Protection and cleaning',
  '式': 'set',
  '㎡': 'm²',
  '台': 'unit',
  '個': 'pc',
  '品名': 'Description',
  '摘要': 'Notes',
  '数量': 'Qty',
  '単位': 'Unit',
  '単価': 'Price',
  '金額': 'Amount',
  '品名を打つと行が増えます': 'Type here to add a line',
  '御見積書': 'Quotation',
  '株式会社 灯台舎': 'Todaisha Co., Ltd.',
  '下記のとおり、お見積り申し上げます。': 'We are pleased to quote as follows.',
  '御見積金額': 'Total',
  '税込': 'incl. tax',
  '2026 年 12 月 25 日': 'December 25, 2026',
  '木之下工務店': 'Kinoshita Builders',
  '有効期限 発行日より 30 日': 'Valid for 30 days',
  '小計': 'Subtotal',
  '消費税 10%': 'Consumption tax 10%',
  '合計': 'Total',
});

type Item = { id: number; name: string; note: string; qty: number | null; unit: string; price: number | null };
const SRC: Item[] = [
  { id: 1, name: '既存床の撤去と処分', note: '約 42 ㎡', qty: 1, unit: '式', price: 86000 },
  { id: 2, name: '無垢フローリング 張り', note: 'ナラ 15mm 厚', qty: 42, unit: '㎡', price: 14800 },
  { id: 3, name: '巾木', note: '', qty: 28, unit: 'm', price: 1650 },
  { id: 4, name: '珪藻土 塗り', note: '壁 2 面', qty: 31, unit: '㎡', price: 6200 },
  { id: 5, name: '造作棚', note: 'W1800 × 3 段', qty: 1, unit: '台', price: 128000 },
  { id: 6, name: '養生・清掃', note: '', qty: 1, unit: '式', price: 38000 },
];
const amount = (r: Item) => (r.qty == null || r.price == null ? null : r.qty * r.price);
const num = ({ value }: { value: unknown }) => (value == null ? '' : Number(value).toLocaleString());

export default function Quote({ bare, lang }: SampleProps) {
  const t = translate(lang), en = lang === 'en';
  const [rows, setRows] = useState(() => SRC.map((r) => ({ ...r, name: t(r.name), note: t(r.note), unit: t(r.unit) })));
  const id = useRef(100);
  const net = rows.reduce((a, r) => a + (amount(r) ?? 0), 0), tax = Math.floor(net / 10);
  const columns = useMemo<GridColumn<Item>[]>(() => [
    { key: 'name', title: t('品名'), width: 230, flex: 1.4, minWidth: 190 },
    { key: 'note', title: t('摘要'), width: 150, flex: 1, minWidth: 120 },
    { key: 'qty', title: t('数量'), width: 78, align: 'right', editor: { type: 'number', min: 0 }, valueFormatter: num },
    { key: 'unit', title: t('単位'), width: 64, align: 'center', editor: { type: 'select', options: ['式', '㎡', 'm', '台', '個'].map((v) => ({ value: t(v), label: t(v) })) } },
    { key: 'price', title: t('単価'), width: 104, align: 'right', editor: { type: 'number', min: 0, integer: true }, valueFormatter: num },
    { key: 'amount', title: t('金額'), width: 124, align: 'right', readOnly: true, getValue: amount, valueFormatter: num },
  ], [t]);
  const g = <SpreadsheetGrid localeText={lang === 'en' ? localeTextEn : undefined}
    className={bare ? undefined : 'quote'} rows={rows} columns={columns} onRowsChange={setRows} rowKeyGetter={(r) => r.id}
    createRow={() => ({ id: ++id.current, name: '', note: '', qty: null, unit: t('式'), price: null })} newRow={{ placeholder: t('品名を打つと行が増えます') }}
    enableContextMenu="standard" enableRowHover={bare}
    height={bare ? 400 : Math.min(12, rows.length + 1) * 40 + 40} rowHeight={bare ? undefined : 40} headerHeight={bare ? undefined : 38} rowHeaderWidth={bare ? undefined : 0}
    showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableColumnResize={bare} />;
  if (bare) return g;
  return (
    <div className="paper">
      <h3>{t('御見積書')}</h3>
      <div className="paper-top">
        <div><p className="to">{t('株式会社 灯台舎')}{en ? null : <small>御中</small>}</p><p>{t('下記のとおり、お見積り申し上げます。')}</p><p className="sum-top"><span>{t('御見積金額')}</span><b>{en ? `¥${(net + tax).toLocaleString()}` : `${(net + tax).toLocaleString()} 円`}</b><small>{t('税込')}</small></p></div>
        <div className="from"><p>No. 1226-07<br />{t('2026 年 12 月 25 日')}</p><p><b>{t('木之下工務店')}</b><br />{t('有効期限 発行日より 30 日')}</p><i aria-hidden="true">木之下<br />工務店<br />之印</i></div>
      </div>
      {g}
      <dl><div><dt>{t('小計')}</dt><dd>{net.toLocaleString()}</dd></div><div><dt>{t('消費税 10%')}</dt><dd>{tax.toLocaleString()}</dd></div><div><dt>{t('合計')}</dt><dd>{(net + tax).toLocaleString()}</dd></div></dl>
    </div>
  );
}