// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): renderCalendar / renderCalendarDay / renderOption / optionHeight を、React 版と
//   Solid 版で同じ操作に動かして、DOM(本体とポップアップ)と通知が同じかを見ます。描く関数はそれぞれのフレームワークで書き、同じ
//   DOM になる形にします(Solid は文脈を JSX の中で読む = 値が変わると付いてくる。React は描き直すたびに呼ぶ)。
import { beforeAll, describe, expect, it } from 'vitest';
import { For, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { fireEvent } from '@solidjs/testing-library';
import { createElement, type ReactNode } from 'react';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import type { GridCalendarContext, GridCalendarDay, GridOptionContext } from '@ishibashi0112/spreadsheet-grid-core';
import { expectParity, type Framework, type ParityContext } from './harness';

type Row = { id: number; day: string | null; at: string | null; owner: string | null; tags: string[]; slot: string | null; due: string };

const PEOPLE = [
  { value: 'u1', label: '佐藤 葵', description: '営業部', data: { color: 'red' } },
  { value: 'u2', label: '鈴木 大翔', description: '経理部', data: { color: 'blue' } },
  { value: 'u3', label: '高橋 蓮', description: '営業部', data: { color: 'green' } },
];

const baseColumns = [
  { key: 'id', title: 'ID', width: 60 },
  { key: 'day', title: '締め日', width: 120, editable: true, editor: { type: 'date', picker: 'calendar' } },
  { key: 'at', title: '確認', width: 160, editable: true, editor: { type: 'datetime', timeInput: true } },
  { key: 'owner', title: '担当', width: 120, editable: true, editor: { type: 'select', options: PEOPLE } },
  { key: 'tags', title: '担当(複数)', width: 120, editable: true, editor: { type: 'select', options: PEOPLE, multiple: true } },
  { key: 'slot', title: '枠', width: 90, editable: true, editor: { type: 'time', picker: 'list', step: 30 } },
  { key: 'due', title: '期日', width: 120 },
];

const makeRows = (): Row[] => [
  { id: 1, day: '2026-12-05', at: null, owner: 'u1', tags: ['u2'], slot: '10:00', due: '2026-12-05' },
  { id: 2, day: null, at: null, owner: null, tags: [], slot: null, due: '2026-12-20' },
];

beforeAll(async () => {
  installJsdomLayoutStubs({ width: 1000, height: 400 });
  const reactLite = (await import(/* @vite-ignore */ new URL('../../../react/src/lite.ts', import.meta.url).pathname)) as {
    preloadGridPopups: () => Promise<void>;
  };
  await reactLite.preloadGridPopups();
});

// ---- 描く関数(React と Solid で同じ DOM)----

const reactCalendar = (ctx: GridCalendarContext): ReactNode =>
  createElement(
    'div',
    { className: 'my-cal', 'data-where': ctx.where, 'data-column': ctx.columnKey, 'data-focusable': String(ctx.focusable) },
    createElement('button', {
      type: 'button',
      tabIndex: ctx.focusable ? 0 : -1,
      className: 'my-prev',
      'aria-label': ctx.texts.previous,
      onClick: () => ctx.navigate(-1),
    }),
    createElement('span', { className: 'my-title' }, ctx.title),
    createElement('span', { className: 'my-month' }, `${ctx.year}-${ctx.month}`),
    ...ctx.days
      .filter((day) => day.inMonth)
      .map((day) =>
        createElement(
          'button',
          {
            key: day.key,
            type: 'button',
            tabIndex: ctx.focusable ? 0 : -1,
            className: day.selected ? 'my-day is-selected' : 'my-day',
            'aria-label': day.label,
            onClick: () => ctx.chooseDay(day.key),
          },
          day.day,
        ),
      ),
    createElement('button', { type: 'button', className: 'my-clear', onClick: () => ctx.clear() }, ctx.texts.clear),
  );

const solidCalendar = (ctx: GridCalendarContext): JSX.Element => (
  <div class="my-cal" data-where={ctx.where} data-column={ctx.columnKey} data-focusable={String(ctx.focusable)}>
    <button
      type="button"
      tabindex={ctx.focusable ? 0 : -1}
      class="my-prev"
      aria-label={ctx.texts.previous}
      onClick={() => ctx.navigate(-1)}
    />
    <span class="my-title">{ctx.title}</span>
    <span class="my-month">{`${ctx.year}-${ctx.month}`}</span>
    <For each={ctx.days.filter((day) => day.inMonth)}>
      {(day) => (
        <button
          type="button"
          tabindex={ctx.focusable ? 0 : -1}
          class={day.selected ? 'my-day is-selected' : 'my-day'}
          aria-label={day.label}
          onClick={() => ctx.chooseDay(day.key)}
        >
          {day.day}
        </button>
      )}
    </For>
    <button type="button" class="my-clear" onClick={() => ctx.clear()}>
      {ctx.texts.clear}
    </button>
  </div>
);

const calendarFor = (framework: Framework) => (framework === 'react' ? reactCalendar : solidCalendar);

const reactDay = (day: GridCalendarDay, ctx: { where: string; columnKey: string }): ReactNode =>
  createElement(
    'span',
    { className: 'my-day-inner', 'data-where': ctx.where, 'data-column': ctx.columnKey },
    day.day,
    day.key.endsWith('-25') ? createElement('i', { className: 'dot' }) : null,
  );

const solidDay = (day: GridCalendarDay, ctx: { where: string; columnKey: string }): JSX.Element => (
  <span class="my-day-inner" data-where={ctx.where} data-column={ctx.columnKey}>
    {day.day}
    <Show when={day.key.endsWith('-25')}>
      <i class="dot" />
    </Show>
  </span>
);

const dayFor = (framework: Framework) => (framework === 'react' ? reactDay : solidDay);

const reactOption = (ctx: GridOptionContext): ReactNode =>
  createElement(
    'span',
    {
      className: 'my-option',
      'data-list': ctx.list,
      'data-active': String(ctx.active),
      'data-selected': String(ctx.selected),
      'data-index': String(ctx.index),
    },
    ctx.option.label,
    ctx.match?.label ? createElement('mark', null, ctx.option.label.slice(ctx.match.label[0], ctx.match.label[1])) : null,
  );

const solidOption = (ctx: GridOptionContext): JSX.Element => (
  <span
    class="my-option"
    data-list={ctx.list}
    data-active={String(ctx.active)}
    data-selected={String(ctx.selected)}
    data-index={String(ctx.index)}
  >
    {ctx.option.label}
    <Show when={ctx.match?.label}>
      {(range) => <mark>{ctx.option.label.slice(range()[0], range()[1])}</mark>}
    </Show>
  </span>
);

const optionFor = (framework: Framework) => (framework === 'react' ? reactOption : solidOption);

// ---- 操作 ----

const call = (ctx: ParityContext, name: string, ...args: unknown[]) =>
  (ctx.handle()[name] as unknown as (...a: unknown[]) => unknown)(...args);

const editorInput = (ctx: ParityContext): HTMLInputElement => {
  const element = ctx.container.querySelector<HTMLInputElement>('.ssg-cell-editor-input');
  if (!element) {
    throw new Error(`[${ctx.framework}] エディタがありません`);
  }
  return element;
};
const openAt = async (ctx: ParityContext, row: number, col: number) => {
  await ctx.act(() => {
    call(ctx, 'setActiveCell', { row, col });
  });
  await ctx.act(() => {
    fireEvent.keyDown(ctx.shell(), { key: 'F2' });
  });
};
const press = async (ctx: ParityContext, key: string) => {
  await ctx.act(() => {
    fireEvent.keyDown(editorInput(ctx), { key });
  });
};
const clickIn = async (ctx: ParityContext, selector: string, pick: (element: HTMLElement) => boolean = () => true) => {
  await ctx.act(() => {
    const element = Array.from(document.querySelectorAll<HTMLElement>(selector)).find(pick);
    if (!element) {
      throw new Error(`[${ctx.framework}] ${selector} がありません`);
    }
    fireEvent.click(element);
  });
};
const logRow = (ctx: ParityContext, label: string) => {
  const { day, at, owner, tags, slot } = ctx.rows()[0] as Row;
  ctx.log(label, { day, at, owner, tags, slot });
};
const rowAt = (ctx: ParityContext, index: number) => ctx.rows()[index] as Row;

const pointer = { button: 0, pointerId: 1, isPrimary: true, pointerType: 'mouse' };
const menuItem = (label: string) =>
  Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((el) => el.textContent?.includes(label));
const openFilter = async (ctx: ParityContext, key: string) => {
  await ctx.act(() => {
    const button = ctx.header(key).querySelector<HTMLButtonElement>('.ssg-icon-btn');
    if (!button) {
      throw new Error(`[${ctx.framework}] ⋮ がありません: ${key}`);
    }
    fireEvent.pointerDown(button, pointer);
    fireEvent.pointerUp(button, pointer);
    fireEvent.click(button, { detail: 1 });
  });
  await ctx.act(() => {
    const item = menuItem('フィルター');
    if (!item) {
      throw new Error(`[${ctx.framework}] 「フィルター…」がありません`);
    }
    fireEvent.click(item, { detail: 1 });
  }, 60);
};
const openFilterCalendar = async (ctx: ParityContext) => {
  await ctx.act(() => {
    const field = document.querySelector<HTMLInputElement>('input[aria-label="開始日"]');
    const button = field?.closest('.ssg-dp-field')?.querySelector<HTMLElement>('.ssg-dp-cal-btn');
    if (!button) {
      throw new Error(`[${ctx.framework}] 開始日のカレンダーのボタンがありません`);
    }
    fireEvent.pointerDown(button, pointer);
    fireEvent.click(button);
  });
};

const props = (overrides: Record<string, unknown>) => ({
  rows: makeRows(),
  columns: baseColumns,
  rowKeyGetter: (row: Row) => row.id,
  height: 300,
  ...overrides,
});

const features = ['dateTimeEditors', 'multiSelect', 'selectSearch'];
const filterColumns = baseColumns.map((column) => (column.key === 'due' ? { ...column, filterType: 'dateSet' } : column));

describe('React 版と同じポップアップの差し替え口', () => {
  it('renderCalendar(セルのエディタ): 開く・前の月・↑・日を押して確定', async () => {
    await expectParity({
      features,
      props: (framework) => props({ renderCalendar: calendarFor(framework) }),
      watch: ['onRowsChange'],
      steps: async (ctx) => {
        await openAt(ctx, 0, 1);
        ctx.snapshot('開いた(描いたカレンダー)');
        expect(document.querySelector('.ssg-date-editor-popover .my-cal')).not.toBeNull();
        expect(document.querySelector('.ssg-date-editor-popover .ssg-dp-days')).toBeNull();
        await press(ctx, 'ArrowUp');
        ctx.snapshot('↑ で次の日');
        expect(document.querySelector('.my-day.is-selected')?.textContent).toBe('6');
        await clickIn(ctx, '.my-prev');
        ctx.snapshot('前の月');
        expect(document.querySelector('.my-month')?.textContent).toBe('2026-11');
        await clickIn(ctx, '.my-day', (element) => element.textContent === '20');
        ctx.snapshot('日を押して確定');
        logRow(ctx, '確定した後');
        expect(rowAt(ctx, 0).day).toBe('2026-11-20');
      },
    });
  });

  it('renderCalendar(日時): 日を押しても続け、時刻の入力欄はグリッドが描く', async () => {
    await expectParity({
      features,
      props: (framework) => props({ renderCalendar: calendarFor(framework) }),
      watch: ['onRowsChange'],
      steps: async (ctx) => {
        await openAt(ctx, 0, 2);
        ctx.snapshot('開いた(描いたカレンダーと時刻の入力欄)');
        expect(document.querySelector('.ssg-date-editor-popover .ssg-date-editor-time-input')).not.toBeNull();
        await clickIn(ctx, '.my-day', (element) => element.textContent === '10');
        ctx.snapshot('日を押した(閉じない)');
        expect(document.querySelector('.ssg-date-editor-popover')).not.toBeNull();
        await press(ctx, 'Enter');
        logRow(ctx, 'Enter の後');
      },
    });
  });

  it('renderCalendarDay: 日のマスの中身だけ', async () => {
    await expectParity({
      features,
      props: (framework) => props({ renderCalendarDay: dayFor(framework) }),
      watch: ['onRowsChange'],
      steps: async (ctx) => {
        await openAt(ctx, 0, 1);
        ctx.snapshot('開いた(日の中身)');
        expect(document.querySelectorAll('.ssg-date-editor-popover .ssg-dp-day .my-day-inner')).toHaveLength(42);
        await press(ctx, 'ArrowDown');
        ctx.snapshot('↓ で前の日');
        await clickIn(ctx, '.ssg-date-editor-popover .ssg-dp-day', (element) => element.getAttribute('data-ssg-date') === '2026-12-25');
        logRow(ctx, '25 日を押した後');
        expect(rowAt(ctx, 0).day).toBe('2026-12-25');
      },
    });
  });

  it('列フィルターの日付の欄: renderCalendar と renderCalendarDay', async () => {
    await expectParity({
      features: [...features, 'filtering', 'columnMenu'],
      props: (framework) => props({ columns: filterColumns, renderCalendar: calendarFor(framework) }),
      watch: ['onFiltersChange'],
      steps: async (ctx) => {
        await openFilter(ctx, 'due');
        await openFilterCalendar(ctx);
        ctx.snapshot('欄のカレンダー(描いた中身)');
        const mine = document.querySelector<HTMLElement>('.ssg-dp-panel .my-cal');
        expect(mine?.dataset).toMatchObject({ where: 'filter', column: 'due', focusable: 'true' });
        await clickIn(ctx, '.ssg-dp-panel .my-prev');
        ctx.snapshot('前の月');
        await clickIn(ctx, '.ssg-dp-panel .my-day', (element) => element.textContent === '9');
        ctx.snapshot('日を押した(欄に入って閉じる)');
        expect(document.querySelector('.ssg-dp-panel')).toBeNull();
        expect(document.querySelector<HTMLInputElement>('input[aria-label="開始日"]')?.value).not.toBe('');
      },
    });
    await expectParity({
      features: [...features, 'filtering', 'columnMenu'],
      props: (framework) => props({ columns: filterColumns, renderCalendarDay: dayFor(framework) }),
      steps: async (ctx) => {
        await openFilter(ctx, 'due');
        await openFilterCalendar(ctx);
        ctx.snapshot('欄のカレンダー(日の中身)');
        expect(document.querySelector<HTMLElement>('.ssg-dp-panel .my-day-inner')?.dataset).toMatchObject({
          where: 'filter',
          column: 'due',
        });
      },
    });
  });

  it('renderOption と optionHeight(select): 行の箱はグリッド、中身は描いたもの', async () => {
    await expectParity({
      features,
      props: (framework) => props({ renderOption: optionFor(framework), optionHeight: 40 }),
      watch: ['onRowsChange'],
      steps: async (ctx) => {
        await openAt(ctx, 0, 3);
        ctx.snapshot('開いた');
        const rows = document.querySelectorAll<HTMLElement>('.ssg-select-editor-popover [role="option"]');
        expect(rows).toHaveLength(3);
        expect(rows[0]?.style.height).toBe('40px');
        await press(ctx, 'ArrowDown');
        ctx.snapshot('↓ でハイライトが動く');
        await clickIn(ctx, '.ssg-select-editor-popover [role="option"]', (element) => element.textContent === '高橋 蓮');
        logRow(ctx, '押した後');
        expect(rowAt(ctx, 0).owner).toBe('u3');
      },
    });
  });

  it('renderOption(検索つき): 当たった所を ctx.match で渡す・開いた文字は候補の名前', async () => {
    const columns = baseColumns.map((column) =>
      column.key === 'owner' ? { ...column, editor: { type: 'select', options: PEOPLE, search: true } } : column,
    );
    await expectParity({
      features,
      props: (framework) => props({ columns, renderOption: optionFor(framework) }),
      watch: ['onRowsChange'],
      steps: async (ctx) => {
        await openAt(ctx, 0, 3);
        ctx.snapshot('開いた');
        // valueFormatter の無い列でも、開いた入力欄は候補の名前(Solid 版は 1.7.0 から値の「u1」だった)。
        expect(editorInput(ctx).value).toBe('佐藤 葵');
        await ctx.act(() => {
          fireEvent.input(editorInput(ctx), { target: { value: '鈴木' } });
        }, 60);
        ctx.snapshot('「鈴木」を打った');
        expect(document.querySelector('.ssg-select-editor-popover [role="option"] mark')?.textContent).toBe('鈴木');
        await press(ctx, 'Enter');
        logRow(ctx, 'Enter の後');
      },
    });
  });

  it('renderOption(複数): チェックを ctx.selected で渡し、押すと切り替わる', async () => {
    await expectParity({
      features,
      props: (framework) => props({ renderOption: optionFor(framework) }),
      watch: ['onRowsChange'],
      steps: async (ctx) => {
        await openAt(ctx, 0, 4);
        ctx.snapshot('開いた');
        await clickIn(ctx, '.ssg-select-editor-popover [role="option"]', (element) => element.textContent === '佐藤 葵');
        ctx.snapshot('1 つ目を足した');
        await press(ctx, 'Enter');
        logRow(ctx, 'Enter の後');
      },
    });
  });

  it('renderOption と optionHeight(時刻の一覧)', async () => {
    await expectParity({
      features,
      props: (framework) => props({ renderOption: optionFor(framework), optionHeight: 36 }),
      watch: ['onRowsChange'],
      steps: async (ctx) => {
        await openAt(ctx, 0, 5);
        ctx.snapshot('開いた');
        const current = Array.from(document.querySelectorAll<HTMLElement>('.ssg-date-editor-popover [role="option"]')).find(
          (element) => element.querySelector<HTMLElement>('.my-option')?.dataset.selected === 'true',
        );
        expect(current?.style.height).toBe('36px');
        expect(current?.querySelector<HTMLElement>('.my-option')?.dataset.list).toBe('time');
        await press(ctx, 'ArrowDown');
        ctx.snapshot('↓');
        await press(ctx, 'Enter');
        logRow(ctx, 'Enter の後');
      },
    });
  });

  it('undefined を返したときは標準の中身(2.8.0): カレンダーは月ごと、日と候補は 1 つずつ', async () => {
    const december = (framework: Framework) => (ctx: GridCalendarContext) =>
      ctx.month === 12 ? (calendarFor(framework)(ctx) as never) : undefined;
    await expectParity({
      features,
      props: (framework) => props({ renderCalendar: december(framework) }),
      watch: ['onRowsChange'],
      steps: async (ctx) => {
        await openAt(ctx, 0, 1);
        ctx.snapshot('12 月(描いたカレンダー)');
        expect(document.querySelector('.ssg-date-editor-popover .my-cal')).not.toBeNull();
        await clickIn(ctx, '.my-prev');
        ctx.snapshot('11 月(標準のカレンダー)');
        expect(document.querySelector('.my-cal')).toBeNull();
        expect(document.querySelectorAll('.ssg-date-editor-standard .ssg-dp-day')).toHaveLength(42);
        await clickIn(ctx, '.ssg-dp-nav-btn', (element) => element.textContent === '›');
        ctx.snapshot('12 月へ戻る');
        expect(document.querySelector('.ssg-date-editor-standard')).toBeNull();
        await clickIn(ctx, '.my-prev');
        await clickIn(ctx, '.ssg-dp-day', (element) => element.getAttribute('data-ssg-date') === '2026-11-20');
        expect(rowAt(ctx, 0).day).toBe('2026-11-20');
      },
    });
    await expectParity({
      features: [...features, 'filtering', 'columnMenu'],
      props: (framework) =>
        props({
          columns: filterColumns,
          renderCalendar: (ctx: GridCalendarContext) =>
            ctx.where === 'editor' ? (calendarFor(framework)(ctx) as never) : undefined,
          renderCalendarDay: (day: GridCalendarDay, ctx: { where: string; columnKey: string }) =>
            day.key.endsWith('-25') ? (dayFor(framework)(day, ctx) as never) : undefined,
        }),
      steps: async (ctx) => {
        await openFilter(ctx, 'due');
        await openFilterCalendar(ctx);
        ctx.snapshot('欄のカレンダー(標準の枠と、25 日だけ描いた中身)');
        const panel = document.querySelector('.ssg-dp-panel');
        expect(panel?.classList.contains('ssg-dp-panel--custom')).toBe(false);
        const days = Array.from(panel?.querySelectorAll('.ssg-dp-day') ?? []);
        expect(days).toHaveLength(42);
        expect(days.every((day) => day.textContent !== '')).toBe(true);
        expect(panel!.querySelectorAll('.my-day-inner').length).toBeGreaterThan(0);
        expect(panel!.querySelectorAll('.my-day-inner').length).toBeLessThan(3);
      },
    });
  });

  it.each([
    ['select', 3, undefined],
    ['検索つき', 3, { type: 'select', options: PEOPLE, search: true }],
    ['複数', 4, undefined],
    ['時刻の一覧', 5, undefined],
  ])('renderOption が undefined を返した候補は標準の中身(2.8.0): %s', async (_name, col, editor) => {
    const columns = editor ? baseColumns.map((column, index) => (index === col ? { ...column, editor } : column)) : baseColumns;
    await expectParity({
      features,
      // ハイライトの候補だけ描く(↑ ↓ で描く候補が入れ替わる)。
      props: (framework) =>
        props({ columns, renderOption: (ctx: GridOptionContext) => (ctx.active ? (optionFor(framework)(ctx) as never) : undefined) }),
      steps: async (ctx) => {
        await openAt(ctx, 0, col);
        ctx.snapshot('開いた');
        const check = () => {
          const rows = Array.from(document.querySelectorAll('.ssg-select-editor-popover [role="option"]'));
          expect(rows.length).toBeGreaterThan(2);
          expect(rows.every((row) => row.textContent !== '')).toBe(true);
          expect(rows.filter((row) => row.querySelector('.my-option'))).toHaveLength(1);
          expect(rows.filter((row) => row.classList.contains('ssg-select-editor-option--custom'))).toHaveLength(1);
        };
        check();
        await press(ctx, 'ArrowDown');
        ctx.snapshot('↓');
        check();
      },
    });
  });
});