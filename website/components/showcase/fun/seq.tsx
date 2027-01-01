'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './seq.css';
import type { SampleProps } from '../types';

type Track = { id: string; name: string; hue: string; freq?: number } & Record<`s${number}`, boolean>;
const STEPS = Array.from({ length: 16 }, (_, i) => i);
const make = (id: string, name: string, hue: string, pattern: string, freq?: number) =>
  ({ id, name, hue, freq, ...Object.fromEntries(STEPS.map((i) => [`s${i}`, pattern[i] === 'x'])) }) as Track;
const INITIAL: Track[] = [
  make('m5', 'メロディ ミ', 'pink', '......x.......x.', 659.25),
  make('m4', 'メロディ レ', 'pink', '....x.......x...', 587.33),
  make('m3', 'メロディ ド', 'pink', 'x.......x....x..', 523.25),
  make('m2', 'メロディ ラ', 'pink', '..x..x.....x....', 440),
  make('m1', 'メロディ ソ', 'pink', '.........x.....x', 392),
  make('b2', 'ベース ラ', 'yellow', 'x..x..x.........', 110),
  make('b1', 'ベース ファ', 'yellow', '........x..x..x.', 87.31),
  make('hh', 'ハイハット', 'cyan', 'x.x.x.xxx.x.x.xx'),
  make('sd', 'スネア', 'white', '....x.......x..x'),
  make('bd', 'キック', 'white', 'x...x...x...x...'),
];

function hit(ctx: AudioContext, out: AudioNode, t: Track, at: number) {
  const gain = ctx.createGain();
  gain.connect(out);
  const env = (peak: number, len: number) => {
    gain.gain.setValueAtTime(peak, at);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + len);
  };
  if (t.id === 'hh' || t.id === 'sd') {
    const len = t.id === 'hh' ? 0.05 : 0.17;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = t.id === 'hh' ? 8000 : 1400;
    src.connect(filter).connect(gain);
    env(t.id === 'hh' ? 0.18 : 0.4, len);
    src.start(at);
    return;
  }
  const osc = ctx.createOscillator();
  osc.connect(gain);
  if (t.id === 'bd') {
    osc.frequency.setValueAtTime(150, at);
    osc.frequency.exponentialRampToValueAtTime(42, at + 0.16);
    env(0.9, 0.3);
  } else {
    osc.type = t.hue === 'yellow' ? 'sawtooth' : 'triangle';
    osc.frequency.value = t.freq ?? 440;
    if (t.hue === 'yellow') {
      const f = ctx.createBiquadFilter();
      f.frequency.value = 480;
      osc.disconnect();
      osc.connect(f).connect(gain);
      env(0.45, 0.22);
    } else env(0.26, 0.4);
  }
  osc.start(at);
  osc.stop(at + 0.5);
}

export default function Sequencer({ bare, lang }: SampleProps) {
  const en = lang === 'en';
  const [rows, setRows] = useState(INITIAL);
  const [sound, setSound] = useState(false);
  const live = useRef(rows);
  const styleEl = useRef<HTMLStyleElement>(null);
  useEffect(() => { live.current = rows; }, [rows]);
  // 再生位置は CSS の 1 行を書き換えるだけ(表は描き直さない)
  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still && !sound) return;
    const ctx = sound ? new AudioContext() : null;
    const out = ctx?.createDynamicsCompressor();
    if (ctx && out) out.connect(ctx.destination);
    let step = 0;
    const len = 0.135;
    let next = ctx ? ctx.currentTime + 0.08 : 0;
    const show = (s: number) => { if (styleEl.current) styleEl.current.textContent = `.seq .st${s}{--now:1}`; };
    const timer = setInterval(() => {
      if (!ctx || !out) { show(step); step = (step + 1) % 16; return; }
      while (next < ctx.currentTime + 0.1) {
        const s = step;
        for (const t of live.current) if (t[`s${s}`]) hit(ctx, out, t, next);
        setTimeout(() => show(s), Math.max(0, (next - ctx.currentTime) * 1000));
        next += len;
        step = (step + 1) % 16;
      }
    }, ctx ? 25 : len * 1000);
    return () => { clearInterval(timer); void ctx?.close(); };
  }, [sound]);

  const columns = useMemo<GridColumn<Track>[]>(() => [
    { key: 'name', title: '音', width: bare ? 130 : 128, pinned: 'left', readOnly: true },
    ...STEPS.map((i): GridColumn<Track> => ({
      key: `s${i}`, title: String(i + 1), width: 52, flex: 1, minWidth: 46, align: 'center',
      editor: { type: 'checkbox' },
      ...(bare ? {} : {
        cellClassName: `st${i}${i % 4 === 0 ? ' beat' : ''}`,
        renderCell: ({ row, value }) => <span className={`pad ${row.hue}`} data-on={value ? '' : undefined} />,
      }),
    })),
  ], [bare]);

  return (
    <div className="seq-box" data-bare={bare || undefined}>
      <style ref={styleEl} />
      <SpreadsheetGrid
        className={bare ? undefined : 'seq'}
        rows={rows} columns={columns} onRowsChange={setRows} rowKeyGetter={(r) => r.id}
        height={bare ? 400 : 494} rowHeight={bare ? undefined : 46} headerHeight={bare ? undefined : 34}
        rowHeaderWidth={bare ? undefined : 0} showTopBar={bare} showBottomBar={bare}
        enableColumnMenu={bare} enableColumnResize={bare} enableRowHover={bare} fillHandle
        onCellClick={bare ? undefined : ({ row, columnKey }) => {
          if (!columnKey.startsWith('s')) return;
          const key = columnKey as `s${number}`;
          setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, [key]: !r[key] } : r)));
        }}
      />
      <div className="seq-ctl">
        <button type="button" onClick={() => setSound((v) => !v)}>{sound ? (en ? 'Stop sound' : '音を止める') : (en ? 'Play sound' : '音を出す')}</button>
        <button type="button" onClick={() => setRows((prev) => prev.map((r) => make(r.id, r.name, r.hue, '', r.freq)))}>{en ? 'Clear all' : '全部消す'}</button>
        <button type="button" onClick={() => setRows(INITIAL)}>{en ? 'Restore the first tune' : '最初の曲に戻す'}</button>
      </div>
    </div>
  );
}