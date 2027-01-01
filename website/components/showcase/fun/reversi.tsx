'use client';

import { useEffect, useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './reversi.css';
import type { SampleProps } from '../types';

type Row = { id: number } & Record<`c${number}`, string>;
const N = [0, 1, 2, 3, 4, 5, 6, 7];
const ME = '黒', CPU = '白';
const start = (): Row[] => N.map((id) => ({ id, ...Object.fromEntries(N.map((c) => [`c${c}`, (id === 3 && c === 4) || (id === 4 && c === 3) ? ME : (id === 3 && c === 3) || (id === 4 && c === 4) ? CPU : ''])) }) as Row);
const at = (rows: Row[], r: number, c: number) => rows[r]?.[`c${c}`];
function flips(rows: Row[], r: number, c: number, who: string): [number, number][] {
  if (at(rows, r, c) !== '') return [];
  const out: [number, number][] = [];
  for (const dr of [-1, 0, 1]) for (const dc of [-1, 0, 1]) {
    if (!dr && !dc) continue;
    const line: [number, number][] = [];
    let y = r + dr, x = c + dc;
    while (at(rows, y, x) && at(rows, y, x) !== who) { line.push([y, x]); y += dr; x += dc; }
    if (at(rows, y, x) === who) out.push(...line);
  }
  return out;
}
const place = (rows: Row[], r: number, c: number, who: string) => { const hit = [...flips(rows, r, c, who), [r, c]]; return rows.map((row, y) => { const mine = hit.filter(([hy]) => hy === y); return mine.length ? { ...row, ...Object.fromEntries(mine.map(([, x]) => [`c${x}`, who])) } as Row : row; }); };
const moves = (rows: Row[], who: string) => N.flatMap((r) => N.flatMap((c) => { const n = flips(rows, r, c, who).length; return n ? [{ r, c, n }] : []; }));
const WORTH = [[90, -20, 9, 6, 6, 9, -20, 90], [-20, -35, 1, 1, 1, 1, -35, -20]];
const worth = (r: number, c: number) => (r === 0 || r === 7 ? WORTH[0]![c]! : r === 1 || r === 6 ? WORTH[1]![c]! : c === 0 || c === 7 ? WORTH[0]![r]! : c === 1 || c === 6 ? WORTH[1]![r]! : 2);
const count = (rows: Row[], who: string) => rows.reduce((s, row) => s + N.filter((c) => row[`c${c}`] === who).length, 0);

export default function Reversi({ bare, lang }: SampleProps) {
  const en = lang === 'en';
  const [rows, setRows] = useState(start);
  const [turn, setTurn] = useState(ME);
  const mine = moves(rows, ME), theirs = moves(rows, CPU);
  const over = !mine.length && !theirs.length;
  const now = over ? '' : turn === ME ? (mine.length ? ME : CPU) : theirs.length ? CPU : ME;
  const b = count(rows, ME), w = count(rows, CPU);
  useEffect(() => {
    if (now !== CPU) return;
    const t = setTimeout(() => {
      const best = moves(rows, CPU).sort((p, q) => worth(q.r, q.c) + q.n - worth(p.r, p.c) - p.n)[0];
      if (best) setRows(place(rows, best.r, best.c, CPU));
      setTurn(ME);
    }, 850);
    return () => clearTimeout(t);
  }, [now, rows]);
  const put = (r: number, c: number) => { if (now !== ME || !flips(rows, r, c, ME).length) return; setRows(place(rows, r, c, ME)); setTurn(CPU); };
  const columns = useMemo<GridColumn<Row>[]>(() => N.map((c) => ({
    key: `c${c}`, title: 'abcdefgh'[c]!, width: bare ? 60 : 66, flex: bare ? undefined : 1, minWidth: 40, align: 'center' as const, readOnly: true,
    renderCell: bare ? undefined : ({ row, value }: { row: Row; value: unknown }) => value
      ? <span className="disc-3d" data-c={String(value)} role="img" aria-label={String(value)} />
      : now === ME && flips(rows, row.id, c, ME).length ? <span className="hint" role="img" aria-label={en ? 'Playable' : '置ける'} /> : null,
  })), [bare, en, rows, now]);
  return (
    <div className={bare ? undefined : 'table-top'}>
      <SpreadsheetGrid className={bare ? undefined : 'reversi'} rows={rows} columns={columns} rowKeyGetter={(r) => r.id} readOnly enableRangeSelection={bare}
        height={bare ? 400 : 66 * 8} rowHeight={bare ? undefined : 66} headerHeight={bare ? undefined : 0} rowHeaderWidth={bare ? undefined : 0}
        showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableRowHover={bare}
        onCellClick={({ row, columnKey }) => put(row.id, Number(columnKey.slice(1)))} />
      {!bare && <div className="score" aria-live="polite">
        <p><b>{b}</b>{en ? 'You (black)' : 'あなた(黒)'}</p><p><b>{w}</b>{en ? 'Computer (white)' : 'コンピューター(白)'}</p>
        <strong>{over ? (b === w ? (en ? 'It’s a draw.' : '引き分けです。') : b > w ? (en ? 'You win.' : 'あなたの勝ちです。') : en ? 'The computer wins.' : 'コンピューターの勝ちです。') : now === ME ? (en ? 'Play on a dotted square.' : '点のあるますに置けます。') : en ? 'Thinking…' : '考えています…'}</strong>
        <button type="button" onClick={() => { setRows(start()); setTurn(ME); }}>{en ? 'Start over' : '最初から'}</button>
      </div>}
    </div>
  );
}