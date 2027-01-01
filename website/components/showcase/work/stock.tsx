'use client';

import { useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import './stock.css';
import type { SampleProps } from '../types';
import { makeTranslate } from '../translate';

const translate = makeTranslate({
  'イルガチェフェ': 'Yirgacheffe',
  'エチオピア 浅煎り': 'Ethiopia, light roast',
  'ウイラ': 'Huila',
  'コロンビア 中煎り': 'Colombia, medium roast',
  'マンデリン': 'Mandheling',
  'インドネシア 深煎り': 'Indonesia, dark roast',
  'サントス No.2': 'Santos No.2',
  'ブラジル 中煎り': 'Brazil, medium roast',
  'キリマンジャロ': 'Kilimanjaro',
  'タンザニア 中煎り': 'Tanzania, medium roast',
  'ゲイシャ': 'Geisha',
  'パナマ 浅煎り': 'Panama, light roast',
  'ブルーマウンテン': 'Blue Mountain',
  'ジャマイカ 中煎り': 'Jamaica, medium roast',
  'デカフェ': 'Decaf',
  'メキシコ 中煎り': 'Mexico, medium roast',
  '冬のブレンド': 'Winter blend',
  '自家焙煎 深煎り': 'House roast, dark',
  '銘柄': 'Product',
  'あと何日': 'Days',
  '在庫なし': 'Out',
  '在庫と発注の目安': 'Stock and reorder point',
  '2 週間の売れ方': 'Sold in 2 weeks',
  '品番': 'SKU',
  '仕入れ値': 'Unit cost',
  '発注数': 'Order',
  '足りない銘柄はありません': 'Nothing is running low',
  '右の列に数を打つと、ここに合計が出ます': 'Type a quantity on the right to see the total',
  '発注する': 'Place order',
});

type Bean = { id: number; name: string; from: string; code: string; stock: number; min: number; max: number; sold: number[]; price: number; order: number | null; coming: number };
const SRC: [string, string, number, number, number, number, number][] = [
  ['イルガチェフェ', 'エチオピア 浅煎り', 6, 20, 60, 3.1, 2150], ['ウイラ', 'コロンビア 中煎り', 34, 24, 80, 4.2, 1680], ['マンデリン', 'インドネシア 深煎り', 11, 18, 50, 1.9, 1820],
  ['サントス No.2', 'ブラジル 中煎り', 72, 40, 120, 7.4, 1240], ['キリマンジャロ', 'タンザニア 中煎り', 19, 16, 50, 1.6, 1790], ['ゲイシャ', 'パナマ 浅煎り', 3, 4, 12, .4, 8600],
  ['ブルーマウンテン', 'ジャマイカ 中煎り', 9, 4, 15, .3, 7900], ['デカフェ', 'メキシコ 中煎り', 0, 12, 40, 2.2, 1960], ['冬のブレンド', '自家焙煎 深煎り', 41, 30, 100, 6.1, 1380],
];
const build = (): Bean[] => SRC.map(([name, from, stock, min, max, per, price], id) => ({ id, name, from, code: `B-${String(id + 1).padStart(2, '0')}`, stock, min, max, price, order: null, coming: 0, sold: Array.from({ length: 14 }, (_, d) => Math.max(0, Math.round(per * (1 + .55 * Math.sin(d * 1.7 + id) + (d % 7 > 4 ? .5 : 0))))) }));
const pace = (b: Bean) => b.sold.reduce((a, x) => a + x, 0) / 14;
const left = (b: Bean) => Math.floor((b.stock + b.coming) / Math.max(.1, pace(b)));
const yen = (n: number, en: boolean) => (en ? `¥${n.toLocaleString()}` : `${n.toLocaleString()} 円`);

export default function Stock({ bare, lang }: SampleProps) {
  const t = translate(lang), en = lang === 'en';
  const [rows, setRows] = useState(() => build().map((b) => ({ ...b, name: t(b.name), from: t(b.from) })));
  const picked = rows.filter((r) => r.order);
  const sum = picked.reduce((a, r) => a + r.order! * r.price, 0);
  const lack = rows.filter((r) => r.stock + r.coming < r.min && !r.order);
  const columns = useMemo<GridColumn<Bean>[]>(() => [
    { key: 'name', title: t('銘柄'), width: 230, flex: 1, minWidth: 172, readOnly: true, renderCell: bare ? undefined : ({ row }) => <span className="bean"><b>{row.name}</b><small>{row.from}</small></span> },
    { key: 'left', title: t('あと何日'), width: 84, align: 'right', readOnly: true, getValue: left, renderCell: bare ? undefined : ({ row }) => { const n = left(row); return <span className="left" data-low={n < 7 || undefined}>{n === 0 ? t('在庫なし') : en ? n : `${n} 日`}</span>; } },
    { key: 'stock', title: t('在庫と発注の目安'), width: 250, flex: 1, minWidth: 210, readOnly: true, renderCell: bare ? undefined : ({ row }) => <span className="stk" data-low={row.stock + row.coming < row.min || undefined}><b>{row.stock}</b><span className="gauge"><i style={{ width: `${(row.stock / row.max) * 100}%` }} /><i className="in" style={{ width: `${(row.coming / row.max) * 100}%` }} /><u style={{ left: `${(row.min / row.max) * 100}%` }} /></span></span> },
    { key: 'sold', title: t('2 週間の売れ方'), width: 170, readOnly: true, getValue: (r) => r.sold.reduce((a, x) => a + x, 0), valueFormatter: ({ value }) => en ? `${value} bags` : `${value} 袋`, renderCell: bare ? undefined : ({ row }) => { const top = Math.max(...row.sold, 1); return <span className="sold"><svg viewBox="0 0 98 30" aria-hidden="true">{row.sold.map((v, i) => <rect key={i} x={i * 7} width="5" y={30 - (v / top) * 30} height={(v / top) * 30} />)}</svg>{row.sold.reduce((a, x) => a + x, 0)}</span>; } },
    { key: 'code', title: t('品番'), width: 76, readOnly: true, cellClassName: 'sku' },
    { key: 'price', title: t('仕入れ値'), width: 104, align: 'right', readOnly: true, valueFormatter: ({ value }) => Number(value).toLocaleString() },
    { key: 'order', title: t('発注数'), width: 88, align: 'right', pinned: bare ? undefined : 'right', editor: { type: 'number', min: 0, integer: true }, renderCell: bare ? undefined : ({ value }) => <span className="ord" data-on={value ? '' : undefined}>{value ? String(value) : '—'}</span> },
  ], [bare, en, t]);
  const g = <SpreadsheetGrid localeText={lang === 'en' ? localeTextEn : undefined}
    className={bare ? undefined : 'stock'} rows={rows} columns={columns} onRowsChange={setRows} rowKeyGetter={(r) => r.id}
    height={bare ? 400 : 9 * 46 + 38} rowHeight={bare ? undefined : 46} headerHeight={bare ? undefined : 38} rowHeaderWidth={bare ? undefined : 0}
    showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableColumnResize={bare} />;
  if (bare) return g;
  return (
    <div className="stock-app">{g}
      <div className="stock-foot">
        <button type="button" className="sub" disabled={!lack.length} onClick={() => setRows((p) => p.map((r) => (r.stock + r.coming < r.min && !r.order ? { ...r, order: r.max - r.stock - r.coming } : r)))}>{lack.length ? (en ? `Fill in ${lack.length} low items` : `足りない ${lack.length} 銘柄に必要な数を入れる`) : t('足りない銘柄はありません')}</button>
        <p role="status">{picked.length ? <><b>{yen(sum, en)}</b>{en ? `${picked.length} products, ${picked.reduce((a, r) => a + r.order!, 0)} bags` : `${picked.length} 銘柄、${picked.reduce((a, r) => a + r.order!, 0)} 袋`}</> : t('右の列に数を打つと、ここに合計が出ます')}</p>
        <button type="button" disabled={!picked.length} onClick={() => setRows((p) => p.map((r) => (r.order ? { ...r, coming: r.coming + r.order, order: null } : r)))}>{t('発注する')}</button>
      </div>
    </div>
  );
}