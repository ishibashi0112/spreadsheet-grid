'use client';

// タッチ操作のデモ: touch(範囲のつまみ・フィルのつまみ・長押しのバーとシート)(2.10.0)。部品の棚卸しの表で、行の挿入は createRow の
//   行を足す。指で触れない PC でも試せるように、マウスを指として扱うスイッチを付ける(mouse-as-finger.ts。デモだけの道具)。
import { useEffect, useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, numberFormatter, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { trDeep } from '@/lib/demo-text';
import { useT } from '@/lib/use-lang';
import type { Lang } from '@/lib/i18n';
import { treatMouseAsFinger } from './mouse-as-finger';

type Part = { id: number; name: string; shelf: string; qty: number | null; counted: number | null; note: string };

const NAMES: [string, string, number][] = [
  ['六角ボルト', 'A-01', 1200],
  ['ナット', 'A-02', 860],
  ['平座金', 'A-03', 2400],
  ['ベアリング', 'B-01', 64],
  ['スプロケット', 'B-02', 18],
  ['ローラー', 'B-03', 40],
  ['リレー', 'C-01', 120],
  ['端子台', 'C-02', 300],
  ['電源ユニット', 'C-03', 12],
  ['ケーブル', 'C-04', 500],
  ['梱包箱', 'D-01', 900],
  ['緩衝材', 'D-02', 1500],
];

const EN_WORDS: Record<string, string> = {
  六角ボルト: 'Hex bolt',
  平座金: 'Flat washer',
  棚: 'Shelf',
  帳簿の数: 'On the books',
  数えた数: 'Counted',
  メモ: 'Note',
};

const buildRows = (lang: Lang): Part[] =>
  trDeep(
    lang,
    Array.from({ length: 60 }, (_, i) => {
      const [name, shelf, qty] = NAMES[i % NAMES.length];
      return { id: i + 1, name, shelf, qty, counted: i < 2 ? qty : null, note: '' };
    }),
    EN_WORDS,
  );

const columnDefs: GridColumn<Part>[] = [
  { key: 'name', title: '品名', width: 120, editor: { type: 'text' } },
  { key: 'shelf', title: '棚', width: 76, editor: { type: 'text' } },
  { key: 'qty', title: '帳簿の数', width: 100, align: 'right', editor: { type: 'number' }, valueFormatter: numberFormatter() },
  { key: 'counted', title: '数えた数', width: 100, align: 'right', editor: { type: 'number' }, valueFormatter: numberFormatter() },
  { key: 'note', title: 'メモ', width: 180, editor: { type: 'text' } },
];

export function TouchDemo() {
  const { lang, t } = useT();
  const [rows, setRows] = useState<Part[]>(() => buildRows(lang));
  const [touch, setTouch] = useState(true);
  const [mouseAsFinger, setMouseAsFinger] = useState(true);
  const columns = useMemo(() => trDeep(lang, columnDefs, EN_WORDS), [lang]);
  const nextId = useRef(61);
  const frame = useRef<HTMLDivElement>(null);

  // 表の中と、長押しのバー / シート(表の外に出る)の上のマウスだけを指として扱う。
  useEffect(() => {
    if (!mouseAsFinger) {
      return;
    }
    return treatMouseAsFinger(
      (target) => frame.current?.contains(target) === true || target.closest('.ssg-touch-bar, .ssg-touch-sheet') !== null,
    );
  }, [mouseAsFinger]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={touch} onChange={(event) => setTouch(event.target.checked)} />
          {t('タッチ操作(touch)', 'Touch (touch)')}
        </label>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={mouseAsFinger} onChange={(event) => setMouseAsFinger(event.target.checked)} />
          {t('マウスを指として扱う(PC で試すとき)', 'Treat the mouse as a finger (to try it on a PC)')}
        </label>
      </div>
      <div ref={frame}>
        <SpreadsheetGrid
          rows={rows}
          onRowsChange={setRows}
          columns={columns}
          localeText={lang === 'en' ? localeTextEn : undefined}
          rowKeyGetter={(row) => row.id}
          createRow={() => ({ id: nextId.current++, name: '', shelf: '', qty: null, counted: null, note: '' })}
          height={380}
          theme="class"
          touch={touch}
          fillHandle
          enableContextMenu="standard"
        />
      </div>
      <p className="text-sm text-fd-muted-foreground">
        {t(
          'セルを押して角のつまみを引くと範囲が広がります。セルを押したまま 0.5 秒待つとバーが出て、「›」で残りの操作が開きます。',
          'Tap a cell and drag a corner handle to extend the range. Hold a cell for half a second to get the bar; “›” opens the rest.',
        )}
      </p>
    </div>
  );
}