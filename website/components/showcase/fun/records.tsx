'use client';

import { useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './records.css';
import type { SampleProps } from '../types';

type Disc = { id: number; title: string; artist: string; year: number; genre: string; minutes: number; price: number; stock: number };
const SRC: [string, string, number, string, number, number, number][] = [
  ['深夜、環状線で', '灯下カルテット', 1974, 'ジャズ', 41, 6800, 1], ['Paper Lanterns', 'Mio Hartwell', 1981, 'シティポップ', 38, 4200, 3],
  ['水平線の設計', '余白楽団', 1996, 'アンビエント', 62, 5400, 2], ['Second Orbit', 'The Low Tides', 1969, 'ロック', 36, 9800, 1],
  ['猫と計算機', '三角ノイズ', 1983, 'テクノ', 44, 7300, 2], ['Green Room Tapes', 'O. Bellamy', 1972, 'ソウル', 40, 5900, 4],
  ['冬の台所', '佐波 ひより', 2004, 'フォーク', 47, 3200, 6], ['Tiny Machines', 'Kestrel', 2011, 'テクノ', 52, 2800, 5],
];
// ジャケットは番号から描く
function Cover({ n }: { n: number }) {
  const P = [['#12355b', '#f7c548', '#f2f2f2'], ['#ff6f59', '#254441', '#ffe5d9'], ['#cfe8ef', '#31708e', '#ffffff'], ['#1d1a26', '#f25f5c', '#ffe066'], ['#f4d35e', '#d1495b', '#22223b'], ['#2d6a4f', '#d8f3dc', '#ffb703'], ['#e9ecef', '#bc4749', '#6c757d'], ['#5f0f40', '#fb8b24', '#9ad4d6']][n % 8]!;
  const [a, b, c] = P;
  const art = [
    <><circle cx="58" cy="42" r="24" fill={b} />{[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={i * 17} y={70 - ((i * 13) % 26)} width="14" height="60" fill={c} opacity=".9" />)}</>,
    <>{[0, 1, 2].map((i) => <ellipse key={i} cx={22 + i * 28} cy={38 + i * 12} rx="13" ry="18" fill={i === 1 ? c : b} />)}<rect y="84" width="100" height="16" fill={b} /></>,
    <>{[0, 1, 2, 3, 4, 5, 6].map((i) => <rect key={i} y={30 + i * 11} width="100" height={2 + i * 1.2} fill={i % 2 ? c : b} />)}</>,
    <>{[44, 33, 22, 11].map((r, i) => <circle key={r} cx="50" cy="50" r={r} fill={i % 2 ? c : b} />)}</>,
    <><path d="M20 78 20 26 38 42 62 42 80 26 80 78Z" fill={b} />{[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={33 + (i % 3) * 13} y={52 + Math.floor(i / 3) * 12} width="8" height="8" fill={c} />)}</>,
    <><path d="M0 100C10 40 60 90 100 10V100Z" fill={b} /><circle cx="28" cy="28" r="14" fill={c} /></>,
    <><path d="M22 56h50v18a14 14 0 0 1-14 14H36a14 14 0 0 1-14-14Z" fill={b} /><path d="M36 46c-6-10 6-12 0-24M50 46c-6-10 6-12 0-24" stroke={c} strokeWidth="4" fill="none" /></>,
    <>{Array.from({ length: 16 }, (_, i) => <path key={i} d="M0 0h20L0 20Z" transform={`translate(${10 + (i % 4) * 21} ${10 + Math.floor(i / 4) * 21})`} fill={(i * 5) % 3 ? b : c} />)}</>,
  ][n % 8];
  return <svg className="cover" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill={a} />{art}</svg>;
}
const Groove = ({ n }: { n: number }) => <svg className="groove" viewBox="0 0 168 40" preserveAspectRatio="none" aria-hidden="true">{Array.from({ length: 42 }, (_, i) => { const h = 5 + Math.abs(Math.sin((i + n * 3) * 0.7) * Math.cos((i * (n + 2)) * 0.19)) * 34; return <rect key={i} x={i * 4} y={20 - h / 2} width="2" height={h} />; })}</svg>;

export default function Records({ bare }: SampleProps) {
  const [rows, setRows] = useState<Disc[]>(() => SRC.map(([title, artist, year, genre, minutes, price, stock], id) => ({ id, title, artist, year, genre, minutes, price, stock })));
  const columns = useMemo<GridColumn<Disc>[]>(() => [
    { key: 'title', title: '題名', width: 340, flex: 1.7, minWidth: bare ? 160 : 310, renderCell: bare ? undefined : ({ row }) => <span className="disc"><span className="sleeve"><Cover n={row.id} /></span><span><b>{row.title}</b><small>{row.artist}</small></span></span> },
    ...(bare ? [{ key: 'artist', title: '演奏', width: 140, flex: 1 } as GridColumn<Disc>] : []),
    { key: 'year', title: '発売', width: 90, align: bare ? 'right' : 'left', editor: { type: 'number' }, cellClassName: bare ? undefined : 'year' },
    { key: 'genre', title: 'ジャンル', width: 130, filterType: 'set' },
    { key: 'minutes', title: '収録', width: 190, flex: 1, minWidth: 170, align: bare ? 'right' : 'left', readOnly: true, valueFormatter: ({ value }) => `${value} 分`, renderCell: bare ? undefined : ({ row }) => <span className="play"><Groove n={row.id} />{row.minutes} 分</span> },
    { key: 'stock', title: '在庫', width: 90, align: bare ? 'right' : 'left', editor: { type: 'number', min: 0, integer: true }, renderCell: bare ? undefined : ({ value }) => (Number(value) === 1 ? <span className="lastone">最後の 1 枚</span> : `${value} 枚`) },
    { key: 'price', title: '値段', width: 146, align: 'right', editor: { type: 'number', min: 0 }, cellClassName: bare ? undefined : 'price', valueFormatter: ({ value }) => `¥${Number(value).toLocaleString()}` },
  ], [bare]);
  return (
    <SpreadsheetGrid
      className={bare ? undefined : 'records'} rows={rows} columns={columns} onRowsChange={setRows} rowKeyGetter={(r) => r.id}
      height={bare ? 340 : 560} rowHeight={bare ? undefined : 116} headerHeight={bare ? undefined : 44} rowHeaderWidth={bare ? undefined : 0}
      showTopBar={bare} showBottomBar={bare}
    />
  );
}