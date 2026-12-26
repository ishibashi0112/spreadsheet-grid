'use client';

// カード表示のデモ: view="cards" / cardView(2.10.0)。棚卸しの表を、スマホの幅の枠の中でカードと表に切り替えて見せる。
//   ドキュメントのページの中で試せるように、編集画面は form: 'grid'(表の枠の中)で開く(本物のスマホ向けの画面は既定の 'screen')。
import { useMemo, useRef, useState } from 'react';
import { SpreadsheetGrid, numberFormatter, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { trDeep } from '@/lib/demo-text';
import { useT } from '@/lib/use-lang';
import type { Lang } from '@/lib/i18n';

type Part = {
  id: number;
  name: string;
  code: string;
  shelf: string;
  qty: number;
  counted: number | null;
  status: string;
  checkedOn: string | null;
  done: boolean;
  note: string;
};

const NAMES: [string, string, string, number][] = [
  ['六角ボルト M8', 'BT-0800', 'A-01', 1200],
  ['ナット M8', 'NT-0800', 'A-02', 860],
  ['平座金 M8', 'WS-0800', 'A-03', 2400],
  ['ベアリング', 'BR-6204', 'B-01', 64],
  ['スプロケット', 'SP-4015', 'B-02', 18],
  ['ローラー', 'RL-3000', 'B-03', 40],
  ['リレー', 'RY-2412', 'C-01', 120],
  ['端子台', 'TB-1000', 'C-02', 300],
  ['電源ユニット', 'PS-2405', 'C-03', 12],
  ['ケーブル', 'CB-0075', 'C-04', 500],
  ['梱包箱', 'BX-0080', 'D-01', 900],
  ['緩衝材', 'CU-0300', 'D-02', 1500],
];

const EN_WORDS: Record<string, string> = {
  '六角ボルト M8': 'Hex bolt M8',
  'ナット M8': 'Nut M8',
  '平座金 M8': 'Flat washer M8',
  棚: 'Shelf',
  帳簿の数: 'On the books',
  数えた数: 'Counted',
  数えた日: 'Counted on',
  確認済み: 'Checked',
  メモ: 'Note',
  使える: 'OK',
  要確認: 'Check',
  使えない: 'Unusable',
};

const buildRows = (lang: Lang): Part[] =>
  trDeep(
    lang,
    Array.from({ length: 240 }, (_, i) => {
      const [name, code, shelf, qty] = NAMES[i % NAMES.length];
      const lot = Math.floor(i / NAMES.length);
      return {
        id: i + 1,
        name,
        code: lot === 0 ? code : `${code}-${lot + 1}`,
        shelf,
        qty: qty + lot * 10,
        counted: i < 3 ? qty : null,
        status: i % 7 === 4 ? '要確認' : '使える',
        checkedOn: i < 3 ? '2026-12-25' : null,
        done: i < 3,
        note: '',
      };
    }),
    EN_WORDS,
  );

const buildColumns = (lang: Lang): GridColumn<Part>[] =>
  trDeep<GridColumn<Part>[]>(
    lang,
    [
      { key: 'name', title: '品名', width: 150, filterType: 'text', editor: { type: 'text' } },
      { key: 'code', title: '品番', width: 110, filterType: 'text', editable: false },
      { key: 'shelf', title: '棚', width: 76, filterType: 'set', editor: { type: 'text' } },
      { key: 'qty', title: '帳簿の数', width: 100, align: 'right', editable: false, valueFormatter: numberFormatter() },
      {
        key: 'counted',
        title: '数えた数',
        width: 100,
        align: 'right',
        editor: { type: 'number', min: 0, integer: true },
        valueFormatter: numberFormatter(),
      },
      {
        key: 'status',
        title: '状態',
        width: 110,
        filterType: 'select',
        editor: {
          type: 'select',
          options: ['使える', '要確認', '使えない'].map((value) => ({ value, label: value })),
        },
      },
      { key: 'checkedOn', title: '数えた日', width: 120, editor: { type: 'date' } },
      { key: 'done', title: '確認済み', width: 90, align: 'center', editor: { type: 'checkbox' } },
      { key: 'note', title: 'メモ', width: 200, editor: { type: 'text', multiline: true } },
    ],
    EN_WORDS,
  );

// 検索の欄の文字は、棚卸しの人が探すときのことばにします。
const LOCALE_TEXT_JA = { globalFilterPlaceholder: '品名・品番・棚で探す' };
const LOCALE_TEXT_EN = { ...localeTextEn, globalFilterPlaceholder: 'Search by name, number or shelf' };

export function CardsDemo() {
  const { lang, t } = useT();
  const [rows, setRows] = useState<Part[]>(() => buildRows(lang));
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const columns = useMemo(() => buildColumns(lang), [lang]);
  const cardView = useMemo(
    () => ({
      title: 'name',
      subtitle: ['code', 'shelf', 'status'],
      value: 'counted',
      form: 'grid' as const,
      fields: [
        { title: t('数えた結果', 'Count'), columns: ['counted', 'status', 'checkedOn', 'done', 'note'] },
        { title: t('部品', 'Part'), columns: ['name', 'code', 'shelf', 'qty'] },
      ],
    }),
    [t],
  );
  const grid = useRef<SpreadsheetGridHandle<Part>>(null);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <div role="group" aria-label={t('見せ方', 'View')} className="inline-flex overflow-hidden rounded-md border border-fd-border">
          {(['cards', 'table'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              onClick={() => setView(value)}
              className={`min-h-9 px-4 ${view === value ? 'bg-fd-primary text-fd-primary-foreground' : 'bg-fd-background'}`}
            >
              {value === 'cards' ? t('カード', 'Cards') : t('表', 'Table')}
            </button>
          ))}
        </div>
        <button type="button" className="min-h-9 rounded-md border border-fd-border px-3" onClick={() => grid.current?.undo()}>
          {t('元に戻す', 'Undo')}
        </button>
      </div>
      <div className="w-full max-w-[390px]">
        <SpreadsheetGrid
          ref={grid}
          rows={rows}
          onRowsChange={setRows}
          columns={columns}
          localeText={lang === 'en' ? LOCALE_TEXT_EN : LOCALE_TEXT_JA}
          rowKeyGetter={(row) => row.id}
          height={560}
          theme="class"
          view={view}
          cardView={cardView}
          trackChanges
          enableGlobalFilter
        />
      </div>
    </div>
  );
}