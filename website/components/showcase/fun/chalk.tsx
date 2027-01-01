'use client';

import { useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './chalk.css';
import type { SampleProps } from '../types';

type Hour = { id: number; hour: string } & Record<'mon' | 'tue' | 'wed' | 'thu' | 'fri', string>;
const DAYS = [['mon', '月'], ['tue', '火'], ['wed', '水'], ['thu', '木'], ['fri', '金']] as const;
const SRC: Hour[] = ([
  ['国語', '算数', '国語', '体育', '算数'], ['算数', '国語', '理科', '国語', '図工'], ['体育', '音楽', '理科', '算数', '図工'],
  ['給食', '給食', '給食', '給食', '給食'], ['社会', '家庭科', '算数', '社会', '国語'], ['学級会', '家庭科', '', '英語', '道徳'],
] as string[][]).map((d, id) => ({ id, hour: id === 3 ? '昼' : String(id < 3 ? id + 1 : id), mon: d[0]!, tue: d[1]!, wed: d[2]!, thu: d[3]!, fri: d[4]! }));
const COLOR: Record<string, string> = { 体育: 'yellow', 図工: 'pink', 音楽: 'pink', 給食: 'yellow', 家庭科: 'pink', 理科: 'blue', 英語: 'blue' };

export default function Chalk({ bare }: SampleProps) {
  const [rows, setRows] = useState(SRC);
  const columns = useMemo<GridColumn<Hour>[]>(() => [
    { key: 'hour', title: '時限', renderHeader: bare ? undefined : () => null, width: bare ? 60 : 70, align: 'center', readOnly: true },
    ...DAYS.map(([key, title]): GridColumn<Hour> => ({
      key, title, width: 150, flex: 1, minWidth: 132, align: 'center',
      ...(bare ? {} : { spanRows: ({ valueA, valueB }: { valueA: unknown; valueB: unknown }) => valueA === valueB && valueA !== '', cellClassName: ({ value }: { value: unknown }) => `subject ${COLOR[String(value)] ?? ''}` }),
    })),
  ], [bare]);
  const grid = <SpreadsheetGrid className={bare ? undefined : 'chalk'} rows={rows} columns={columns} onRowsChange={setRows} rowKeyGetter={(r) => r.id} fillHandle
    height={bare ? 320 : 64 + 6 * 76} rowHeight={bare ? undefined : 76} headerHeight={bare ? undefined : 64} rowHeaderWidth={bare ? undefined : 0}
    showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableRowHover={bare} />;
  if (bare) return grid;
  return (
    <div className="blackboard">
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}><filter id="chalk-grain" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3" result="n" /><feColorMatrix in="n" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3.4 2.55" result="holes" /><feComposite in="SourceGraphic" in2="holes" operator="in" /></filter></svg>
      {grid}
      <div className="duty"><span>日直</span><b>たぬき</b><b>きつね</b></div>
      <div className="tray" aria-hidden="true"><i className="eraser" /><i /><i /><i /></div>
    </div>
  );
}