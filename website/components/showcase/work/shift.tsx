'use client';

import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import './shift.css';
import type { SampleProps } from '../types';
import { makeTranslate } from '../translate';

const translate = makeTranslate({
  '早': 'E',
  '日': 'D',
  '遅': 'L',
  '夜': 'N',
  '休': '–',
  '早番 7:00': 'Early 7:00',
  '日勤 9:00': 'Day 9:00',
  '遅番 13:00': 'Late 13:00',
  '夜勤 21:00': 'Night 21:00',
  '休み': 'Off',
  'リーダー': 'Lead',
  '新人': 'New',
  '山口 恵': 'M. Yamaguchi',
  '大野 直樹': 'N. Ono',
  '長谷川 葵': 'A. Hasegawa',
  '村上 健': 'K. Murakami',
  '藤田 咲': 'S. Fujita',
  '岡本 亮': 'R. Okamoto',
  '中島 楓': 'K. Nakajima',
  '石田 誠': 'M. Ishida',
  '小川 結衣': 'Y. Ogawa',
  '前田 拓海': 'T. Maeda',
  '後藤 美咲': 'M. Goto',
  '斎藤 学': 'M. Saito',
  '名前': 'Name',
  '出勤': 'On duty',
  '選んだますに入れる': 'Fill selected cells with',
  'どの日も人数がそろっています。': 'Every day is fully staffed.',
});

type Staff = { id: number; name: string; role: string } & Record<`d${number}`, string>;
const KINDS: [string, string][] = [['早', '早番 7:00'], ['日', '日勤 9:00'], ['遅', '遅番 13:00'], ['夜', '夜勤 21:00'], ['休', '休み']];
const SRC: [string, string, string][] = [
  ['山口 恵', 'リーダー', '早早日休日日休日日早早休日休'], ['大野 直樹', '', '夜休休遅遅夜休休日日夜休休遅'], ['長谷川 葵', '', '日日早早休休日日休早早日日休'], ['村上 健', 'リーダー', '遅夜休休日日日遅夜休休日日日'],
  ['藤田 咲', '', '休日日日早早休休日日日早早休'], ['岡本 亮', '', '早早休日日休遅早早休日日休遅'], ['中島 楓', '新人', '日日日休休日日日日日休休日日'], ['石田 誠', '', '遅遅夜休休日日遅遅夜休休日日'],
  ['小川 結衣', '', '休早早遅夜休休休早早遅夜休休'], ['前田 拓海', '', '日休遅夜休早早日休遅夜休早早'], ['後藤 美咲', '新人', '日日休日日休休日日日日日休休'], ['斎藤 学', '', '休遅遅早早休夜休遅遅早早休夜'],
];
const DAYS = Array.from({ length: 14 }, (_, i) => i);
const WD = '月火水木金土日';
const WD_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const need = (d: number) => (d % 7 > 4 ? 7 : 8);
const start = () => SRC.map(([name, role, s], id) => ({ id, name, role, ...Object.fromEntries([...s].map((c, i) => [`d${i}`, c])) }) as Staff);

export default function Shift({ bare, lang }: SampleProps) {
  const t = translate(lang), en = lang === 'en';
  const [rows, setRows] = useState(() => start().map((r) => ({ ...r, name: t(r.name), role: t(r.role) }) as Staff));
  const grid = useRef<SpreadsheetGridHandle<Staff>>(null);
  const counts = DAYS.map((d) => rows.filter((r) => r[`d${d}`] && r[`d${d}`] !== '休').length);
  const short = DAYS.filter((d) => counts[d]! < need(d));
  const put = (v: string) => {
    const api = grid.current; if (!api) return;
    const edits = api.getSelectionRanges().flatMap((s) => {
      if (s.type !== 'cell') return [];
      const { start: a, end: b } = s.range, out: { rowKey: number; columnKey: string; value: string }[] = [];
      for (let r = Math.min(a.row, b.row); r <= Math.max(a.row, b.row); r++) for (let c = Math.max(1, Math.min(a.col, b.col)); c <= Math.min(14, Math.max(a.col, b.col)); c++) out.push({ rowKey: rows[r]!.id, columnKey: `d${c - 1}`, value: v });
      return out;
    });
    api.setCellValues(edits); api.focus();
  };
  const columns = useMemo<GridColumn<Staff>[]>(() => [
    { key: 'name', title: t('名前'), width: lang === 'en' ? 172 : 142, pinned: 'left', readOnly: true, renderCell: bare ? undefined : ({ row }) => <span className="who">{row.name}{row.role && <small>{row.role}</small>}</span> },
    ...DAYS.map((d): GridColumn<Staff> => ({
      key: `d${d}`, title: en ? `${WD_EN[d % 7]} ${d + 4}` : `${d + 4}日`, width: 58, flex: 1, minWidth: 52, align: 'center', editor: { type: 'select', options: KINDS.map(([value]) => ({ value, label: t(value) })) },
      valueFormatter: ({ value }) => t(String(value ?? '')),
      ...(bare ? {} : {
        cellClassName: ({ value }: { value: unknown }) => `k k-${KINDS.findIndex(([k]) => k === value)}`,
        headerClassName: d % 7 === 5 ? 'sat' : d % 7 === 6 ? 'sun' : '',
        renderHeader: () => <span className="dh"><b>{d + 4}</b>{en ? WD_EN[d % 7] : WD[d % 7]}</span>,
      }),
    })),
    { key: 'off', title: t('休み'), width: 74, pinned: 'right', align: 'right', readOnly: true, getValue: (r) => DAYS.filter((d) => r[`d${d}`] === '休').length, renderCell: bare ? undefined : ({ value }) => <span className="off" data-low={Number(value) < 4 || undefined}>{en ? String(value) : `${String(value)} 日`}</span> },
  ], [bare, en, t]);
  const g = <SpreadsheetGrid localeText={lang === 'en' ? localeTextEn : undefined}
    ref={grid} className={bare ? undefined : 'shift'} rows={rows} columns={columns} onRowsChange={setRows} rowKeyGetter={(r) => r.id} fillHandle
    height={bare ? 400 : 12 * 32 + 92} rowHeight={bare ? undefined : 32} headerHeight={bare ? undefined : 44} rowHeaderWidth={bare ? undefined : 0}
    showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableColumnResize={bare} hoverHighlight={bare ? 'row' : 'cross'}
    totalRow={{ label: t('出勤'), height: 46, values: Object.fromEntries(DAYS.map((d) => [`d${d}`, counts[d]!])), renderCell: bare ? undefined : ({ column, text }) => { const d = DAYS.find((x) => `d${x}` === column.key); if (d == null) return text; const lack = need(d) - counts[d]!; return <span className="cnt" data-lack={lack > 0 || undefined}><b>{counts[d]}</b><small>{lack > 0 ? (en ? `${lack} short` : `あと ${lack}`) : `/ ${need(d)}`}</small></span>; } }}
  />;
  if (bare) return g;
  return (
    <div className="shift-app">
      <div className="shift-tools"><span>{t('選んだますに入れる')}</span>{KINDS.map(([k, name], i) => <button type="button" key={k} className={`k-${i}`} onClick={() => put(k)}><b>{t(k)}</b>{t(name)}</button>)}</div>
      {g}
      <p className="shift-note" role="status">{short.length ? (en ? `Short of staff on ${short.map((d) => `${WD_EN[d % 7]} ${d + 4}`).join(', ')}.` : `人が足りない日が ${short.length} 日あります。${short.map((d) => `${d + 4} 日（${WD[d % 7]}）`).join('、')}`) : t('どの日も人数がそろっています。')}</p>
    </div>
  );
}