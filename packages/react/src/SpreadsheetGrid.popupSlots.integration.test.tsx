// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): renderCalendar / renderCalendarDay / renderOption / optionHeight を、グリッドの中で
//   開いて確定するまで固定します(セルのエディタのカレンダー・列フィルターの日付の欄・select・検索つき・複数・時刻の一覧)。
//   枠・キー・確定はグリッドのまま、中身だけが描いたものになることを見ます。
// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { createRef, useEffect, useState, type ReactNode } from 'react';
import type { Ref } from 'react';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';
import { FilterDateField } from './view/FilterDateField';
import { FilterDateColumnContext, PopupSlotsContext, type PopupSlots } from './hooks/usePopupSlots';
import type {
  GridCalendarContext,
  GridColumn,
  GridOptionContext,
  SpreadsheetGridHandle,
  SpreadsheetGridProps,
} from './model/gridTypes';

let restore: () => void;
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => {
  restore();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

type Row = { id: number; day: string | null; at: string | null; owner: string | null; tags: string[]; slot: string | null };

const PEOPLE = [
  { value: 'u1', label: '佐藤 葵', description: '営業部', data: { color: 'red' } },
  { value: 'u2', label: '鈴木 大翔', description: '経理部', data: { color: 'blue' } },
  { value: 'u3', label: '高橋 蓮', description: '営業部', data: { color: 'green' } },
];

const columns: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 60 },
  { key: 'day', title: '締め日', width: 120, editable: true, editor: { type: 'date', picker: 'calendar' } },
  { key: 'at', title: '確認', width: 160, editable: true, editor: { type: 'datetime', timeInput: true } },
  { key: 'owner', title: '担当', width: 120, editable: true, editor: { type: 'select', options: PEOPLE } },
  { key: 'tags', title: '担当(複数)', width: 120, editable: true, editor: { type: 'select', options: PEOPLE, multiple: true } },
  { key: 'slot', title: '枠', width: 90, editable: true, editor: { type: 'time', picker: 'list', step: 30 } },
];

const initialRows: Row[] = [{ id: 1, day: '2026-12-05', at: null, owner: 'u1', tags: ['u2'], slot: '10:00' }];

let currentRows: Row[] = [];

type Slots = Pick<SpreadsheetGridProps<Row>, 'renderCalendar' | 'renderCalendarDay' | 'renderOption' | 'optionHeight'>;

function Harness({ gridRef, slots, cols = columns }: { gridRef: Ref<SpreadsheetGridHandle<Row>>; slots: Slots; cols?: GridColumn<Row>[] }) {
  const [rows, setRows] = useState<Row[]>(initialRows);
  useEffect(() => {
    currentRows = rows;
  }, [rows]);
  return <SpreadsheetGrid ref={gridRef} columns={cols} rows={rows} onRowsChange={setRows} rowKeyGetter={(row) => row.id} {...slots} />;
}

const setup = (slots: Slots, cols?: GridColumn<Row>[]) => {
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  const utils = render(<Harness gridRef={ref} slots={slots} cols={cols} />);
  const shell = utils.container.querySelector<HTMLElement>('.ssg-shell')!;
  const openAt = (row: number, col: number) => {
    act(() => {
      ref.current?.setActiveCell({ row, col });
    });
    fireEvent.keyDown(shell, { key: 'F2' });
    return utils.container.querySelector<HTMLInputElement>('.ssg-cell-editor-input')!;
  };
  return { ...utils, ref, openAt };
};

// 押せる所はボタン(エディタのカレンダーはフォーカスを取らない)。
function MyCalendar({ ctx }: { ctx: GridCalendarContext }) {
  return (
    <div className="my-cal" data-where={ctx.where} data-column={ctx.columnKey} data-focusable={String(ctx.focusable)}>
      <button type="button" tabIndex={ctx.focusable ? 0 : -1} className="my-prev" aria-label={ctx.texts.previous} onClick={() => ctx.navigate(-1)} />
      <span className="my-title">{ctx.title}</span>
      <span className="my-month">{`${ctx.year}-${ctx.month}`}</span>
      {ctx.days
        .filter((day) => day.inMonth)
        .map((day) => (
          <button
            key={day.key}
            type="button"
            tabIndex={ctx.focusable ? 0 : -1}
            className={day.selected ? 'my-day is-selected' : 'my-day'}
            aria-label={day.label}
            onClick={() => ctx.chooseDay(day.key)}
          >
            {day.day}
          </button>
        ))}
      <button type="button" className="my-clear" onClick={ctx.clear}>
        {ctx.texts.clear}
      </button>
    </div>
  );
}

describe('renderCalendar(セルのエディタ)', () => {
  it('知らせと枠はグリッドのまま中身を描き、前の月へ動いて日を押すと確定する', () => {
    const renderCalendar = vi.fn((ctx: GridCalendarContext): ReactNode => <MyCalendar ctx={ctx} />);
    const { openAt } = setup({ renderCalendar });
    openAt(0, 1);
    const popup = document.querySelector<HTMLElement>('.ssg-date-editor-popover')!;
    expect(popup.getAttribute('role')).toBe('dialog');
    // 描いた中身は枠の幅を中身に合わせる(内製の 218px の固定を外す)
    expect(popup.classList.contains('ssg-date-editor-popover--custom')).toBe(true);
    const mine = popup.querySelector<HTMLElement>('.my-cal')!;
    expect(mine.dataset).toMatchObject({ where: 'editor', column: 'day', focusable: 'false' });
    expect(popup.querySelector('.ssg-dp-days')).toBeNull();
    expect(mine.querySelector('.my-title')?.textContent).toBe('2026年 12月');
    expect(mine.querySelector('.my-day.is-selected')?.getAttribute('aria-label')).toBe('2026年12月5日');
    fireEvent.click(mine.querySelector('.my-prev')!);
    expect(document.querySelector('.my-month')?.textContent).toBe('2026-11');
    const day = Array.from(document.querySelectorAll<HTMLElement>('.my-day')).find((b) => b.textContent === '20')!;
    fireEvent.click(day);
    expect(currentRows[0]?.day).toBe('2026-11-20');
    expect(document.querySelector('.ssg-date-editor-popover')).toBeNull();
  });

  it('日時は日を押しても続け、時刻の入力欄はグリッドが描く', () => {
    const { openAt } = setup({ renderCalendar: (ctx) => <MyCalendar ctx={ctx} /> });
    openAt(0, 2);
    const popup = document.querySelector<HTMLElement>('.ssg-date-editor-popover')!;
    expect(popup.querySelector('.my-cal')).not.toBeNull();
    expect(popup.querySelector('.ssg-date-editor-time-input')).not.toBeNull();
    fireEvent.click(Array.from(popup.querySelectorAll<HTMLElement>('.my-day'))[0]!);
    expect(document.querySelector('.ssg-date-editor-popover')).not.toBeNull();
  });

  it('↑ ↓ はグリッドが日を動かし、描いた中身も追う', () => {
    const { openAt } = setup({ renderCalendar: (ctx) => <MyCalendar ctx={ctx} /> });
    const input = openAt(0, 1);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(document.querySelector('.my-day.is-selected')?.textContent).toBe('6');
  });
});

describe('renderCalendarDay(日のマスの中身だけ)', () => {
  it('並び・ボタン・読み上げの名前は既定のまま、中身だけを描く', () => {
    const renderCalendarDay = vi.fn((day: { key: string; day: number }, ctx: { where: string; columnKey: string }) => (
      <span className="my-day-inner" data-where={ctx.where} data-column={ctx.columnKey}>
        {day.day}
        {day.key === '2026-12-25' ? <i className="dot" /> : null}
      </span>
    ));
    const { openAt } = setup({ renderCalendarDay });
    openAt(0, 1);
    const popup = document.querySelector<HTMLElement>('.ssg-date-editor-popover')!;
    expect(popup.classList.contains('ssg-date-editor-popover--custom')).toBe(false);
    const buttons = popup.querySelectorAll<HTMLElement>('.ssg-dp-day');
    expect(buttons).toHaveLength(42);
    const christmas = Array.from(buttons).find((b) => b.getAttribute('aria-label') === '2026年12月25日')!;
    expect(christmas.querySelector('.my-day-inner .dot')).not.toBeNull();
    expect(christmas.querySelector<HTMLElement>('.my-day-inner')!.dataset).toMatchObject({ where: 'editor', column: 'day' });
    fireEvent.click(christmas);
    expect(currentRows[0]?.day).toBe('2026-12-25');
  });
});

describe('列フィルターの日付の欄', () => {
  const renderField = (slots: PopupSlots, onCommit = vi.fn()) => {
    const utils = render(
      <PopupSlotsContext.Provider value={slots}>
        <FilterDateColumnContext.Provider value="due">
          <FilterDateField value="2026-12-05" onCommit={onCommit} ariaLabel="条件の日付" onRequestClose={() => {}} />
        </FilterDateColumnContext.Provider>
      </PopupSlotsContext.Provider>,
    );
    fireEvent.pointerDown(utils.container.querySelector('.ssg-dp-cal-btn')!);
    return { ...utils, onCommit };
  };

  it('renderCalendar は where が filter・ボタンにフォーカスしてよく、日を押すと確定して閉じる', () => {
    const { container, onCommit } = renderField({ renderCalendar: (ctx) => <MyCalendar ctx={ctx} /> });
    const mine = container.querySelector<HTMLElement>('.ssg-dp-panel .my-cal')!;
    expect(mine.dataset).toMatchObject({ where: 'filter', column: 'due', focusable: 'true' });
    expect(container.querySelector('.ssg-dp-panel')!.classList.contains('ssg-dp-panel--custom')).toBe(true);
    fireEvent.click(Array.from(mine.querySelectorAll<HTMLElement>('.my-day')).find((b) => b.textContent === '9')!);
    expect(onCommit).toHaveBeenCalledWith('2026-12-09');
    expect(container.querySelector('.ssg-dp-panel')).toBeNull();
  });

  it('描いた中身の上の Escape はカレンダーだけを閉じる', () => {
    const { container } = renderField({ renderCalendar: (ctx) => <MyCalendar ctx={ctx} /> });
    fireEvent.keyDown(container.querySelector('.my-clear')!, { key: 'Escape' });
    expect(container.querySelector('.ssg-dp-panel')).toBeNull();
    expect(document.activeElement).toBe(container.querySelector('.ssg-dp-input'));
  });

  // 追加(別視点の見直し R-中1): 描いたボタンにあったフォーカスが、ボタンが消えたときに body へ落ちない。
  it('描いたボタンにフォーカスがあるまま日を選んで閉じると、フォーカスは欄の入力欄へ戻る', () => {
    const { container, onCommit } = renderField({ renderCalendar: (ctx) => <MyCalendar ctx={ctx} /> });
    const day = Array.from(container.querySelectorAll<HTMLElement>('.my-day')).find((b) => b.textContent === '9')!;
    act(() => day.focus());
    expect(document.activeElement).toBe(day);
    fireEvent.click(day);
    expect(onCommit).toHaveBeenCalledWith('2026-12-09');
    expect(container.querySelector('.ssg-dp-panel')).toBeNull();
    expect(document.activeElement).toBe(container.querySelector('.ssg-dp-input'));
  });

  it('描き替えでフォーカスのあったボタンが消えても(前の月へ)、フォーカスは欄の入力欄へ戻る', () => {
    const { container } = renderField({ renderCalendar: (ctx) => <MyCalendar ctx={ctx} /> });
    const day = Array.from(container.querySelectorAll<HTMLElement>('.my-day')).find((b) => b.textContent === '9')!;
    act(() => day.focus());
    fireEvent.click(container.querySelector('.my-prev')!);
    expect(container.querySelector('.my-month')?.textContent).toBe('2026-11');
    expect(day.isConnected).toBe(false);
    expect(document.activeElement).toBe(container.querySelector('.ssg-dp-input'));
  });

  it('欄の外を押して閉じたときはフォーカスを入力欄へ戻さない', () => {
    const { container } = renderField({ renderCalendar: (ctx) => <MyCalendar ctx={ctx} /> });
    const outside = document.createElement('input');
    document.body.append(outside);
    try {
      const day = container.querySelector<HTMLElement>('.my-day')!;
      act(() => day.focus());
      fireEvent.pointerDown(outside);
      expect(container.querySelector('.ssg-dp-panel')).toBeNull();
      expect(document.activeElement).not.toBe(container.querySelector('.ssg-dp-input'));
    } finally {
      outside.remove();
    }
  });

  // 追加(別視点の見直し R-低7): 閉じている間は口を呼ばない。
  it('カレンダーを開くまでは renderCalendar を呼ばない', () => {
    const renderCalendar = vi.fn((ctx: GridCalendarContext) => <MyCalendar ctx={ctx} />);
    const { container } = render(
      <PopupSlotsContext.Provider value={{ renderCalendar }}>
        <FilterDateField value="2026-12-05" onCommit={() => {}} ariaLabel="条件の日付" onRequestClose={() => {}} />
      </PopupSlotsContext.Provider>,
    );
    fireEvent.change(container.querySelector('.ssg-dp-input')!, { target: { value: '2026/12/0' } });
    expect(renderCalendar).not.toHaveBeenCalled();
    fireEvent.pointerDown(container.querySelector('.ssg-dp-cal-btn')!);
    expect(renderCalendar).toHaveBeenCalled();
  });

  it('renderCalendarDay は日のマスの中身だけ', () => {
    const { container, onCommit } = renderField({
      renderCalendarDay: (day, ctx) => <b className="inner" data-column={ctx.columnKey}>{day.day}</b>,
    });
    const day = container.querySelector<HTMLElement>('.ssg-dp-day[data-ssg-date="2026-12-31"]')!;
    expect(day.querySelector<HTMLElement>('.inner')?.dataset.column).toBe('due');
    // 日のマスだけのときは内製の枠のまま
    expect(container.querySelector('.ssg-dp-panel')!.classList.contains('ssg-dp-panel--custom')).toBe(false);
    fireEvent.pointerDown(day);
    expect(onCommit).toHaveBeenCalledWith('2026-12-31');
  });
});

describe('renderOption と optionHeight', () => {
  const renderOption = vi.fn((ctx: GridOptionContext): ReactNode => (
    <span className="my-option" data-list={ctx.list} data-active={String(ctx.active)} data-selected={String(ctx.selected)}>
      {ctx.option.label}
      {ctx.match?.label ? <mark>{ctx.option.label.slice(ctx.match.label[0], ctx.match.label[1])}</mark> : null}
    </span>
  ));

  it('select: 行の箱(role・aria-selected・高さ)はグリッド、中身は描いたもの、押すと確定する', () => {
    const { openAt } = setup({ renderOption, optionHeight: 40 });
    openAt(0, 3);
    const rows = document.querySelectorAll<HTMLElement>('.ssg-select-editor-popover [role="option"]');
    expect(rows).toHaveLength(3);
    expect(rows[0]!.classList.contains('ssg-select-editor-option--custom')).toBe(true);
    expect(rows[0]!.style.height).toBe('40px');
    expect(rows[0]!.querySelector<HTMLElement>('.my-option')!.dataset).toMatchObject({ list: 'select', active: 'true', selected: 'true' });
    fireEvent.click(rows[2]!);
    expect(currentRows[0]?.owner).toBe('u3');
  });

  it('検索つき: 当たった所を ctx.match で渡す', () => {
    const cols = columns.map((c) =>
      c.key === 'owner' ? { ...c, editor: { type: 'select' as const, options: PEOPLE, search: true } } : c,
    );
    const { openAt } = setup({ renderOption }, cols);
    const input = openAt(0, 3);
    fireEvent.change(input, { target: { value: '鈴木' } });
    const option = document.querySelector<HTMLElement>('.ssg-select-editor-popover [role="option"] .my-option')!;
    expect(option.dataset.list).toBe('select');
    expect(option.querySelector('mark')?.textContent).toBe('鈴木');
  });

  it('複数: チェックを ctx.selected で渡し、押すと切り替わる', () => {
    const { openAt } = setup({ renderOption });
    openAt(0, 4);
    const rows = () => Array.from(document.querySelectorAll<HTMLElement>('.ssg-select-editor-popover [role="option"]'));
    expect(rows().map((r) => r.querySelector<HTMLElement>('.my-option')!.dataset.selected)).toEqual(['false', 'true', 'false']);
    expect(rows()[1]!.querySelector<HTMLElement>('.my-option')!.dataset.list).toBe('multiSelect');
    fireEvent.click(rows()[0]!);
    expect(rows()[0]!.querySelector<HTMLElement>('.my-option')!.dataset.selected).toBe('true');
  });

  it('時刻の一覧: list は time、option は { value, label }、高さは optionHeight', () => {
    const { openAt } = setup({ renderOption, optionHeight: 36 });
    openAt(0, 5);
    const rows = document.querySelectorAll<HTMLElement>('.ssg-date-editor-popover [role="option"]');
    expect(rows.length).toBeGreaterThan(0);
    const current = Array.from(rows).find((r) => r.querySelector<HTMLElement>('.my-option')?.dataset.selected === 'true')!;
    expect(current.textContent).toBe('10:00');
    expect(current.querySelector<HTMLElement>('.my-option')!.dataset.list).toBe('time');
    expect(current.style.height).toBe('36px');
    expect(current.style.top).toBe(`${20 * 36}px`);
  });

  it('口を書かない表は今のまま(中身は名前の文字、--custom なし)', () => {
    const { openAt } = setup({});
    openAt(0, 3);
    const row = document.querySelector<HTMLElement>('.ssg-select-editor-popover [role="option"]')!;
    expect(row.classList.contains('ssg-select-editor-option--custom')).toBe(false);
    expect(row.textContent).toBe('佐藤 葵');
    // 高さは CSS のまま(利用側の CSS の上書きを変えない。R-低6)。
    expect(row.style.height).toBe('');
    expect(row.style.lineHeight).toBe('');
  });

  it('renderOption だけ(optionHeight なし)の行は既定の 28px を style で渡し、行の高さの文字は付けない', () => {
    const { openAt } = setup({ renderOption });
    openAt(0, 3);
    const row = document.querySelector<HTMLElement>('.ssg-select-editor-popover [role="option"]')!;
    expect(row.style.height).toBe('28px');
    expect(row.style.lineHeight).toBe('');
  });

  it('optionHeight だけ(renderOption なし)の行は高さと行の高さを style で渡す', () => {
    const { openAt } = setup({ optionHeight: 36 });
    openAt(0, 3);
    const row = document.querySelector<HTMLElement>('.ssg-select-editor-popover [role="option"]')!;
    expect(row.style.height).toBe('36px');
    expect(row.style.lineHeight).toBe('36px');
  });
});