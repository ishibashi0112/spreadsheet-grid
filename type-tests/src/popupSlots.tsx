// 2.3.0 で足したポップアップの中身を描く口(renderCalendar / renderCalendarDay / renderOption)と optionHeight の型。
//   正しい書き方が通り、間違いが型エラーになることを確かめます(`exactOptionalPropertyTypes` でも)。
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid';
import { createSpreadsheetGrid, standardFeatures } from '@ishibashi0112/spreadsheet-grid/lite';
import type {
  GridCalendarCell,
  GridCalendarContext,
  GridCalendarDay,
  GridCalendarDayContext,
  GridCalendarTexts,
  GridCalendarView,
  GridColumn,
  GridOptionContext,
  GridOptionList,
  GridSelectEditorOption,
  SpreadsheetGridProps,
} from '@ishibashi0112/spreadsheet-grid';
import { assertType, type Equal } from './expect.js';

type Visit = { id: number; who: string; date: string };

declare const flag: boolean;

assertType<Equal<GridCalendarView, 'days' | 'months' | 'years'>>();
assertType<Equal<GridOptionList, 'select' | 'multiSelect' | 'time'>>();
assertType<Equal<GridCalendarDay, { key: string; day: number; inMonth: boolean; today: boolean; selected: boolean; label: string }>>();
assertType<Equal<GridCalendarCell, { value: number; label: string; selected: boolean }>>();
assertType<Equal<keyof GridCalendarTexts, 'previous' | 'next' | 'changeView' | 'today' | 'clear' | 'back'>>();
assertType<Equal<GridCalendarDayContext, { where: 'editor' | 'filter'; columnKey: string }>>();

const columns: GridColumn<Visit>[] = [
  { key: 'who', title: '担当', width: 120, editor: { type: 'select', options: [{ value: 'u1', label: '佐藤', data: { color: '#e11d48' } }] } },
  { key: 'date', title: '日付', width: 120, editor: { type: 'date', picker: 'calendar' } },
];

const renderCalendar = (ctx: GridCalendarContext) => {
  assertType<Equal<typeof ctx.where, 'editor' | 'filter'>>();
  assertType<Equal<typeof ctx.focusable, boolean>>();
  assertType<Equal<typeof ctx.view, GridCalendarView>>();
  assertType<Equal<typeof ctx.month, number>>();
  assertType<Equal<typeof ctx.selected, string | null>>();
  assertType<Equal<typeof ctx.days, readonly GridCalendarDay[]>>();
  assertType<Equal<typeof ctx.months, readonly GridCalendarCell[]>>();
  assertType<Equal<typeof ctx.weekdays, readonly string[]>>();
  ctx.navigate(1);
  ctx.navigate(-1);
  // @ts-expect-error navigate は 1 か -1
  ctx.navigate(2);
  ctx.chooseMonth(12);
  ctx.chooseYear(2027);
  // @ts-expect-error chooseDay は 'YYYY-MM-DD' の文字列
  ctx.chooseDay(5);
  const tabIndex = ctx.focusable ? 0 : -1;
  return (
    <div>
      <button type="button" tabIndex={tabIndex} aria-label={ctx.texts.previous} onClick={() => ctx.navigate(-1)}>‹</button>
      <button type="button" tabIndex={tabIndex} onClick={ctx.drillUp}>{ctx.title}</button>
      {ctx.days.map((day) => (
        <button key={day.key} type="button" tabIndex={tabIndex} aria-label={day.label} onClick={() => ctx.chooseDay(day.key)}>
          {day.day}
        </button>
      ))}
      <button type="button" tabIndex={tabIndex} onClick={ctx.chooseToday}>{ctx.texts.today}</button>
      <button type="button" tabIndex={tabIndex} onClick={ctx.clear}>{ctx.texts.clear}</button>
    </div>
  );
};

const renderOption = (ctx: GridOptionContext) => {
  assertType<Equal<typeof ctx.list, GridOptionList>>();
  assertType<Equal<typeof ctx.option, GridSelectEditorOption>>();
  assertType<Equal<typeof ctx.active, boolean>>();
  const range = ctx.match?.label;
  assertType<Equal<typeof range, readonly [number, number] | undefined>>();
  const color = (ctx.option.data as { color?: string } | undefined)?.color;
  return (
    <span>
      <span style={{ background: color }} />
      {ctx.option.label}
      {ctx.selected ? '✓' : null}
    </span>
  );
};

export const full = (rows: Visit[]) => (
  <SpreadsheetGrid
    rows={rows}
    columns={columns}
    renderCalendar={flag ? renderCalendar : undefined}
    renderCalendarDay={(day, ctx) => {
      assertType<Equal<typeof ctx.columnKey, string>>();
      return day.today ? <strong>{day.day}</strong> : day.day;
    }}
    renderOption={renderOption}
    optionHeight={flag ? undefined : 36}
  />
);

const LiteGrid = createSpreadsheetGrid({ features: standardFeatures });

export const lite = (rows: Visit[]) => <LiteGrid rows={rows} columns={columns} renderOption={renderOption} optionHeight={32} />;

// @ts-expect-error optionHeight は数
export const wrongHeight: Partial<SpreadsheetGridProps<Visit>> = { optionHeight: '32px' };

// @ts-expect-error renderCalendarDay の 1 つ目は日のマス(文字ではない)
export const wrongDay: Partial<SpreadsheetGridProps<Visit>> = { renderCalendarDay: (day: string) => day };