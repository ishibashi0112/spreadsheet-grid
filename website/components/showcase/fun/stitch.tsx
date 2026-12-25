'use client';

import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import './stitch.css';
import type { SampleProps } from '../types';

const HALF = [
  '..............', '.r...r...r...r', '..r.r.r.r.r.r.', '...r...r...r..', '..............',
  '.............g', 'w...w.......gg', '...........ggg', '..w...w...gggg', '.........ggggg',
  'w....w.....ggg', '..........gggg', '...w...w.ggggg', '........gggggg', '.w........bbbb',
  '.............n', 'bbbbbbbbbbbbbb', '..............', '...y...y...y..', '..yyy.yyy.yyy.', '...y...y...y..', '..............',
];
type Line = { id: number } & Record<`c${number}`, string>;
const W = 28;
const blank = (id: number) => ({ id, ...Object.fromEntries(Array.from({ length: W }, (_, i) => [`c${i}`, ''])) }) as Line;
const pattern = (): Line[] => HALF.map((h, id) => { const full = h + [...h].reverse().join(''); return { id, ...Object.fromEntries([...full].map((c, i) => [`c${i}`, c === '.' ? '' : c])) } as Line; });
const THREADS: [string, string, string][] = [['r', '赤', 'Red'], ['g', '緑', 'Green'], ['y', 'からし', 'Mustard'], ['w', '白', 'White'], ['b', '紺', 'Navy'], ['n', '茶', 'Brown']];

export default function Stitch({ bare, lang }: SampleProps) {
  const en = lang === 'en';
  const [rows, setRows] = useState(pattern);
  const grid = useRef<SpreadsheetGridHandle<Line>>(null);
  const sew = (color: string) => {
    const ranges = (grid.current?.getSelectionRanges() ?? []).flatMap((s) => (s.type === 'cell' ? [s.range] : []));
    setRows((prev) => prev.map((row, r) => {
      const next = { ...row };
      for (const { start, end } of ranges) {
        if (r < Math.min(start.row, end.row) || r > Math.max(start.row, end.row)) continue;
        for (let c = Math.min(start.col, end.col); c <= Math.max(start.col, end.col); c++) next[`c${c}`] = color;
      }
      return next;
    }));
    grid.current?.focus();
  };
  const columns = useMemo<GridColumn<Line>[]>(() => Array.from({ length: W }, (_, i) => ({
    key: `c${i}`, title: String(i + 1), width: bare ? 44 : 30, flex: bare ? undefined : 1, minWidth: bare ? 44 : 24, align: 'center' as const,
    renderCell: bare ? undefined : ({ value }: { value: unknown }) => (value ? <svg className={`x ${String(value)}`} viewBox="0 0 20 20" aria-label={THREADS.find(([k]) => k === value)?.[en ? 2 : 1]}><path d="m3 3 14 14" /><path className="top" d="M17 3 3 17" /></svg> : null),
  })), [bare, en]);
  return (
    <div className={bare ? undefined : 'hoop'}>
      <SpreadsheetGrid ref={grid} className={bare ? undefined : 'stitch'} rows={rows} columns={columns} onRowsChange={setRows} rowKeyGetter={(r) => r.id} fillHandle
        height={bare ? 400 : 22 * 26} rowHeight={bare ? undefined : 26} headerHeight={bare ? undefined : 0} rowHeaderWidth={bare ? undefined : 0}
        showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableRowHover={bare} />
      {!bare && <div className="threads">
        {THREADS.map(([k, ja, english]) => <button type="button" key={k} onClick={() => sew(k)}><i className={k} />{en ? english : ja}</button>)}
        <button type="button" onClick={() => sew('')}><i />{en ? 'Unpick' : 'ほどく'}</button>
        <button type="button" onClick={() => setRows(HALF.map((_, i) => blank(i)))}>{en ? 'Bare cloth' : '布だけにする'}</button>
        <button type="button" onClick={() => setRows(pattern())}>{en ? 'Restore the pattern' : '図案に戻す'}</button>
      </div>}
    </div>
  );
}