'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './menu.css';
import type { SampleProps } from '../types';

type Shelf = { id: string; label: string; [k: `i${number}`]: string };
const SRC: [string, string[]][] = [
  ['冷たいもの', ['冷奴 三百二十円', '胡瓜一本漬け 三百八十円', '〆鯖 七百八十円', 'ポテトサラダ 四百五十円', '鰹のたたき 九百八十円', '蛸わさび 四百二十円', 'トマト 三百五十円', '枝豆 三百円', '白和え 四百八十円', '塩辛 四百円']],
  ['温かいもの', ['肉豆腐 六百八十円', '出汁巻玉子 五百八十円', 'おでん盛合せ 七百円', '鰯の梅煮 六百五十円', '焼き茄子 四百五十円', 'もつ煮込み 五百五十円', '銀杏 四百八十円', '鰤大根 八百二十円', '揚げ出し豆腐 五百円', 'ほっけ 九百円']],
  ['締めと甘味', ['焼きおにぎり 二百八十円', '鯛茶漬け 八百五十円', 'かけそば 五百円', '味噌汁 二百円', '玉子雑炊 六百円', '黒蜜きなこ餅 四百五十円', '柚子シャーベット 三百八十円', '固めのプリン 四百二十円', '芋ようかん 三百五十円', 'ほうじ茶 百五十円']],
];
const ROWS: Shelf[] = SRC.map(([label, items]) => ({ id: label, label, ...Object.fromEntries(items.map((v, i) => [`i${i}`, v])) }) as Shelf);

export default function Menu({ bare }: SampleProps) {
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set(['締めと甘味 i7', '冷たいもの i2']));
  // 縦書きは右から読むので、列を逆に並べて見出しを右に固定する
  const columns = useMemo<GridColumn<Shelf>[]>(() => {
    const items = Array.from({ length: 10 }, (_, i): GridColumn<Shelf> => ({
      key: `i${i}`, title: `${i + 1}`, width: bare ? 190 : 96, flex: bare ? undefined : 1, minWidth: bare ? 190 : 94,
      renderCell: bare ? undefined : ({ row, value }) => { const [name, price] = String(value).split(' '); const out = gone.has(`${row.id} i${i}`); return <span className="slip" style={{ rotate: `${(((i * 7 + row.label.length * 3) % 5) - 2) * .55}deg` }}><b>{name}</b><small>{price}</small>{out && <em>売切</em>}</span>; },
    }));
    const label: GridColumn<Shelf> = { key: 'label', title: '棚', width: bare ? 120 : 74, pinned: bare ? 'left' : 'right', renderCell: bare ? undefined : ({ value }) => <span className="noren">{String(value)}</span> };
    return bare ? [label, ...items] : [...items.reverse(), label];
  }, [bare, gone]);
  // 狭い画面では、読みはじめの右端を見せておく
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (bare) return; const id = requestAnimationFrame(() => { const el = box.current?.querySelector('.ssg-scroll-container'); if (el) el.scrollLeft = el.scrollWidth; }); return () => cancelAnimationFrame(id); }, [bare]);
  return (
    <div ref={box}><SpreadsheetGrid className={bare ? undefined : 'menu'} rows={ROWS} columns={columns} rowKeyGetter={(r) => r.id} readOnly
      height={bare ? 260 : 3 * 236} rowHeight={bare ? undefined : 236} headerHeight={bare ? undefined : 0} rowHeaderWidth={bare ? undefined : 0}
      showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableRowHover={bare}
      onCellClick={bare ? undefined : ({ row, columnKey }) => { if (columnKey === 'label') return; const k = `${row.id} ${columnKey}`; setGone((prev) => { const next = new Set(prev); if (!next.delete(k)) next.add(k); return next; }); }} /></div>
  );
}