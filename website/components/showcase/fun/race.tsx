'use client';

import { useEffect, useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './race.css';
import type { SampleProps } from '../types';

type Car = { id: string; pos: number; move: number; no: number; name: string; team: string; color: string; gap: number; last: number; s1: number; s2: number; s3: number; tyre: string; hist: number[] };
const SRC: [number, string, string, string, string][] = [
  [27, '早瀬 迅', 'アオバ', '#0a7cff', 'S'], [8, 'M. ロレンツ', 'ヴェルデ', '#00a676', 'M'],
  [51, '久我 蓮', 'アオバ', '#0a7cff', 'S'], [14, 'I. ハルト', 'ノルド', '#7a3cff', 'H'],
  [3, '鷹野 晴', 'カグラ', '#ff8a00', 'M'], [77, 'T. モーガン', 'ヴェルデ', '#00a676', 'S'],
  [19, '橘 透', 'シロガネ', '#8d99a6', 'H'], [42, 'L. サントス', 'カグラ', '#ff8a00', 'M'],
  [6, '三雲 岳', 'ノルド', '#7a3cff', 'M'], [90, 'K. ベルク', 'シロガネ', '#8d99a6', 'H'],
];
const START: Car[] = SRC.map(([no, name, team, color, tyre], i) => ({
  id: String(no), pos: i + 1, move: [1, -1, 0, 2, 0, -2, 0, 0, 1, -1][i]!, no, name, team, color, tyre,
  gap: i === 0 ? 0 : +(i * 1.7 + (i * i) / 9).toFixed(3), last: 78.2 + ((i * 7) % 9) / 10 + 0.117,
  s1: (i * 5) % 7, s2: (i * 3 + 1) % 7, s3: (i * 4 + 2) % 7,
  hist: Array.from({ length: 9 }, (_, k) => Math.max(1, Math.min(10, i + 1 + (((i + 2) * (9 - k)) % 5) - 2))).concat(i + 1),
}));
function tick(prev: Car[]): Car[] {
  const next = prev.slice();
  const at = 1 + Math.floor(Math.random() * (next.length - 1));
  [next[at - 1], next[at]] = [next[at]!, next[at - 1]!];
  let gap = 0;
  return next.map((car, i) => {
    gap = i === 0 ? 0 : gap + 0.3 + Math.random() * 2.6;
    const r = () => Math.floor(Math.random() * 7);
    return { ...car, pos: i + 1, move: car.pos - (i + 1), gap: +gap.toFixed(3), last: 78.1 + Math.random() * 1.6, s1: r(), s2: r(), s3: r(), hist: [...car.hist.slice(1), i + 1] };
  });
}
const lap = (v: number) => `${Math.floor(v / 60)}:${(v % 60).toFixed(3).padStart(6, '0')}`;
const Sector = ({ v }: { v: number }) => <i data-s={v === 0 ? 'best' : v < 4 ? 'good' : 'slow'} />;

/** stage: 0 素のまま / 1 色 / 2 線と文字 / 3 セルの中身 / 4 動き */
export default function Race({ bare, stage = 4 }: SampleProps) {
  const level = bare ? 0 : stage;
  const [rows, setRows] = useState(START);
  useEffect(() => {
    if (level > 0 && level < 4) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setRows(tick), 2400);
    return () => clearInterval(t);
  }, [level]);
  const rich = level >= 3;
  const columns = useMemo<GridColumn<Car>[]>(() => [
    { key: 'pos', title: '順位', width: rich ? 74 : 70, pinned: 'left', align: rich ? 'center' : 'right',
      renderCell: rich ? ({ value }) => <b className="pos">{String(value)}</b> : undefined },
    { key: 'name', title: 'ドライバー', width: rich ? 230 : 150, flex: 1.4, minWidth: rich ? 210 : 140,
      renderCell: rich ? ({ row }) => <span className="driver" style={{ '--team': row.color } as React.CSSProperties}><em>{row.no}</em><span><b>{row.name}</b><small>{row.team}</small></span></span> : undefined },
    { key: 'move', title: '変動', width: 76, align: 'center',
      renderCell: rich ? ({ value }) => { const v = Number(value); return <span className="move" data-d={Math.sign(v)}>{v === 0 ? '–' : `${v > 0 ? '▲' : '▼'}${Math.abs(v)}`}</span>; } : undefined },
    { key: 'gap', title: '先頭との差', width: 130, flex: 1, minWidth: 110, align: 'right', valueFormatter: ({ value }) => (value === 0 ? 'トップ' : `+${Number(value).toFixed(3)}`) },
    { key: 'last', title: '前の周', width: 120, flex: .8, minWidth: 106, align: 'right', valueFormatter: ({ value }) => lap(Number(value)) },
    ...(rich ? [{ key: 'sectors', title: '区間', width: 130, flex: .8, minWidth: 110, getValue: (r: Car) => `${r.s1}-${r.s2}-${r.s3}`, renderCell: ({ row }: { row: Car }) => <span className="sectors"><Sector v={row.s1} /><Sector v={row.s2} /><Sector v={row.s3} /></span> } as GridColumn<Car>] : [
      { key: 's1', title: '区間 1', width: 76, align: 'right' }, { key: 's2', title: '区間 2', width: 76, align: 'right' }] as GridColumn<Car>[]),
    { key: 'hist', title: '順位の動き', width: 150, flex: 1, minWidth: 130, getValue: (r) => r.hist.join(' '),
      renderCell: rich ? ({ row }) => <svg className="hist" viewBox="0 0 90 22" preserveAspectRatio="none"><polyline points={row.hist.map((p, i) => `${i * 10},${p * 2}`).join(' ')} style={{ stroke: row.color }} /></svg> : undefined },
    { key: 'tyre', title: 'タイヤ', width: 76, align: 'center',
      renderCell: rich ? ({ value }) => <span className="tyre" data-t={String(value)}>{String(value)}</span> : undefined },
  ], [rich]);
  return (
    <SpreadsheetGrid
      className={level === 0 ? undefined : `race race-${level}`}
      rows={rows} columns={columns} rowKeyGetter={(r) => r.id} readOnly
      height={level < 2 ? 400 : 554} rowHeight={level < 2 ? undefined : 51} headerHeight={level < 2 ? undefined : 40}
      rowHeaderWidth={level < 2 ? undefined : 0} showTopBar={level === 0} showBottomBar={level < 2}
      animateRows={level === 4 || level === 0}
    />
  );
}