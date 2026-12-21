'use client';

// ポップアップの中身を描く口のデモ: 訪問の予定表。担当(検索つきの選択)は renderOption で色の印と所属の 2 行にし
//   (optionHeight 40)、訪問日(カレンダー)は renderCalendarDay で週末の色と休業日の点を足す。「カレンダーまるごと」では
//   renderCalendar で中身を一から描く(枠・位置・キー・確定はグリッドのまま)。時間(時刻の一覧)も同じ renderOption。
import { useState } from 'react';
import {
  SpreadsheetGrid,
  type GridCalendarContext,
  type GridCalendarDay,
  type GridColumn,
  type GridOptionContext,
} from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { trDeep } from '@/lib/demo-text';
import { useT } from '@/lib/use-lang';

type Row = { id: number; customer: string; owner: string | null; day: string | null; time: string | null };

type Mode = 'default' | 'parts' | 'whole';

type Person = { color: string; team: string };

const PEOPLE: Record<string, Person> = {
  u1: { color: '#e11d48', team: '営業 1 課' },
  u2: { color: '#2563eb', team: '営業 1 課' },
  u3: { color: '#16a34a', team: '営業 2 課' },
  u4: { color: '#d97706', team: '営業 2 課' },
  u5: { color: '#7c3aed', team: 'サポート' },
};

const OWNER_OPTIONS = [
  { value: 'u1', label: '佐藤 葵', searchText: 'さとう あおい', data: PEOPLE.u1 },
  { value: 'u2', label: '鈴木 蓮', searchText: 'すずき れん', data: PEOPLE.u2 },
  { value: 'u3', label: '高橋 結衣', searchText: 'たかはし ゆい', data: PEOPLE.u3 },
  { value: 'u4', label: '田中 湊', searchText: 'たなか みなと', data: PEOPLE.u4 },
  { value: 'u5', label: '伊藤 陽菜', searchText: 'いとう ひな', data: PEOPLE.u5 },
];

const initialRows: Row[] = [
  { id: 1, customer: '東京商事', owner: 'u1', day: '2026-12-22', time: '10:00' },
  { id: 2, customer: '大阪工業', owner: 'u3', day: '2026-12-24', time: '14:30' },
  { id: 3, customer: '名古屋物産', owner: 'u2', day: '2026-12-28', time: '11:00' },
  { id: 4, customer: '札幌製作所', owner: null, day: null, time: null },
  { id: 5, customer: '福岡電機', owner: 'u5', day: '2027-01-06', time: '16:00' },
];

// 年末年始の休業日(点を付ける)。
const CLOSED = new Set(['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);

const weekdayOf = (key: string) => new Date(`${key}T00:00:00`).getDay();

const EN_WORDS: Record<string, string> = {
  '東京商事': 'Tokyo Trading',
  '大阪工業': 'Osaka Industries',
  '名古屋物産': 'Nagoya Goods',
  '札幌製作所': 'Sapporo Works',
  '福岡電機': 'Fukuoka Electric',
  '佐藤 葵': 'Aoi Sato',
  '鈴木 蓮': 'Ren Suzuki',
  '高橋 結衣': 'Yui Takahashi',
  '田中 湊': 'Minato Tanaka',
  '伊藤 陽菜': 'Hina Ito',
  'さとう あおい': 'sato aoi',
  'すずき れん': 'suzuki ren',
  'たかはし ゆい': 'takahashi yui',
  'たなか みなと': 'tanaka minato',
  'いとう ひな': 'ito hina',
  '営業 1 課': 'Sales 1',
  '営業 2 課': 'Sales 2',
  'サポート': 'Support',
  '得意先': 'Customer',
  '担当': 'Owner',
  '訪問日': 'Visit day',
  '時間': 'Time',
};

const columns: GridColumn<Row>[] = [
  { key: 'customer', title: '得意先', width: 140, editable: true },
  {
    key: 'owner',
    title: '担当',
    width: 130,
    editable: true,
    editor: { type: 'select', search: true, options: OWNER_OPTIONS },
    // セルには候補の名前を出す(英語の表では trDeep が訳した候補から読む)。
    valueFormatter: ({ value, column }) => {
      const editor = column.editor;
      const options = editor?.type === 'select' && typeof editor.options !== 'function' ? editor.options : [];
      return options.find((option) => option.value === value)?.label ?? '';
    },
  },
  { key: 'day', title: '訪問日', width: 120, editable: true, editor: { type: 'date' } },
  { key: 'time', title: '時間', width: 90, editable: true, editor: { type: 'time', picker: 'list', step: 30 } },
];

// 候補の 1 行: 担当は色の印と名前と所属の 2 行、時刻の一覧は時刻の前に時計の印。
function renderOption(ctx: GridOptionContext) {
  if (ctx.list === 'time') {
    return (
      <span className="flex items-center gap-2 tabular-nums">
        <span aria-hidden="true" className="text-xs opacity-60">
          ◷
        </span>
        {ctx.option.label}
      </span>
    );
  }
  const person = ctx.option.data as Person | undefined;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-full"
        style={{ background: person?.color ?? 'currentColor' }}
      />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="truncate">{ctx.option.label}</span>
        {person ? <span className="truncate text-[11px] opacity-60">{person.team}</span> : null}
      </span>
      {ctx.selected ? (
        <span aria-hidden="true" className="ml-auto text-xs">
          ✓
        </span>
      ) : null}
    </span>
  );
}

// 日のマスの中だけ: 日曜は赤・土曜は青、休業日は下に点。
function renderCalendarDay(day: GridCalendarDay) {
  const weekday = weekdayOf(day.key);
  return (
    <span className="relative inline-flex flex-col items-center leading-none">
      <span className={weekday === 0 ? 'text-red-600 dark:text-red-400' : weekday === 6 ? 'text-blue-600 dark:text-blue-400' : undefined}>
        {day.day}
      </span>
      {CLOSED.has(day.key) ? <span aria-hidden="true" className="absolute -bottom-1.5 size-1 rounded-full bg-amber-500" /> : null}
    </span>
  );
}

// カレンダーまるごと: 丸いマスの小さなカレンダー。日・月・年の段を描き、押したら ctx の操作を呼ぶだけ。
function renderCalendar(ctx: GridCalendarContext) {
  const tabIndex = ctx.focusable ? 0 : -1;
  const navButton = 'grid size-7 place-items-center rounded-full hover:bg-black/5 dark:hover:bg-white/10';
  return (
    <div className="w-[248px] p-2 text-[13px]">
      <div className="mb-1 flex items-center justify-between">
        <button type="button" tabIndex={tabIndex} className={navButton} aria-label={ctx.texts.previous} onClick={() => ctx.navigate(-1)}>
          ‹
        </button>
        <button
          type="button"
          tabIndex={tabIndex}
          className="rounded-full px-3 py-1 font-semibold hover:bg-black/5 dark:hover:bg-white/10"
          aria-label={ctx.texts.changeView}
          onClick={ctx.drillUp}
        >
          {ctx.title}
        </button>
        <button type="button" tabIndex={tabIndex} className={navButton} aria-label={ctx.texts.next} onClick={() => ctx.navigate(1)}>
          ›
        </button>
      </div>
      {ctx.view === 'days' ? (
        <div className="grid grid-cols-7 gap-y-0.5 text-center">
          {ctx.weekdays.map((name) => (
            <span key={name} className="py-1 text-[11px] opacity-60">
              {name}
            </span>
          ))}
          {ctx.days.map((day) => (
            <button
              key={day.key}
              type="button"
              tabIndex={tabIndex}
              aria-label={day.label}
              aria-pressed={day.selected}
              onClick={() => ctx.chooseDay(day.key)}
              className={[
                'mx-auto grid size-8 place-items-center rounded-full',
                day.selected ? 'bg-fd-primary text-fd-primary-foreground' : 'hover:bg-black/5 dark:hover:bg-white/10',
                day.today && !day.selected ? 'ring-1 ring-fd-primary' : '',
                day.inMonth ? '' : 'opacity-35',
              ].join(' ')}
            >
              {renderCalendarDay(day)}
            </button>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1">
          {(ctx.view === 'months' ? ctx.months : ctx.years).map((cell) => (
            <button
              key={cell.value}
              type="button"
              tabIndex={tabIndex}
              aria-pressed={cell.selected}
              onClick={() => (ctx.view === 'months' ? ctx.chooseMonth(cell.value) : ctx.chooseYear(cell.value))}
              className={[
                'rounded-full py-2',
                cell.selected ? 'bg-fd-primary text-fd-primary-foreground' : 'hover:bg-black/5 dark:hover:bg-white/10',
              ].join(' ')}
            >
              {cell.label}
            </button>
          ))}
        </div>
      )}
      <div className="mt-2 flex justify-between border-t border-black/10 pt-2 dark:border-white/10">
        <button type="button" tabIndex={tabIndex} className="rounded-full px-3 py-1 hover:bg-black/5 dark:hover:bg-white/10" onClick={ctx.clear}>
          {ctx.texts.clear}
        </button>
        <button type="button" tabIndex={tabIndex} className="rounded-full px-3 py-1 font-semibold text-fd-primary hover:bg-black/5 dark:hover:bg-white/10" onClick={ctx.chooseToday}>
          {ctx.texts.today}
        </button>
      </div>
    </div>
  );
}

export function PopupSlotsDemo() {
  const { lang, t } = useT();
  const [rows, setRows] = useState<Row[]>(() => trDeep(lang, initialRows, EN_WORDS));
  const [mode, setMode] = useState<Mode>('parts');
  const modes: { value: Mode; label: string }[] = [
    { value: 'default', label: t('既定', 'Default') },
    { value: 'parts', label: t('日のマスと候補の行', 'Day cells and option rows') },
    { value: 'whole', label: t('カレンダーまるごと', 'Whole calendar') },
  ];

  return (
    <div className="not-prose flex flex-col gap-2">
      <div role="radiogroup" aria-label={t('描き方', 'Rendering')} className="flex flex-wrap gap-1 text-sm">
        {modes.map((item) => (
          <button
            key={item.value}
            type="button"
            role="radio"
            aria-checked={mode === item.value}
            onClick={() => setMode(item.value)}
            className={[
              'rounded-full border px-3 py-1',
              mode === item.value ? 'border-fd-primary bg-fd-primary text-fd-primary-foreground' : 'border-fd-border hover:bg-fd-accent',
            ].join(' ')}
          >
            {item.label}
          </button>
        ))}
      </div>
      <SpreadsheetGrid
        rows={rows}
        columns={trDeep(lang, columns, EN_WORDS)}
        theme="class"
        localeText={lang === 'en' ? localeTextEn : undefined}
        onRowsChange={setRows}
        rowKeyGetter={(row) => row.id}
        renderOption={mode === 'default' ? undefined : renderOption}
        optionHeight={mode === 'default' ? undefined : 40}
        renderCalendarDay={mode === 'parts' ? renderCalendarDay : undefined}
        renderCalendar={mode === 'whole' ? renderCalendar : undefined}
        height={230}
      />
    </div>
  );
}