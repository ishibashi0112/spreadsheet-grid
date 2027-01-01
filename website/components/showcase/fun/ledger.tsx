'use client';

import { useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './ledger.css';
import type { SampleProps } from '../types';

type Line = { id: number; date: string; memo: string; account: string; income: number | null; cost: number | null; balance: number };
const SRC: [string, string, string, number | null, number | null][] = [
  ['12/1', '前月より繰越', '繰越', 184200, null], ['12/2', '米 5kg・味噌', '食費', null, 4380], ['12/5', '電気料金', '光熱費', null, 8914],
  ['12/8', '切手・封筒', '通信費', null, 1260], ['12/10', '古書の売上', '雑収入', 12500, null], ['12/14', '灯油 18L', '光熱費', null, 2140],
  ['12/18', '歳暮 2 件', '交際費', null, 9720], ['12/22', '柚子・南瓜', '食費', null, 860], ['12/25', '給与', '給与', 268000, null],
  ['12/28', '餅・黒豆・数の子', '食費', null, 7450], ['12/30', '年越しそば', '食費', null, 1180],
];
const settle = (rows: Line[]) => { let sum = 0; return rows.map((r) => { sum += (r.income ?? 0) - (r.cost ?? 0); return r.balance === sum ? r : { ...r, balance: sum }; }); };
// 金額は 1 けた 1 ます
const Digits = ({ value }: { value: number | null }) => { const s = value == null ? '' : String(Math.abs(value)); return <span className="digits" data-minus={(value ?? 0) < 0 || undefined}>{Array.from({ length: 7 }, (_, i) => <i key={i}>{s[s.length - 7 + i] ?? ''}</i>)}</span>; };
const Units = ({ title }: { title: string }) => <span className="units"><b>{title}</b><span>{[...'百十万千百十円'].map((u, i) => <i key={i}>{u}</i>)}</span></span>;

export default function Ledger({ bare }: SampleProps) {
  const [rows, setRows] = useState<Line[]>(() => settle(SRC.map(([date, memo, account, income, cost], id) => ({ id, date, memo, account, income, cost, balance: 0 }))));
  const columns = useMemo<GridColumn<Line>[]>(() => {
    const yen = (key: 'income' | 'cost' | 'balance', title: string): GridColumn<Line> => ({
      key, title, width: bare ? 120 : 168, align: 'right', editor: { type: 'number', min: 0, integer: true }, readOnly: key === 'balance',
      aggFunc: key === 'balance' ? undefined : 'sum',
      ...(bare ? { valueFormatter: ({ value }) => (value == null ? '' : Number(value).toLocaleString()) } : {
        cellClassName: `yen ${key}`, headerClassName: 'yen-h',
        renderCell: ({ value }) => <Digits value={value as number | null} />, renderHeader: () => <Units title={title} />,
      }),
    });
    return [
      { key: 'date', title: '日付', width: 74, align: 'center' },
      { key: 'account', title: '科目', width: 92, align: 'center' },
      { key: 'memo', title: '摘要', width: 200, flex: 1, minWidth: 170 },
      yen('income', '収入'), yen('cost', '支出'), yen('balance', '差引残高'),
    ];
  }, [bare]);
  return (
    <SpreadsheetGrid
      className={bare ? undefined : 'ledger'} rows={rows} columns={columns} onRowsChange={(next) => setRows(settle(next))} rowKeyGetter={(r) => r.id}
      height={bare ? 400 : 526} rowHeight={bare ? undefined : 38} headerHeight={bare ? undefined : 60} rowHeaderWidth={bare ? undefined : 0}
      showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} fillHandle
      totalRow={bare ? { label: '合計' } : { height: 44, label: '計', values: { memo: '十二月 計', balance: rows.at(-1)?.balance }, renderCell: ({ column, value, text }) => (typeof value === 'number' ? <Digits value={value} /> : text && column.key === 'memo' ? <b>{text}</b> : text) }}
    />
  );
}