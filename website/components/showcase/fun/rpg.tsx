'use client';

import { useEffect, useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './rpg.css';
import type { SampleProps } from '../types';

type Item = { id: number; icon: string; name: string; kind: string; power: number; price: number; own: number; text: string };
const ITEMS: Item[] = ([
  ['sword', 'ねぼけた つるぎ', 'ぶき', 12, 80, 'あさは まったく きれない。ひるすぎから ほんきを だす。'],
  ['sword', 'カッターの つるぎ', 'ぶき', 21, 160, 'きれあじが わるくなったら さきを おればいい。'],
  ['shield', 'たたみの たて', 'ぼうぐ', 18, 120, 'い草の かおりで てきも おちつく。'],
  ['shield', 'かさの たて', 'ぼうぐ', 9, 40, 'あめの ひだけ とくいげに なる。'],
  ['potion', 'むぎちゃ', 'どうぐ', 30, 8, 'HPが 30 かいふくする。よく ひえている。'],
  ['potion', 'めんつゆ', 'どうぐ', 1, 8, 'むぎちゃと まちがえやすい。きを つけろ。'],
  ['key', 'どこかの かぎ', 'どうぐ', 0, 300, 'どこかの とびらが ひらく。どこかは しらない。'],
  ['key', 'さいごの かぎ(スペア)', 'どうぐ', 0, 999, 'これが あるなら さいごでは なかった。'],
] as [string, string, string, number, number, string][]).map(([icon, name, kind, power, price, text], id) => ({ id, icon, name, kind, power, price, text, own: id === 4 ? 2 : 0 }));
const PIX: Record<string, [string, string[]]> = {
  sword: ['#d8e6ff', ['.......#', '......##', '.....##.', '....##..', '.#.##...', '..##....', '.#.#....', '#.......']],
  shield: ['#ffb02e', ['########', '#......#', '#.####.#', '#.####.#', '#.####.#', '.#.##.#.', '..#..#..', '...##...']],
  potion: ['#5fe08a', ['..####..', '...##...', '...##...', '..#..#..', '.#....#.', '.######.', '.######.', '..####..']],
  key: ['#ffe14d', ['.####...', '#....#..', '#.##.#..', '#....#..', '.####...', '...##...', '...####.', '...##...']],
};
const Icon = ({ k }: { k: string }) => { const [c, px] = PIX[k]!; return <svg className="px" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true" fill={c}>{px.flatMap((l, y) => [...l].map((p, x) => (p === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null)))}</svg>; };

export default function Rpg({ bare }: SampleProps) {
  const [rows, setRows] = useState(ITEMS);
  const [gold, setGold] = useState(500);
  const [at, setAt] = useState(0);
  const [say, setSay] = useState('いらっしゃい! なにを みていく?');
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(999); return; }
    setShown(0);
    const t = setInterval(() => setShown((n) => { if (n >= say.length) clearInterval(t); return n + 1; }), 32);
    return () => clearInterval(t);
  }, [say]);
  const buy = (id: number) => {
    const item = rows.find((r) => r.id === id)!;
    if (gold < item.price) { setSay('おかねが たりないようだね。'); return; }
    setGold(gold - item.price);
    setRows(rows.map((r) => (r.id === id ? { ...r, own: r.own + 1 } : r)));
    setSay(`${item.name}を かった! まいど あり!`);
  };
  const columns = useMemo<GridColumn<Item>[]>(() => [
    { key: 'name', title: 'なまえ', width: 290, flex: 1.6, minWidth: bare ? 170 : 270, renderCell: bare ? undefined : ({ row }) => <span className="item"><i className="cur">{row.id === at ? '▶' : ''}</i><Icon k={row.icon} />{row.name}</span> },
    { key: 'kind', title: 'しゅるい', width: 110 },
    { key: 'power', title: 'つよさ', width: 90, align: 'right' },
    { key: 'price', title: 'ねだん', width: 110, align: 'right', valueFormatter: ({ value }) => `${value} G` },
    { key: 'own', title: 'もってる', width: 100, align: 'right' },
  ], [bare, at]);
  const grid = <SpreadsheetGrid className={bare ? undefined : 'rpg'} rows={rows} columns={columns} rowKeyGetter={(r) => r.id} readOnly enableRangeSelection={bare}
    height={bare ? 340 : 8 * 44 + 44} rowHeight={bare ? undefined : 44} headerHeight={bare ? undefined : 42} rowHeaderWidth={bare ? undefined : 0}
    showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableRowHover={bare}
    onActiveCellChange={(c) => { if (c) { setAt(c.row.id); setSay(c.row.text); } }} onCellDoubleClick={(c) => buy(c.row.id)} />;
  if (bare) return grid;
  return (
    <div className="shop">
      {grid}
      <div className="win purse"><span>おかね</span><b>{gold} G</b><button type="button" onClick={() => buy(at)}>かう</button><button type="button" onClick={() => { setGold(500); setRows(ITEMS); setSay('ぼうけんの しょを けしました。うそです。'); }}>はじめから</button></div>
      <div className="win talk"><p aria-hidden="true">{say.slice(0, shown)}</p><p className="sr" aria-live="polite">{say}</p></div>
    </div>
  );
}