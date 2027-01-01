'use client';

import { useEffect, useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './station.css';
import type { SampleProps } from '../types';

type Train = { slot: number; time: string; kind: string; dest: string; via: string; cars: string; track: string; note: string };
const DEST: [string, string, string, string, string][] = [
  ['特急', '霧ヶ峰口', '湖畔温泉', '10', '全席指定'], ['各停', '海見台', '砂町', '6', ''],
  ['快速', '星待', '学園前 若葉', '8', ''], ['急行', '白鷺港', '砂町 灯台下', '8', '後ろ 2 両切離し'],
  ['各停', '若葉', '', '6', ''], ['特急', '奥多羅木', '霧ヶ峰口', '10', '全席指定'],
  ['快速', '海見台', '砂町', '8', '海側が空いています'], ['各停', '灯台下', '', '4', ''],
  ['急行', '湖畔温泉', '学園前', '8', ''], ['各停', '砂町', '', '6', '回送の後に入線'],
];
const COUNT = 8;
const board = (from: number): Train[] => Array.from({ length: COUNT }, (_, slot) => {
  const n = from + slot;
  const [kind, dest, via, cars, note] = DEST[n % DEST.length]!;
  const min = 17 * 60 + 42 + n * 4 + (n % 3);
  return { slot, kind, dest, via, cars, note, track: String((n * 3) % 6 + 1), time: `${Math.floor(min / 60) % 24}:${String(min % 60).padStart(2, '0')}` };
});
// 1 文字 1 枚。文字が変わった札だけがめくれる(key が変わって描き直される)
const Flaps = ({ text, size }: { text: string; size: number }) => (
  <span className="flaps" role="img" aria-label={text}>
    {Array.from({ length: size }, (_, i) => { const c = [...text][i] ?? ''; return <span className="flap" key={i}><i key={c} style={{ animationDelay: `${i * 45}ms` }}>{c}</i></span>; })}
  </span>
);

export default function Station({ bare, lang }: SampleProps) {
  const en = lang === 'en';
  const [from, setFrom] = useState(0);
  const [auto, setAuto] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const rows = useMemo(() => board(from), [from]);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setFrom((v) => v + 1), 5200);
    return () => clearInterval(t);
  }, [auto]);
  const columns = useMemo<GridColumn<Train>[]>(() => {
    const flap = (size: number) => (bare ? {} : { renderCell: ({ value }: { value: unknown }) => <Flaps text={String(value)} size={size} /> });
    return [
      { key: 'time', title: '発車', width: bare ? 90 : 176, ...flap(5) },
      { key: 'kind', title: '種別', width: bare ? 90 : 104, renderCell: bare ? undefined : ({ value }) => <span className="kind" data-k={String(value)}><i key={String(value)}>{String(value)}</i></span> },
      { key: 'dest', title: '行き先', width: bare ? 130 : 188, ...flap(5) },
      { key: 'via', title: '途中の駅', width: 170, flex: 1, minWidth: 150 },
      { key: 'track', title: 'のりば', width: 86, align: 'center', ...flap(1) },
      { key: 'cars', title: '両数', width: 90, align: 'center', ...flap(2) },
      { key: 'note', title: 'お知らせ', width: 190, flex: 1.1, minWidth: 180 },
    ] as GridColumn<Train>[];
  }, [bare]);
  return (
    <div className="station-box">
      <SpreadsheetGrid
        className={bare ? undefined : 'station'} rows={rows} columns={columns} rowKeyGetter={(r) => r.slot} readOnly
        height={bare ? 340 : 540} rowHeight={bare ? undefined : 62} headerHeight={bare ? undefined : 42} rowHeaderWidth={bare ? undefined : 0}
        showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} animateRows={bare}
      />
      <div className="station-ctl"><button type="button" onClick={() => setFrom((v) => v + 1)}>{en ? 'Send off the next train' : '次の電車を発車させる'}</button><button type="button" onClick={() => setAuto((v) => !v)}>{auto ? (en ? 'Stop flipping automatically' : '自動でめくるのを止める') : (en ? 'Flip automatically' : '自動でめくる')}</button></div>
    </div>
  );
}