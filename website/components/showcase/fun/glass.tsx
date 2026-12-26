'use client';

import { useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './glass.css';
import type { SampleProps } from '../types';

type City = { id: number; city: string; sky: string; now: number; low: number; high: number; rain: number; wind: number; alert: boolean };
const SRC: [string, string, number, number, number, number, number, boolean][] = [
  ['札幌', '雪', -3, -7, 0, 80, 5, true], ['仙台', '晴れ', 4, -1, 8, 10, 3, false], ['新潟', '雪', 1, -1, 4, 70, 9, true],
  ['東京', '晴れ', 9, 3, 13, 0, 2, false], ['名古屋', 'くもり', 7, 2, 11, 20, 4, false], ['大阪', 'くもり', 8, 4, 12, 30, 3, false],
  ['高松', '晴れ', 9, 4, 13, 10, 2, false], ['福岡', '雨', 10, 7, 12, 60, 6, true], ['鹿児島', '雨', 13, 9, 16, 50, 4, false], ['那覇', '晴れ', 20, 17, 23, 10, 7, false],
];
const MIN = -8, MAX = 24;
const pct = (v: number) => ((v - MIN) / (MAX - MIN)) * 100;
function Sky({ k }: { k: string }) {
  const cloud = <path d="M8 24a5.5 5.5 0 0 1 .6-11A7.5 7.5 0 0 1 23 11.5 6.3 6.3 0 0 1 23.5 24Z" fill="#fff" />;
  return <svg className="sky" viewBox="0 0 32 34" aria-hidden="true">
    {k === '晴れ' ? <><circle cx="16" cy="17" r="7" fill="#ffd53d" />{Array.from({ length: 8 }, (_, i) => <path key={i} d="M16 3.5v4" stroke="#ffd53d" strokeWidth="2.6" strokeLinecap="round" transform={`rotate(${i * 45} 16 17)`} />)}</> : cloud}
    {k === '雨' && <path d="m11 27-1.5 4M17 27l-1.5 4M23 27l-1.5 4" stroke="#8fe0ff" strokeWidth="2.4" strokeLinecap="round" />}
    {k === '雪' && [10, 16, 22].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 31 : 28.5} r="1.7" fill="#fff" />)}
  </svg>;
}

export default function Glass({ bare }: SampleProps) {
  const [rows, setRows] = useState<City[]>(() => SRC.map(([city, sky, now, low, high, rain, wind, alert], id) => ({ id, city, sky, now, low, high, rain, wind, alert })));
  const columns = useMemo<GridColumn<City>[]>(() => [
    { key: 'city', title: '街', width: bare ? 110 : 140, readOnly: true },
    { key: 'sky', title: '空もよう', width: 130, readOnly: true, filterType: 'set', renderCell: bare ? undefined : ({ value }) => <span className="sky-cell"><Sky k={String(value)} />{String(value)}</span> },
    { key: 'now', title: 'いま', width: 84, align: 'right', readOnly: true, cellClassName: bare ? undefined : 'now', valueFormatter: ({ value }) => `${value}°` },
    { key: 'range', title: '最低と最高', width: 270, flex: 1.4, minWidth: 230, readOnly: true, getValue: (r) => `${r.low}° / ${r.high}°`,
      renderCell: bare ? undefined : ({ row }) => <span className="range"><small>{row.low}°</small><span className="tube"><i style={{ left: `${pct(row.low)}%`, right: `${100 - pct(row.high)}%`, backgroundSize: `${100 / ((row.high - row.low) / (MAX - MIN))}% 100%`, backgroundPosition: `${(pct(row.low) / Math.max(1, 100 - (pct(row.high) - pct(row.low)))) * 100}% 0` }} /><b style={{ left: `${pct(row.now)}%` }} /></span><small>{row.high}°</small></span> },
    { key: 'rain', title: '降水', width: 90, align: 'right', readOnly: true, valueFormatter: ({ value }) => `${value}%` },
    { key: 'wind', title: '風', width: 100, align: 'right', readOnly: true, valueFormatter: ({ value }) => `${value} m/s` },
    { key: 'alert', title: '通知', width: 96, align: 'center', editor: { type: 'checkbox' }, renderCell: bare ? undefined : ({ value }) => <span className="switch" data-on={value ? '' : undefined}><i /></span> },
  ], [bare]);
  const grid = (
    <SpreadsheetGrid
      className={bare ? undefined : 'glass'} rows={rows} columns={columns} onRowsChange={setRows} rowKeyGetter={(r) => r.id}
      height={bare ? 400 : 602} rowHeight={bare ? undefined : 54} headerHeight={bare ? undefined : 48} rowHeaderWidth={bare ? undefined : 0}
      showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableRowHover hoverHighlight="row"
      onCellClick={bare ? undefined : ({ row, columnKey }) => { if (columnKey === 'alert') setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, alert: !r.alert } : r))); }}
    />
  );
  if (bare) return grid;
  return (
    <div className="glass-scene">
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        {/* 縁で背景が曲がる屈折。Chromium だけに効き、ほかのブラウザではぼかしだけになる */}
        <filter id="lens" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".006 .009" numOctaves="2" seed="7" result="n" /><feGaussianBlur in="n" stdDeviation="3" result="s" /><feDisplacementMap in="SourceGraphic" in2="s" scale="70" xChannelSelector="R" yChannelSelector="G" /></filter>
      </svg>
      <div className="orbs" aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="glass-slab">{grid}</div>
    </div>
  );
}