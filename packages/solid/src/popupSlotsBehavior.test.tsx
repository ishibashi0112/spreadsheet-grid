// 追加(2.3.0 / ポップアップの差し替え口の 1 回目。別視点の見直し S-中1 / S-中2 / S-低2 / S-低3 / R-中1): Solid 版だけの動き
//   (口を呼ぶ時・描き直しの量・描いたボタンのフォーカス)を固定します。React 版と同じ DOM になるかは parity/popupSlots。
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { For, createSignal, flush } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { fireEvent, render } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import type { GridCalendarContext, GridOptionContext } from '@ishibashi0112/spreadsheet-grid-core';
import { FilterDateField } from './view/FilterDateField';
import { FilterDateColumnContext, PopupSlotsContext, type PopupSlots } from './context/popupSlots';
import { SpreadsheetGrid, type GridColumn } from './index';

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
});

// 関数の本体で操作を分割代入し、日は <For> で描く(よくある書き方)。
const makeCalendar = () =>
  vi.fn((ctx: GridCalendarContext): JSX.Element => {
    const { chooseDay, navigate } = ctx;
    return (
      <div class="my-cal">
        <button type="button" class="my-prev" onClick={() => navigate(-1)} />
        <span class="my-month">{`${ctx.year}-${ctx.month}`}</span>
        <For each={ctx.days}>
          {(day) => (
            <button
              type="button"
              class={day.selected ? 'my-day is-selected' : 'my-day'}
              data-key={day.key}
              onClick={() => chooseDay(day.key)}
            >
              {day.day}
            </button>
          )}
        </For>
      </div>
    );
  });

const renderField = (slots: PopupSlots) => {
  const [value, setValue] = createSignal('2026-12-05');
  const onCommit = vi.fn((next: string) => setValue(next));
  const utils = render(() => (
    <PopupSlotsContext value={slots}>
      <FilterDateColumnContext value="due">
        <FilterDateField value={value()} onCommit={onCommit} ariaLabel="条件の日付" onRequestClose={() => {}} />
      </FilterDateColumnContext>
    </PopupSlotsContext>
  ));
  flush();
  const open = () => {
    fireEvent.pointerDown(utils.container.querySelector('.ssg-dp-cal-btn')!);
    flush();
  };
  const dayButton = (key: string) => utils.container.querySelector<HTMLElement>(`.my-day[data-key="${key}"]`);
  return { ...utils, setValue, onCommit, open, dayButton };
};

describe('列フィルターの日付の欄の renderCalendar(Solid 版)', () => {
  it('カレンダーを開くまでは呼ばない(S-中1)', () => {
    const renderCalendar = makeCalendar();
    const { container, open } = renderField({ renderCalendar });
    fireEvent.input(container.querySelector('.ssg-dp-input')!, { target: { value: '2026/12/0' } });
    flush();
    expect(renderCalendar).not.toHaveBeenCalled();
    open();
    expect(renderCalendar).toHaveBeenCalledTimes(1);
  });

  it('選んだ日が替わっても、関数を呼び直さず、変わらない日のボタンは同じ要素のまま(S-中2 / S-低3)', () => {
    const renderCalendar = makeCalendar();
    const { open, setValue, dayButton } = renderField({ renderCalendar });
    open();
    const unchanged = dayButton('2026-12-20');
    expect(dayButton('2026-12-05')?.classList.contains('is-selected')).toBe(true);
    setValue('2026-12-09');
    flush();
    expect(renderCalendar).toHaveBeenCalledTimes(1);
    expect(dayButton('2026-12-20')).toBe(unchanged);
    expect(dayButton('2026-12-09')?.classList.contains('is-selected')).toBe(true);
    expect(dayButton('2026-12-05')?.classList.contains('is-selected')).toBe(false);
  });

  it('描いたボタンにフォーカスがあるまま日を選んで閉じると、フォーカスは欄の入力欄へ戻る(R-中1)', () => {
    const { container, open, onCommit, dayButton } = renderField({ renderCalendar: makeCalendar() });
    open();
    const day = dayButton('2026-12-09')!;
    day.focus();
    expect(document.activeElement).toBe(day);
    fireEvent.click(day);
    flush();
    expect(onCommit).toHaveBeenCalledWith('2026-12-09');
    expect(container.querySelector('.ssg-dp-panel')).toBeNull();
    expect(document.activeElement).toBe(container.querySelector('.ssg-dp-input'));
  });

  it('描き替えでフォーカスのあったボタンが消えても(前の月へ)、フォーカスは欄の入力欄へ戻る(R-中1)', () => {
    const { container, open, dayButton } = renderField({ renderCalendar: makeCalendar() });
    open();
    const day = dayButton('2026-12-09')!;
    day.focus();
    fireEvent.click(container.querySelector('.my-prev')!);
    flush();
    expect(container.querySelector('.my-month')?.textContent).toBe('2026-11');
    expect(day.isConnected).toBe(false);
    expect(document.activeElement).toBe(container.querySelector('.ssg-dp-input'));
  });

  it('欄の外を押して閉じたときはフォーカスを入力欄へ戻さない', () => {
    const { container, open, dayButton } = renderField({ renderCalendar: makeCalendar() });
    const outside = document.createElement('input');
    document.body.append(outside);
    try {
      open();
      dayButton('2026-12-09')!.focus();
      fireEvent.pointerDown(outside);
      flush();
      expect(container.querySelector('.ssg-dp-panel')).toBeNull();
      expect(document.activeElement).not.toBe(container.querySelector('.ssg-dp-input'));
    } finally {
      outside.remove();
    }
  });
});

type Row = { id: number; owner: string | null };
const PEOPLE = [
  { value: 'u1', label: '佐藤 葵', description: '営業部' },
  { value: 'u2', label: '鈴木 大翔', description: '経理部' },
  { value: 'u3', label: '高橋 蓮', description: '営業部' },
];

describe('renderOption(Solid 版)', () => {
  it('↑ ↓ でハイライトが動いても、ctx.match を本体で読んだ中身を描き直さない(S-低2)', () => {
    const renderOption = vi.fn((ctx: GridOptionContext): JSX.Element => {
      const match = ctx.match;
      return (
        <span class="my-option" data-active={String(ctx.active)}>
          {ctx.option.label}
          {match?.description ? <mark>{ctx.option.description?.slice(match.description[0], match.description[1])}</mark> : null}
        </span>
      );
    });
    const columns: GridColumn<Row>[] = [
      { key: 'id', title: 'ID', width: 60 },
      { key: 'owner', title: '担当', width: 140, editable: true, editor: { type: 'select', options: PEOPLE, search: true } },
    ];
    const { container } = render(() => (
      <SpreadsheetGrid<Row>
        rows={[{ id: 1, owner: null }]}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={() => {}}
        renderOption={renderOption}
      />
    ));
    flush();
    const cell = container.querySelector<HTMLElement>('.ssg-body-row[data-row-index="0"] [data-ssg-col-key="owner"]')!;
    fireEvent.pointerDown(cell, { button: 0, pointerId: 1 });
    flush();
    fireEvent.pointerUp(window, { button: 0, pointerId: 1 });
    flush();
    fireEvent.doubleClick(cell);
    flush();
    const input = document.querySelector<HTMLInputElement>('.ssg-cell-editor-input')!;
    fireEvent.input(input, { target: { value: '営業' } });
    flush();
    const marks = () => Array.from(document.querySelectorAll('.ssg-select-editor-popover .my-option mark')).map((m) => m.textContent);
    expect(marks()).toEqual(['営業', '営業']);
    const calls = renderOption.mock.calls.length;
    const active = () =>
      Array.from(document.querySelectorAll<HTMLElement>('.ssg-select-editor-popover .my-option')).map((o) => o.dataset.active);
    expect(active()).toEqual(['true', 'false']);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    flush();
    expect(active()).toEqual(['false', 'true']);
    expect(renderOption.mock.calls.length).toBe(calls);
  });
});