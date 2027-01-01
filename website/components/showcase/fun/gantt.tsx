'use client';

import { useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './gantt.css';
import type { SampleProps } from '../types';

type Job = { id: number; job: string; start: number; days: number; who: string; tone: string };
const SRC: [string, number, number, string, string][] = [
  ['地盤調査', 1, 2, '測量', 'sky'], ['根切り・砕石', 3, 3, '基礎', 'orange'], ['配筋', 6, 3, '基礎', 'orange'],
  ['コンクリート打設', 9, 2, '基礎', 'orange'], ['養生', 11, 5, '基礎', 'pale'], ['土台敷き', 16, 2, '大工', 'green'],
  ['上棟', 18, 1, '大工', 'red'], ['屋根工事', 19, 5, '板金', 'blue'], ['サッシ取付', 22, 3, '建具', 'sky'],
  ['外壁下地', 24, 5, '左官', 'blue'], ['電気配線', 23, 6, '電工', 'purple'], ['断熱材', 28, 4, '大工', 'green'], ['内装下地', 31, 5, '大工', 'green'],
];
const DAYS = Array.from({ length: 35 }, (_, i) => i + 1);
const TODAY = 20;
const WD = '月火水木金土日';

export default function Gantt({ bare }: SampleProps) {
  const [rows, setRows] = useState<Job[]>(() => SRC.map(([job, start, days, who, tone], id) => ({ id, job, start, days, who, tone })));
  const columns = useMemo<GridColumn<Job>[]>(() => [
    { key: 'job', title: '工程', width: bare ? 140 : 160, pinned: 'left' },
    { key: 'start', title: '開始日', width: 70, pinned: 'left', align: 'right', editor: { type: 'number', min: 1, max: 35, integer: true }, validationMode: 'reject' },
    { key: 'days', title: '日数', width: 60, pinned: 'left', align: 'right', editor: { type: 'number', min: 1, max: 35, integer: true }, validationMode: 'reject' },
    ...DAYS.map((d): GridColumn<Job> => ({
      key: `d${d}`, title: bare ? `${d}` : `${d}`, width: 38, align: 'center', readOnly: true,
      getValue: (r) => (r.start === d ? r.who : bare && d > r.start && d < r.start + r.days ? r.who : ''),
      ...(bare ? {} : {
        colSpan: ({ row }) => (row.start === d ? Math.min(row.days, 36 - d) : 1),
        cellClassName: `day${d % 7 === 6 ? ' sat' : d % 7 === 0 ? ' sun' : ''}${d === TODAY ? ' today' : ''}`,
        renderCell: ({ row }) => (row.start === d ? <span className="bar" data-tone={row.tone} data-one={row.days === 1 || undefined}>{row.who}{row.days > 2 && <small>{row.days} 日</small>}</span> : null),
        renderHeader: () => <span className={`dh${d === TODAY ? ' dh-today' : ''}`} data-w={d % 7}>{d}<small>{WD[(d - 1) % 7]}</small></span>,
      }),
    })),
  ], [bare]);
  return (
    <SpreadsheetGrid
      className={bare ? undefined : 'gantt'} rows={rows} columns={columns} onRowsChange={setRows} rowKeyGetter={(r) => r.id}
      columnGroups={bare ? undefined : [0, 1, 2, 3, 4].map((w) => ({ key: `w${w}`, title: `第 ${w + 1} 週`, children: DAYS.slice(w * 7, w * 7 + 7).map((d) => `d${d}`) }))}
      columnGroupHeaderHeight={34}
      height={bare ? 400 : 586} rowHeight={bare ? undefined : 38} headerHeight={bare ? undefined : 46} rowHeaderWidth={bare ? undefined : 0}
      showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableColumnResize={bare} enableRowHover={bare}
    />
  );
}