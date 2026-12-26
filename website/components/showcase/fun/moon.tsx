'use client';

import { useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './moon.css';
import type { SampleProps } from '../types';

const YEAR = 2027, SYN = 29.530588853;
const len = (m: number) => new Date(Date.UTC(YEAR, m + 1, 0)).getUTCDate();
const sin = (deg: number) => Math.sin((deg * Math.PI) / 180);
// 月と太陽の離れ具合(度)。0 が新月、180 が満月。大きな揺れの項だけを足した近似
function phase(utc: number) {
  const d = (utc - Date.UTC(2000, 0, 1, 12)) / 864e5;
  const D = 297.8502 + 12.19074912 * d, M = 357.5291 + 0.98560028 * d, L = 134.9634 + 13.06499295 * d;
  const v = D + 6.289 * sin(L) - 2.1 * sin(M) + 1.274 * sin(2 * D - L) + 0.658 * sin(2 * D) + 0.214 * sin(2 * L) + 0.11 * sin(D);
  return ((v % 360) + 360) % 360;
}
// 日本時間の正午のおおよその月齢
const age = (m: number, d: number) => (phase(Date.UTC(YEAR, m, d, 3)) / 360) * SYN;
const MONTHS_EN = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const NAMES_EN = ['New moon', 'First quarter', 'Full moon', 'Last quarter'];
const NAMES = ['新月', '上弦', '満月', '下弦'];
// その日(日本時間)のうちに新月・上弦・満月・下弦を迎えるか
const event = (m: number, d: number) => { const t = Date.UTC(YEAR, m, d) - 9 * 36e5; const from = phase(t), to = phase(t + 864e5); return NAMES.findIndex((_, i) => (i ? from < i * 90 && to >= i * 90 : from > to)); };
type Month = { m: number };
const name = (m: number, d: number, en: boolean) => (en ? NAMES_EN : NAMES)[event(m, d)] ?? (age(m, d) < SYN / 2 ? (en ? 'Waxing' : '満ちていく月') : en ? 'Waning' : '欠けていく月');
function lit(a: number) {
  const p = a / SYN, k = Math.cos(p * 2 * Math.PI) * 10;
  const outer = p < .5 ? 1 : 0;
  return `M12 2A10 10 0 0 ${outer} 12 22A${Math.abs(k).toFixed(2)} 10 0 0 ${(p < .5 ? k > 0 : k < 0) ? 0 : 1} 12 2Z`;
}
const Disc = ({ m, d }: { m: number; d: number }) => <svg viewBox="0 0 24 24" className="moon-disc" data-full={event(m, d) === 2 || undefined} aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d={lit(age(m, d))} /></svg>;

export default function Moon({ bare, lang }: SampleProps) {
  const en = lang === 'en';
  const [at, setAt] = useState({ m: 0, d: 1 });
  const rows = useMemo<Month[]>(() => Array.from({ length: 12 }, (_, m) => ({ m })), []);
  const columns = useMemo<GridColumn<Month>[]>(() => [
    { key: 'm', title: en ? 'Month' : '月', width: 58, renderHeader: bare ? undefined : () => null, pinned: 'left', getValue: (r) => (en ? MONTHS_EN[r.m]! : `${r.m + 1} 月`) },
    ...Array.from({ length: 31 }, (_, i): GridColumn<Month> => ({
      key: `d${i + 1}`, title: String(i + 1), width: bare ? 58 : 28, flex: bare ? undefined : 1, minWidth: bare ? 58 : 26, align: 'center',
      getValue: (r) => (i < len(r.m) ? age(r.m, i + 1).toFixed(1) : ''),
      renderCell: bare ? undefined : ({ row }) => (i < len(row.m) ? <Disc m={row.m} d={i + 1} /> : null),
    })),
  ], [bare, en]);
  const a = age(at.m, at.d);
  return (
    <div className={bare ? undefined : 'moon-poster'}>
      {!bare && <div className="moon-now" aria-live="polite"><Disc m={at.m} d={at.d} /><p><b>{en ? `${MONTHS_EN[at.m]} ${at.d}, ${YEAR}` : `${YEAR} 年 ${at.m + 1} 月 ${at.d} 日`}</b><span>{name(at.m, at.d, en)}</span><small>{en ? `About ${a.toFixed(1)} days old` : `月齢 およそ ${a.toFixed(1)}`}</small></p></div>}
      <SpreadsheetGrid className={bare ? undefined : 'moon'} rows={rows} columns={columns} rowKeyGetter={(r) => r.m} readOnly
        height={bare ? 400 : 28 + 12 * 40} rowHeight={bare ? undefined : 40} headerHeight={bare ? undefined : 28} rowHeaderWidth={bare ? undefined : 0}
        showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableColumnResize={bare} enableRowHover={bare}
        onActiveCellChange={(cell) => { const d = Number(cell?.columnKey.slice(1)); if (cell && d && d <= len(cell.row.m)) setAt({ m: cell.row.m, d }); }} />
    </div>
  );
}