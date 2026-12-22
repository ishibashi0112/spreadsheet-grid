// 2.3.0 で足したポップアップの中身を描く口(renderCalendar / renderCalendarDay / renderOption)と optionHeight の Solid 版の型。
//   React 版と同じ書き方が通り、間違いが型エラーになることを確かめます。
import { For, Show } from 'solid-js';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid-solid';
import type {
  GridCalendarContext,
  GridCalendarDay,
  GridColumn,
  GridOptionContext,
  GridOptionList,
  GridSelectEditorOption,
  SpreadsheetGridProps,
} from '@ishibashi0112/spreadsheet-grid-solid';
import { assertType, type Equal } from './expect.js';

type Visit = { id: number; who: string; date: string };

declare const flag: boolean;

const columns: GridColumn<Visit>[] = [
  { key: 'who', title: '担当', width: 120, editor: { type: 'select', options: [{ value: 'u1', label: '佐藤' }] } },
  { key: 'date', title: '日付', width: 120, editor: { type: 'date', picker: 'calendar' } },
];

// ctx の項目は読んだときの今の値なので、JSX の中で読む(Solid 2.0 の属性は小文字の tabindex)
const renderCalendar = (ctx: GridCalendarContext) => {
  assertType<Equal<typeof ctx.days, readonly GridCalendarDay[]>>();
  // @ts-expect-error navigate は 1 か -1
  ctx.navigate(0);
  return (
    <div>
      <button type="button" tabindex={ctx.focusable ? 0 : -1} onClick={() => ctx.navigate(-1)}>
        {ctx.title}
      </button>
      <For each={ctx.days}>
        {(day) => (
          <button type="button" tabindex={-1} aria-label={day.label} onClick={() => ctx.chooseDay(day.key)}>
            {day.day}
          </button>
        )}
      </For>
    </div>
  );
};

const renderOption = (ctx: GridOptionContext) => {
  assertType<Equal<typeof ctx.list, GridOptionList>>();
  assertType<Equal<typeof ctx.option, GridSelectEditorOption>>();
  return (
    <span>
      {ctx.option.label}
      <Show when={ctx.selected}>✓</Show>
    </span>
  );
};

export const grid = (rows: Visit[]) => (
  <SpreadsheetGrid
    rows={rows}
    columns={columns}
    renderCalendar={flag ? renderCalendar : undefined}
    renderCalendarDay={(day) => <span>{day.day}</span>}
    renderOption={renderOption}
    optionHeight={flag ? undefined : 36}
  />
);

// @ts-expect-error optionHeight は数
export const wrongHeight: Partial<SpreadsheetGridProps<Visit>> = { optionHeight: '32px' };