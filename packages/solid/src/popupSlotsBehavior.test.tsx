// 追加(2.3.0 / ポップアップの差し替え口の 1 回目。別視点の見直し S-中1 / S-中2 / S-低2 / S-低3 / R-中1): Solid 版だけの動き
//   (口を呼ぶ時・描き直しの量・描いたボタンのフォーカス)を固定します。React 版と同じ DOM になるかは parity/popupSlots。
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { For, createSignal, flush } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import type {
  GridCalendarContext,
  GridFindBarContext,
  GridNoteEditorContext,
  GridOptionContext,
} from '@ishibashi0112/spreadsheet-grid-core';
import { FilterDateField } from './view/FilterDateField';
import { FilterDateColumnContext, PopupSlotsContext, type PopupSlots } from './context/popupSlots';
import { SpreadsheetGrid, type GridColumn, type GridFilterContext, type GridMenuContext, type SpreadsheetGridHandle } from './index';

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
});

// 表を外してから次へ進みます(絞り込みの読み上げの待ち時間が、テストの環境を片付けた後に鳴らないように)。
afterEach(() => {
  cleanup();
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
    fireEvent.click(utils.container.querySelector('.ssg-dp-cal-btn')!);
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

// 追加(2.4.0 / ポップアップの差し替え口の 2 回目。別視点の見直し 高-1 / 高-2 / 中-1 / 中-2): 描く関数の本体で ctx の関数や文言を
//   分割代入しても、打つたびに中身を作り直さない(作り直すと入力欄のフォーカスと IME が外れる)。
type FindRow = { id: number; name: string };
const findRows: FindRow[] = [
  { id: 1, name: 'alpha' },
  { id: 2, name: 'alps' },
  { id: 3, name: 'beta' },
];
const findColumns: GridColumn<FindRow>[] = [
  { key: 'id', title: 'ID', width: 60 },
  { key: 'name', title: '名前', width: 140, editable: true, editor: { type: 'text' } },
];
const settle = async () => {
  flush();
  await new Promise((resolve) => setTimeout(resolve, 30));
  flush();
};

describe('2 回目の口の ctx(Solid 版)', () => {
  it('renderFindBar: 関数と文言を本体で読んでも、打つたびに作り直さずフォーカスが残る(高-1)', async () => {
    const renderFindBar = vi.fn((ctx: GridFindBarContext): JSX.Element => {
      const { next, prev, close, texts } = ctx;
      return (
        <div class="my-find">
          {ctx.input}
          <span class="my-count">{ctx.countText}</span>
          <button type="button" class="my-prev" aria-label={texts.previous} onClick={() => prev()} />
          <button type="button" class="my-next" aria-label={texts.next} onClick={() => next()} />
          <button type="button" class="my-close" aria-label={texts.close} onClick={() => close()} />
        </div>
      );
    });
    let handle: SpreadsheetGridHandle<FindRow> | undefined;
    const { container } = render(() => (
      <SpreadsheetGrid<FindRow>
        rows={findRows}
        columns={findColumns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={() => {}}
        find
        renderFindBar={renderFindBar}
        ref={(h) => {
          handle = h;
        }}
      />
    ));
    flush();
    handle?.openFind();
    await settle();
    const input = container.querySelector<HTMLInputElement>('.my-find .ssg-find-bar-input')!;
    input.focus();
    const calls = renderFindBar.mock.calls.length;
    for (const text of ['a', 'al', 'alp']) {
      fireEvent.input(input, { target: { value: text } });
      await settle();
    }
    expect(container.querySelector('.my-count')?.textContent).toBe('1 / 2');
    expect(renderFindBar.mock.calls.length).toBe(calls);
    expect(document.activeElement).toBe(input);
  });

  it('置換の段: scope と texts を本体で読んでも、置換の入力欄で打つたびに作り直さない(高-2)', async () => {
    const renderFindBar = vi.fn((ctx: GridFindBarContext): JSX.Element => {
      const replace = ctx.replace;
      const scope = replace?.scope;
      const texts = replace?.texts;
      return (
        <div class="my-find">
          {ctx.input}
          <div class="my-replace">
            {replace?.input}
            <span class="my-scope">{scope?.enabled ? 'on' : 'off'}</span>
            <span class="my-replace-label">{texts?.replace}</span>
          </div>
        </div>
      );
    });
    let handle: SpreadsheetGridHandle<FindRow> | undefined;
    const { container } = render(() => (
      <SpreadsheetGrid<FindRow>
        rows={findRows}
        columns={findColumns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={() => {}}
        find={{ replace: true }}
        renderFindBar={renderFindBar}
        ref={(h) => {
          handle = h;
        }}
      />
    ));
    flush();
    handle?.openFind({ query: 'al', replace: true });
    await settle();
    const replaceInput = container.querySelectorAll<HTMLInputElement>('.my-find input')[1]!;
    replaceInput.focus();
    const calls = renderFindBar.mock.calls.length;
    for (const text of ['o', 'ob', 'obe']) {
      fireEvent.input(replaceInput, { target: { value: text } });
      await settle();
    }
    expect(replaceInput.value).toBe('obe');
    expect(renderFindBar.mock.calls.length).toBe(calls);
    expect(document.activeElement).toBe(replaceInput);
  });

  it('renderNoteEditor: 関数と文言を本体で読んでも作り直さず、包まずに渡した関数で保存できる(中-1)', async () => {
    const renderNoteEditor = vi.fn((ctx: GridNoteEditorContext): JSX.Element => {
      const { save, cancel, texts } = ctx;
      return (
        <div class="my-note">
          {ctx.input}
          <button type="button" class="my-cancel" onClick={() => cancel()}>
            {texts.close}
          </button>
          <button type="button" class="my-save" onClick={() => save()}>
            {texts.save}
          </button>
        </div>
      );
    });
    const onCellNotesChange = vi.fn();
    let handle: SpreadsheetGridHandle<FindRow> | undefined;
    render(() => (
      <SpreadsheetGrid<FindRow>
        rows={findRows}
        columns={findColumns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={() => {}}
        cellNotes={[]}
        onCellNotesChange={onCellNotesChange}
        renderNoteEditor={renderNoteEditor}
        ref={(h) => {
          handle = h;
        }}
      />
    ));
    flush();
    handle?.openCellNote(0, 1);
    // 入力欄へのフォーカスは開いた次のフレームで移る(core noteEditorController の open)ので、時間を決めずに移るまで待つ
    //   (2.4.0 の版上げの CI で、重いときに 30ms では足りずに 1 回落ちた)。
    await vi.waitFor(() => {
      flush();
      const input = document.querySelector('.my-note textarea');
      expect(input).not.toBeNull();
      expect(document.activeElement).toBe(input);
    });
    const textarea = document.querySelector<HTMLTextAreaElement>('.my-note textarea')!;
    const calls = renderNoteEditor.mock.calls.length;
    textarea.value = 'メモ';
    fireEvent.input(textarea);
    await settle();
    expect(renderNoteEditor.mock.calls.length).toBe(calls);
    expect(document.activeElement).toBe(textarea);
    fireEvent.click(document.querySelector('.my-save')!);
    await settle();
    expect(onCellNotesChange).toHaveBeenCalledTimes(1);
  });

  it('renderMenu が undefined を返す右クリックのメニューでは、custom の項目の render を 1 回だけ呼ぶ(中-2)', async () => {
    const { preloadGridPopups } = await import('./index');
    await preloadGridPopups();
    const customRender = vi.fn((): JSX.Element => <span class="my-custom">custom</span>);
    const renderMenu = vi.fn((ctx: GridMenuContext<FindRow>): JSX.Element | undefined =>
      ctx.menu === 'column' ? <div class="my-menu" /> : undefined,
    );
    const { container } = render(() => (
      <SpreadsheetGrid<FindRow>
        rows={findRows}
        columns={findColumns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={() => {}}
        enableContextMenu
        getContextMenuItems={() => [
          { kind: 'action', id: 'a', label: 'A', onSelect: () => {} },
          { kind: 'custom', id: 'c', render: customRender },
        ]}
        renderMenu={renderMenu}
      />
    ));
    flush();
    const cell = container.querySelector<HTMLElement>('.ssg-body-row[data-row-index="0"] [data-ssg-col-key="name"]')!;
    fireEvent.contextMenu(cell, { button: 2, clientX: 40, clientY: 40 });
    await settle();
    expect(document.querySelectorAll('.my-custom')).toHaveLength(1);
    expect(customRender).toHaveBeenCalledTimes(1);
    expect(renderMenu).toHaveBeenCalled();
  });

  it.each(['cell', 'column'] as const)('renderMenu: 閉じた後に初めて ctx を読んでも例外にならない(%s)', async (menu) => {
    const { preloadGridPopups } = await import('./index');
    await preloadGridPopups();
    let ctx!: GridMenuContext<FindRow>;
    const { container } = render(() => (
      <SpreadsheetGrid<FindRow>
        rows={findRows}
        columns={findColumns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={() => {}}
        enableColumnMenu
        enableContextMenu
        getContextMenuItems={() => [{ kind: 'action', id: 'a', label: 'A', onSelect: () => {} }]}
        renderMenu={(next) => {
          ctx = next;
          return <button type="button" role="menuitem" class="my-menu" />;
        }}
      />
    ));
    flush();
    if (menu === 'cell') {
      fireEvent.contextMenu(container.querySelector('.ssg-body-row[data-row-index="0"] [data-ssg-col-key="name"]')!, {
        button: 2,
        clientX: 40,
        clientY: 40,
      });
    } else {
      const button = container.querySelector('[data-ssg-col-key="name"] [aria-haspopup="menu"]')!;
      fireEvent.pointerDown(button, { button: 0 });
      fireEvent.click(button);
    }
    await settle();
    fireEvent.keyDown(document.querySelector('.my-menu')!, { key: 'Escape' });
    await settle();
    expect(document.querySelector('.my-menu')).toBeNull();
    expect(ctx.menu).toBe(menu);
    expect(ctx.columnKey).toBe('name');
    expect(ctx.items.length).toBeGreaterThan(0);
    expect(() => ctx.close()).not.toThrow();
  });
});

// 追加(2.5.0 / 3 回目): 列の renderFilter。
describe('列の自前のフィルター画面(Solid 版)', () => {
  type FilterRow = { id: number; status: string };
  const filterRows: FilterRow[] = [
    { id: 1, status: '受付' },
    { id: 2, status: '完了' },
  ];
  const settle = async () => {
    flush();
    await new Promise((resolve) => setTimeout(resolve, 60));
    flush();
  };
  const openFilter = async (container: HTMLElement) => {
    const button = container.querySelector<HTMLElement>('[data-ssg-header-filter-key="status"] button')!;
    fireEvent.pointerDown(button, { button: 0 });
    fireEvent.click(button);
    await settle();
  };

  it('打ちかけと条件が替わっても、関数を呼び直さず、入力欄は同じ要素でフォーカスも残る', async () => {
    let ctx!: GridFilterContext;
    const renderFilter = vi.fn((next: GridFilterContext): JSX.Element => {
      ctx = next;
      // 関数の本体で操作と文言を取り出す(よくある書き方)。
      const { setDraft, texts, title } = next;
      return (
        <div>
          <input class="my-input" aria-label={title} onInput={(event) => setDraft(event.currentTarget.value)} />
          <output class="my-value">{`${String(next.draft)} / ${String(next.value)}`}</output>
          <button type="button">{texts.apply}</button>
          {next.footer}
        </div>
      );
    });
    const [columns, setColumns] = createSignal<GridColumn<FilterRow>[]>([
      {
        key: 'status',
        title: '状態',
        width: 120,
        filterType: 'custom',
        filterFn: (row, filterValue) => row.status === (filterValue as { value: unknown }).value,
        renderFilter,
      },
    ]);
    let handle: SpreadsheetGridHandle<FilterRow> | null = null;
    const { container } = render(() => (
      <SpreadsheetGrid<FilterRow>
        ref={(next: SpreadsheetGridHandle<FilterRow> | null) => {
          handle = next;
        }}
        rows={filterRows}
        columns={columns()}
        rowKeyGetter={(row) => row.id}
        headerFilters
      />
    ));
    await settle();
    await openFilter(container);
    const panel = document.querySelector<HTMLElement>('.ssg-filter-popover')!;
    const input = panel.querySelector<HTMLInputElement>('.my-input')!;
    expect(document.activeElement).toBe(input);
    fireEvent.input(input, { target: { value: '受付' } });
    // まとめて流れる前でも、続けて呼んだ apply() は今の打ちかけを読む。
    ctx.apply();
    await settle();
    expect(handle!.getRowCounts().shown).toBe(1);
    expect(panel.querySelector('.my-value')?.textContent).toBe('受付 / 受付');
    // 列の定義を作り直しても(関数が同じなら)描き直さない。
    setColumns(columns().map((column) => ({ ...column })));
    await settle();
    expect(renderFilter).toHaveBeenCalledTimes(1);
    expect(panel.querySelector('.my-input')).toBe(input);
    expect(document.activeElement).toBe(input);
  });

  const statusColumn = (extra: Partial<GridColumn<FilterRow>>): GridColumn<FilterRow> => ({
    key: 'status',
    title: '状態',
    width: 120,
    filterType: 'custom',
    filterFn: (row, filterValue) => row.status === (filterValue as { value: unknown }).value,
    ...extra,
  });

  it('閉じた後に初めて ctx を読んでも例外にならず、apply は元の列へ効く(S3-1)', async () => {
    let ctx!: GridFilterContext;
    let handle: SpreadsheetGridHandle<FilterRow> | null = null;
    const { container } = render(() => (
      <SpreadsheetGrid<FilterRow>
        ref={(next: SpreadsheetGridHandle<FilterRow> | null) => {
          handle = next;
        }}
        rows={filterRows}
        columns={[
          statusColumn({
            // 本体では何も読まない(打ち終わりを待つタイマーの中で初めて読む形)。
            renderFilter: (next) => {
              ctx = next;
              return <input class="my-input" />;
            },
          }),
        ]}
        rowKeyGetter={(row) => row.id}
        headerFilters
      />
    ));
    await settle();
    await openFilter(container);
    fireEvent.keyDown(document.querySelector('.my-input')!, { key: 'Escape' });
    await settle();
    expect(document.querySelector('.ssg-filter-popover')).toBeNull();
    expect(ctx.columnKey).toBe('status');
    expect(ctx.title).toBe('状態');
    expect(ctx.value).toBeUndefined();
    expect(ctx.draft).toBeUndefined();
    expect(ctx.options).toBeNull();
    expect(ctx.texts.apply).toBe('適用');
    ctx.setDraft('完了');
    ctx.close();
    ctx.apply('受付');
    await settle();
    expect(handle!.getState().filters.columnFilters).toEqual({ status: { kind: 'custom', value: '受付' } });
  });

  it('列の定義を作り直して候補を集め直しても、中身が同じなら描いたボタンは同じ要素のまま(S3-2)', async () => {
    const renderFilter = (ctx: GridFilterContext): JSX.Element => (
      <div>
        <For each={ctx.options?.items ?? []}>{(option) => <button type="button">{option.label}</button>}</For>
      </div>
    );
    const [columns, setColumns] = createSignal<GridColumn<FilterRow>[]>([
      statusColumn({ collectFilterOptions: true, renderFilter }),
    ]);
    const { container } = render(() => (
      <SpreadsheetGrid<FilterRow> rows={filterRows} columns={columns()} rowKeyGetter={(row) => row.id} headerFilters />
    ));
    await settle();
    await openFilter(container);
    const buttons = () => Array.from(document.querySelectorAll<HTMLElement>('.ssg-filter-popover button'));
    const before = buttons();
    expect(before.map((item) => item.textContent)).toHaveLength(2);
    before[1]!.focus();
    setColumns(columns().map((column) => ({ ...column })));
    await settle();
    expect(buttons()[0]).toBe(before[0]);
    expect(document.activeElement).toBe(before[1]);
  });
});