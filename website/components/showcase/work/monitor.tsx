'use client';

import { useEffect, useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import './monitor.css';
import type { SampleProps } from '../types';
import { makeTranslate } from '../translate';

const translate = makeTranslate({
  '決済': 'Payments',
  '東京': 'Tokyo',
  '注文 API': 'Orders API',
  '検索': 'Search',
  '大阪': 'Osaka',
  '画像変換': 'Image resize',
  'ログイン': 'Sign-in',
  'メール送信': 'Email',
  '在庫': 'Stock',
  'おすすめ': 'Suggestions',
  '通知': 'Notifications',
  '集計': 'Analytics',
  '帳票': 'Reports',
  '正常': 'OK',
  '遅い': 'Slow',
  '障害': 'Down',
  '状態': 'Status',
  'サービス': 'Service',
  '応答': 'Response',
  '直近 30 回の応答': 'Last 30 responses',
  'エラー率': 'Errors',
  '1 秒の件数': 'Req/s',
  'すべて正常です': 'All systems normal',
  '更新を止める': 'Pause updates',
  '更新を続ける': 'Resume updates',
});

type Svc = { id: string; name: string; where: string; base: number; ms: number[]; err: number; rps: number; trouble: number };
const SRC: [string, string, number, number, number][] = [
  ['決済', '東京', 120, 840, 0], ['注文 API', '東京', 86, 1920, 0], ['検索', '大阪', 210, 1310, 1], ['画像変換', '大阪', 340, 220, 2], ['ログイン', '東京', 64, 760, 0], ['メール送信', '東京', 150, 95, 0],
  ['在庫', '大阪', 98, 640, 0], ['おすすめ', '大阪', 260, 480, 0], ['通知', '東京', 72, 330, 0], ['集計', '大阪', 420, 40, 0], ['帳票', '東京', 380, 18, 0],
];
const LEN = 30;
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const sample = (base: number, trouble: number) => Math.round(base * (.85 + rnd() * .35) * (trouble === 2 ? 3.6 : trouble === 1 ? 2 : 1));
const level = (s: Svc) => { const r = s.ms.at(-1)! / s.base; return r > 3 ? 2 : r > 1.6 ? 1 : 0; };
const build = (): Svc[] => SRC.map(([name, where, base, rps, trouble]) => ({ id: name, name, where, base, rps, trouble, err: trouble === 2 ? 4.8 : trouble ? .9 : .02, ms: Array.from({ length: LEN }, (_, i) => sample(base, i > 21 - trouble * 3 ? trouble : 0)) }));
const order = (r: Svc[]) => [...r].sort((a, b) => level(b) - level(a) || b.rps - a.rps);
let turn = 0;
const next = (r: Svc[]) => { turn++; return order(r.map((s) => {
  let trouble = s.trouble;
  if (turn % 7 === 0 && s.name === '画像変換') trouble = trouble ? 0 : 2;
  if (turn % 9 === 0 && s.name === '通知') trouble = trouble ? 0 : 1;
  if (turn % 11 === 0 && s.name === '検索') trouble = trouble ? 0 : 1;
  return { ...s, trouble, ms: [...s.ms.slice(1), sample(s.base, trouble)], err: +(trouble === 2 ? 4 + rnd() * 2 : trouble ? .5 + rnd() * .4 : rnd() * .05).toFixed(2), rps: Math.max(1, Math.round(s.rps * (.96 + rnd() * .08))) };
})); };
const WORD = ['正常', '遅い', '障害'];

export default function Monitor({ bare, lang }: SampleProps) {
  const t = translate(lang), en = lang === 'en';
  const [rows, setRows] = useState(() => order(build()));
  const [run, setRun] = useState(true);
  useEffect(() => { if (!run) return; const t = setInterval(() => setRows(next), 2000); return () => clearInterval(t); }, [run]);
  const bad = rows.filter((r) => level(r) > 0);
  const columns = useMemo<GridColumn<Svc>[]>(() => ([
    { key: 'state', title: t('状態'), width: 92, getValue: (r) => t(WORD[level(r)]!), renderCell: bare ? undefined : ({ row }) => <span className="st" data-l={level(row)}><svg viewBox="0 0 16 16" aria-hidden="true">{level(row) === 2 ? <path d="M4 4l8 8M12 4l-8 8" /> : level(row) === 1 ? <path d="M8 3v6M8 12.500v.200" /> : <circle cx="8" cy="8" r="3" />}</svg>{t(WORD[level(row)]!)}</span> },
    { key: 'name', title: t('サービス'), width: 160, getValue: (r) => t(r.name), flex: .8, minWidth: 128, renderCell: bare ? undefined : ({ row }) => <span className="svc"><b>{t(row.name)}</b><small>{t(row.where)}</small></span> },
    { key: 'now', title: t('応答'), width: 110, align: 'right', getValue: (r) => r.ms.at(-1), valueFormatter: ({ value }) => `${value} ms` },
    { key: 'strip', title: t('直近 30 回の応答'), width: 330, flex: 1.6, minWidth: 260, getValue: (r) => r.ms.length, valueFormatter: () => '', renderCell: bare ? undefined : ({ row }) => <span className="strip" role="img" aria-label={en ? `Usually ${row.base} ms, now ${row.ms.at(-1)} ms` : `平常 ${row.base} ms、いま ${row.ms.at(-1)} ms`}>{row.ms.map((m, i) => { const x = m / row.base; return <i key={i} data-l={x > 3 ? 2 : x > 1.6 ? 1 : 0} style={{ height: `${Math.min(100, 18 + x * 21)}%` }} />; })}</span> },
    { key: 'err', title: t('エラー率'), width: 100, align: 'right', valueFormatter: ({ value }) => `${Number(value).toFixed(2)}%` },
    { key: 'rps', title: t('1 秒の件数'), width: 110, align: 'right', valueFormatter: ({ value }) => Number(value).toLocaleString() },
  ] as GridColumn<Svc>[]).map((c) => (bare ? { ...c, cellClassName: undefined } : { ...c, cellClassName: ({ row }: { row: Svc }) => `lv${level(row)} ${c.key === 'now' ? 'ms' : c.key === 'err' ? (row.err > 1 ? 'hot' : row.err > .3 ? 'warm' : 'calm') : ''}` }) as GridColumn<Svc>), [bare, en, t]);
  const g = <SpreadsheetGrid localeText={lang === 'en' ? localeTextEn : undefined}
    className={bare ? undefined : 'monitor'} rows={rows} columns={columns} rowKeyGetter={(r) => r.id} readOnly animateRows
    height={bare ? 400 : 11 * 38 + 36} rowHeight={bare ? undefined : 38} headerHeight={bare ? undefined : 36} rowHeaderWidth={bare ? undefined : 0}
    showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableColumnResize={bare} />;
  if (bare) return g;
  return (
    <div className="monitor-app">
      <div className="monitor-top"><p>{bad.length ? (en ? <><b>{bad.length}</b> need attention</> : <><b>{bad.length} 件</b>に手当てが要ります</>) : t('すべて正常です')}</p><button type="button" aria-pressed={!run} onClick={() => setRun(!run)}>{run ? t('更新を止める') : t('更新を続ける')}</button></div>
      {g}
    </div>
  );
}