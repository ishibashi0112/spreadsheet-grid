'use client';

// トップの「操作は表に任せて、見た目と部品は自分のものに」の区画(components/look-parts.tsx)の iframe の中身。
// URL の ?mode= で 4 つの状態を切り替える: standard(既定のまま)/ parts(部品を差し替える)/ bare(見た目なし)/ own(両方)。
// グリッドの CSS はページごとに 1 つだけ(look-standard.tsx = style.css、look-base.tsx = style.base.css)。どちらもページの
// すべてのグリッドに効くので、トップのほかの表と混ざらないように iframe に閉じ込める。
import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  SpreadsheetGrid,
  type GridCalendarContext,
  type GridColumn,
  type GridMenuActionItem,
  type GridMenuContext,
  type GridOptionContext,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';
import type { Lang } from '@/lib/i18n';
import { useFrameLang } from '../design-systems/shared';
import './look.css';

type Row = { id: number; name: string; owner: string; star: number; due: string; done: number };
type Person = { color: string; team: string };

const TEXT = {
  ja: {
    name: '案件',
    owner: '担当',
    star: '優先度',
    due: '期日',
    done: '進み',
    title: '1 月の案件',
    summary: (count: number, done: number) => `${count} 件・終わったもの ${done} 件`,
    add: '案件を足す',
    added: '新しい案件',
    names: ['在庫システムの更新', '新工場の見積もり', '検査装置の入れ替え', '年度末の棚卸し', '仕入れ先の見直し', '作業手順書の改訂'],
    people: ['佐藤 葵', '鈴木 蓮', '高橋 結衣', '田中 湊'],
    teams: ['営業 1 課', '営業 2 課'],
  },
  en: {
    name: 'Project',
    owner: 'Owner',
    star: 'Priority',
    due: 'Due',
    done: 'Progress',
    title: 'January projects',
    summary: (count: number, done: number) => `${count} projects, ${done} done`,
    add: 'Add project',
    added: 'New project',
    names: ['Inventory system update', 'New plant estimate', 'Inspection machine swap', 'Year-end stocktaking', 'Supplier review', 'Work manual revision'],
    people: ['Aoi Sato', 'Ren Suzuki', 'Yui Takahashi', 'Minato Tanaka'],
    teams: ['Sales team 1', 'Sales team 2'],
  },
};

const COLORS = ['#e11d48', '#2563eb', '#0f766e', '#b45309'];
const START = [
  { owner: 'u1', star: 3, due: '2027-01-15', done: 80 },
  { owner: 'u3', star: 2, due: '2027-01-22', done: 35 },
  { owner: 'u2', star: 3, due: '2027-02-05', done: 60 },
  { owner: 'u4', star: 1, due: '2027-03-31', done: 10 },
  { owner: 'u2', star: 2, due: '2027-01-29', done: 50 },
  { owner: 'u1', star: 1, due: '2027-02-19', done: 100 },
];
const HEAD_MARK: Record<string, string> = { name: '▤', owner: '●', star: '★', due: '◷', done: '▶' };
const QUICK_MARK: Record<string, string> = { cut: '✂', copy: '⧉', paste: '▣' };

const isQuick = (item: GridMenuActionItem) => QUICK_MARK[item.name ?? ''] !== undefined;

function Avatar({ label, color }: { label: string; color: string }) {
  return (
    <span className="lk-avatar" style={{ background: color }} aria-hidden>
      {label[0]}
    </span>
  );
}

// ---- 差し替える部品(どれも中身だけを描く。キー・フォーカス・確定・開閉はグリッドが持つ) ----

function drawOption(ctx: GridOptionContext) {
  const person = ctx.option.data as Person;
  return (
    <span className="lk-option">
      <Avatar label={ctx.option.label} color={person.color} />
      <span>
        <b>{ctx.option.label}</b>
        <small>{person.team}</small>
      </span>
      {ctx.selected ? <i aria-hidden>✓</i> : null}
    </span>
  );
}

function drawCalendar(ctx: GridCalendarContext) {
  const tabIndex = ctx.focusable ? 0 : -1;
  const months = ctx.view === 'months';
  return (
    <div className="lk-calendar">
      <div className="lk-calendar-head">
        <button type="button" tabIndex={tabIndex} aria-label={ctx.texts.previous} onClick={() => ctx.navigate(-1)}>
          ‹
        </button>
        <button type="button" tabIndex={tabIndex} onClick={ctx.drillUp}>
          <b>{ctx.title}</b>
        </button>
        <button type="button" tabIndex={tabIndex} aria-label={ctx.texts.next} onClick={() => ctx.navigate(1)}>
          ›
        </button>
      </div>
      {ctx.view === 'days' ? (
        <div className="lk-calendar-days">
          {ctx.weekdays.map((weekday) => (
            <small key={weekday}>{weekday}</small>
          ))}
          {ctx.days.map((day) => (
            <button
              key={day.key}
              type="button"
              tabIndex={tabIndex}
              aria-label={day.label}
              aria-pressed={day.selected}
              data-out={!day.inMonth}
              data-today={day.today}
              onClick={() => ctx.chooseDay(day.key)}
            >
              {day.day}
            </button>
          ))}
        </div>
      ) : (
        <div className="lk-calendar-cells">
          {(months ? ctx.months : ctx.years).map((cell) => (
            <button
              key={cell.value}
              type="button"
              tabIndex={tabIndex}
              aria-pressed={cell.selected}
              onClick={() => (months ? ctx.chooseMonth(cell.value) : ctx.chooseYear(cell.value))}
            >
              {cell.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function drawMenu(ctx: GridMenuContext<Row>) {
  // 列メニュー(見出しの ⋮)は内製のまま。差し替えるのは右クリックのメニューだけ。
  if (ctx.menu !== 'cell') return undefined;
  const actions = ctx.items.filter((item): item is GridMenuActionItem => item.kind === 'action');
  const button = (item: GridMenuActionItem) => (
    <button key={item.id} type="button" role="menuitem" disabled={item.disabled} data-danger={item.danger} onClick={item.select}>
      {isQuick(item) ? <span aria-hidden>{QUICK_MARK[item.name ?? '']}</span> : null}
      {item.label}
      {!isQuick(item) && item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
    </button>
  );
  return (
    <div className="lk-menu">
      <div className="lk-menu-quick">{actions.filter(isQuick).map(button)}</div>
      {actions.filter((item) => !isQuick(item)).map(button)}
    </div>
  );
}

// iframe の URL の ?mode=。サーバーとハイドレーションの間は null。
const subscribeNothing = () => () => {};
const getMode = () => new URLSearchParams(window.location.search).get('mode') ?? '';
const useMode = () => useSyncExternalStore<string | null>(subscribeNothing, getMode, () => null);

export function LookTable() {
  const lang = useFrameLang();
  const mode = useMode();
  if (lang === null || mode === null) return null;
  return <LookTableBody lang={lang} ownParts={mode === 'parts' || mode === 'own'} ownLook={mode === 'own'} />;
}

function LookTableBody({ lang, ownParts, ownLook }: { lang: Lang; ownParts: boolean; ownLook: boolean }) {
  const text = TEXT[lang];
  const gridRef = useRef<SpreadsheetGridHandle<Row>>(null);
  const [rows, setRows] = useState<Row[]>(() => START.map((row, index) => ({ id: index + 1, name: text.names[index] ?? '', ...row })));

  const columns = useMemo<GridColumn<Row>[]>(() => {
    const people = text.people.map((label, index) => ({
      value: `u${index + 1}`,
      label,
      data: { color: COLORS[index] ?? '', team: text.teams[index < 2 ? 0 : 1] ?? '' } satisfies Person,
    }));
    const find = (value: unknown) => people.find((person) => person.value === value);
    const base: GridColumn<Row>[] = [
      { key: 'name', title: text.name, width: 180, flex: 1, minWidth: 160, filterType: 'text' },
      {
        key: 'owner',
        title: text.owner,
        width: 160,
        filterType: 'set',
        editor: { type: 'select', options: people },
        valueFormatter: ({ value }) => find(value)?.label ?? '',
      },
      { key: 'star', title: text.star, width: 110, align: 'right', filterType: 'number', editor: { type: 'number', min: 1, max: 3, integer: true } },
      { key: 'due', title: text.due, width: 124, filterType: 'dateSet', editor: { type: 'date' } },
      {
        key: 'done',
        title: text.done,
        width: 150,
        filterType: 'number',
        align: 'right',
        editor: { type: 'number', min: 0, max: 100 },
        valueFormatter: ({ value }) => `${String(value)}%`,
      },
    ];
    if (!ownParts) return base;
    const cells: Record<string, GridColumn<Row>['renderCell']> = {
      owner: ({ value }) => {
        const person = find(value);
        return person ? (
          <span className="lk-owner">
            <Avatar label={person.label} color={person.data.color} />
            {person.label}
          </span>
        ) : null;
      },
      star: ({ value, setValue }) => (
        <span className="lk-stars">
          {[1, 2, 3].map((level) => (
            <button
              key={level}
              type="button"
              tabIndex={-1}
              aria-label={`${text.star} ${level}`}
              data-on={level <= Number(value)}
              onClick={() => setValue(level)}
            >
              ★
            </button>
          ))}
        </span>
      ),
      done: ({ value }) => (
        <span className="lk-progress">
          <span>
            <i style={{ width: `${Number(value)}%` }} />
          </span>
          {String(value)}%
        </span>
      ),
    };
    return base.map((column) => ({
      ...column,
      align: undefined,
      renderCell: cells[column.key],
      renderHeader: () => (
        <span className="lk-head">
          <i aria-hidden>{HEAD_MARK[column.key]}</i>
          {column.title}
        </span>
      ),
    }));
  }, [ownParts, text]);

  const addRow = () =>
    gridRef.current?.applyRows((current) => [
      ...current,
      { id: Math.max(0, ...current.map((row) => row.id)) + 1, name: text.added, owner: 'u1', star: 1, due: '2027-01-31', done: 0 },
    ]);

  return (
    <div className="min-h-screen bg-fd-background p-px text-fd-foreground">
      <SpreadsheetGrid
        ref={gridRef}
        rows={rows}
        columns={columns}
        onRowsChange={setRows}
        rowKeyGetter={(row) => row.id}
        height={318}
        rowHeight={36}
        enableContextMenu="standard"
        showBottomBar={false}
        theme="class"
        localeText={lang === 'en' ? localeTextEn : undefined}
        className={ownLook ? 'my-look' : undefined}
        optionHeight={ownParts ? 44 : undefined}
        renderOption={ownParts ? drawOption : undefined}
        renderCalendar={ownParts ? drawCalendar : undefined}
        renderMenu={ownParts ? drawMenu : undefined}
        renderTopBar={
          ownParts
            ? () => (
                <div className="lk-bar">
                  <b>{text.title}</b>
                  <span>{text.summary(rows.length, rows.filter((row) => row.done === 100).length)}</span>
                  <button type="button" onClick={addRow}>
                    {text.add}
                  </button>
                </div>
              )
            : undefined
        }
      />
    </div>
  );
}