// 2.5.0 で足した列の自前のフィルター画面(renderFilter / filterValueFormatter / collectFilterOptions)の Solid 版の型。
//   正しい書き方が通り、間違いが型エラーになることを確かめます(`exactOptionalPropertyTypes` でも)。
import { For } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid-solid';
import type { GridColumn, GridFilterContext, GridFilterOptions, GridFilterTexts } from '@ishibashi0112/spreadsheet-grid-solid';
import { assertType, type Equal } from './expect.js';

type Order = { id: number; status: string; amount: number };

declare const flag: boolean;
declare const rows: Order[];

assertType<Equal<keyof GridFilterTexts, 'title' | 'apply' | 'clear' | 'close'>>();
assertType<Equal<GridFilterOptions['status'], 'loading' | 'ready' | 'error'>>();
assertType<Equal<GridFilterContext['value'], unknown>>();
assertType<Equal<GridFilterContext['options'], GridFilterOptions | null>>();

const renderStatus = (ctx: GridFilterContext): JSX.Element => {
  const selected = () => (ctx.value ?? []) as string[];
  return (
    <div>
      <For each={ctx.options?.items}>
        {(option) => (
          <button
            type="button"
            aria-pressed={selected().includes(option.value) ? 'true' : 'false'}
            onClick={() => ctx.apply([...selected(), option.value])}
          >
            {option.label}
          </button>
        )}
      </For>
      <button type="button" onClick={() => ctx.clear()}>
        {ctx.texts.clear}
      </button>
    </div>
  );
};

const renderAmount = (ctx: GridFilterContext): JSX.Element => (
  <div>
    <strong>{ctx.title}</strong>
    <input type="range" value={Number(ctx.draft ?? 0)} onInput={(event) => ctx.setDraft(Number(event.currentTarget.value))} />
    <button
      type="button"
      onClick={() => {
        ctx.apply();
        ctx.close();
      }}
    >
      {ctx.texts.apply}
    </button>
    {ctx.footer}
  </div>
);

const columns: GridColumn<Order>[] = [
  {
    key: 'status',
    title: '状態',
    width: 120,
    filterType: 'custom',
    collectFilterOptions: true,
    filterFn: (row, filter) => (filter as { value: string[] }).value.includes(row.status),
    filterValueFormatter: (value) => {
      assertType<Equal<typeof value, unknown>>();
      return (value as string[]).join('・');
    },
    renderFilter: renderStatus,
  },
  {
    key: 'amount',
    title: '金額',
    width: 120,
    filterType: 'custom',
    // 省略可の項目には undefined も渡せる
    collectFilterOptions: flag ? true : undefined,
    filterValueFormatter: flag ? (value) => String(value) : undefined,
    // undefined を返すと今までの文字の入力欄
    renderFilter: (ctx) => (flag ? undefined : renderAmount(ctx)),
  },
];

const wrongs: Partial<GridColumn<Order>>[] = [
  // @ts-expect-error 文字を返す
  { filterValueFormatter: (value) => value },
  // @ts-expect-error 真偽値
  { collectFilterOptions: 'status' },
  // @ts-expect-error options は null のことがある
  { renderFilter: (ctx) => <i>{ctx.options.items.length}</i> },
  // @ts-expect-error 無い項目
  { renderFilter: (ctx) => <i>{ctx.rows}</i> },
];

export const Grids = () => (
  <div data-wrongs={wrongs.length}>
    <SpreadsheetGrid rows={rows} columns={columns} />
  </div>
);