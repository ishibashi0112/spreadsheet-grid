// 追加(2.5.0 / ポップアップの差し替え口の 3 回目): 列の自前のフィルター画面(filterType: 'custom' の列の renderFilter /
//   filterValueFormatter / collectFilterOptions)を、グリッドの中で開いて効かせるまで固定します。枠・開閉・フォーカス・
//   条件の状態と通知はグリッドのまま、中身だけが描いたものになることを見ます。
// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { createRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';
import type { GridColumn, GridFilterContext, GridFilterState, SpreadsheetGridHandle, SpreadsheetGridProps } from './model/gridTypes';

type Row = { id: number; name: string; status: string; price: number };
const ROWS: Row[] = [
  { id: 1, name: 'a', status: '受付', price: 100 },
  { id: 2, name: 'b', status: '作業中', price: 200 },
  { id: 3, name: 'c', status: '完了', price: 300 },
  { id: 4, name: 'd', status: '受付', price: 400 },
];

let restore: () => void;
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => {
  restore();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

let ctx: GridFilterContext | null = null;
const readCustom = (filterValue: unknown) => (filterValue as { value: unknown }).value;

// 状態の列: 押すとすぐ効くチップ。
const statusColumn = (extra: Partial<GridColumn<Row>> = {}): GridColumn<Row> => ({
  key: 'status',
  title: '状態',
  width: 120,
  filterType: 'custom',
  collectFilterOptions: true,
  filterFn: (row, filterValue) => (readCustom(filterValue) as string[]).includes(row.status),
  filterValueFormatter: (value) => (value as string[]).join('・'),
  renderFilter: (next) => {
    ctx = next;
    const selected = (next.value as string[] | undefined) ?? [];
    return (
      <div data-testid="chips">
        {next.options?.items.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected.includes(option.value)}
            onClick={() => {
              const values = selected.includes(option.value)
                ? selected.filter((value) => value !== option.value)
                : [...selected, option.value];
              if (values.length === 0) next.clear();
              else next.apply(values);
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
    );
  },
  ...extra,
});
// 金額の列: 打ちかけ + 今の「クリア」「適用」の行。
const priceColumn = (extra: Partial<GridColumn<Row>> = {}): GridColumn<Row> => ({
  key: 'price',
  title: '金額',
  width: 120,
  filterType: 'custom',
  filterFn: (row, filterValue) => row.price >= (readCustom(filterValue) as { min: number }).min,
  renderFilter: (next) => {
    ctx = next;
    const draft = (next.draft as { min: number } | undefined) ?? { min: 0 };
    return (
      <div>
        <input aria-label="下限" value={draft.min} onChange={(event) => next.setDraft({ min: Number(event.target.value) })} />
        {next.footer}
      </div>
    );
  },
  ...extra,
});

const wait = (ms: number) =>
  act(async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
  });
const panel = () => document.querySelector<HTMLElement>('.ssg-filter-popover');
const button = (name: string) =>
  Array.from(panel()?.querySelectorAll('button') ?? []).find((item) => item.textContent === name) as HTMLButtonElement;

const renderGrid = (columns: GridColumn<Row>[], extra: Partial<SpreadsheetGridProps<Row>> = {}) => {
  ctx = null;
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  const onFiltersChange = vi.fn<(filters: GridFilterState) => void>();
  const view = render(
    <SpreadsheetGrid<Row>
      ref={ref}
      rows={ROWS}
      columns={columns}
      rowKeyGetter={(row) => row.id}
      headerFilters
      showFilterChipBar
      onFiltersChange={onFiltersChange}
      {...extra}
    />,
  );
  const open = async (key: string) => {
    const cell = view.container.querySelector<HTMLElement>(`[data-ssg-header-filter-key="${key}"]`);
    const target = cell?.querySelector<HTMLButtonElement>('button');
    act(() => {
      fireEvent.pointerDown(target!, { button: 0 });
      fireEvent.click(target!);
    });
    // 開いた後の二重 rAF のフォーカスまで待ちます。
    await wait(60);
  };
  return { ...view, ref, onFiltersChange, open, shown: () => ref.current?.getRowCounts().shown };
};

describe('列の自前のフィルター画面: すぐ効かせる画面', () => {
  it('中身だけが描いたものになり、押すと開いたまま絞り込む。候補は列の値から', async () => {
    const { open, shown, onFiltersChange } = renderGrid([statusColumn()]);
    await open('status');
    expect(panel()?.className).toContain('ssg-filter-popover--custom');
    expect(panel()?.style.width).toBe('');
    expect(panel()?.getAttribute('aria-label')).toBe('列フィルター: 状態');
    expect(panel()?.querySelector('.ssg-filter-title, .ssg-filter-meta, .ssg-filter-footer')).toBeNull();
    expect(ctx?.options?.status).toBe('ready');
    expect(ctx?.options?.items.map((option) => option.value).sort()).toEqual(['作業中', '受付', '完了'].sort());
    act(() => button('受付').click());
    expect(shown()).toBe(2);
    expect(panel()).not.toBeNull();
    act(() => button('完了').click());
    expect(shown()).toBe(3);
    // 同じ中身の入れ直しは知らせない。
    onFiltersChange.mockClear();
    act(() => ctx!.apply(['受付', '完了']));
    await wait(0);
    expect(onFiltersChange).not.toHaveBeenCalled();
    act(() => ctx!.clear());
    expect(shown()).toBe(4);
    expect(panel()).not.toBeNull();
    act(() => ctx!.close());
    expect(panel()).toBeNull();
  });

  it('チップと見出しのフィルター欄は filterValueFormatter の文字。欄は押すと画面が開くボタン', async () => {
    const { container, open } = renderGrid([statusColumn()]);
    const cell = container.querySelector<HTMLElement>('[data-ssg-header-filter-key="status"]');
    expect(cell?.querySelector('input')).toBeNull();
    await open('status');
    act(() => ctx!.apply(['受付', '完了']));
    expect(cell?.textContent).toContain('受付・完了');
    expect(container.querySelector('.ssg-filter-chip-bar, .ssg-bar')?.textContent ?? container.textContent).toContain('受付・完了');
  });

  it('collectFilterOptions の無い列は options が null。getFilterOptions は書いた列だけ呼ぶ', async () => {
    const getFilterOptions = vi.fn(async () => ({ options: [{ value: 'x', label: 'エックス' }] }));
    const { open } = renderGrid([statusColumn(), priceColumn()], { getFilterOptions });
    await open('price');
    expect(ctx?.options).toBeNull();
    expect(getFilterOptions).not.toHaveBeenCalled();
    await open('status');
    expect(getFilterOptions).toHaveBeenCalledTimes(1);
    expect(ctx?.options).toMatchObject({ status: 'ready', items: [{ value: 'x', label: 'エックス' }] });
    act(() => ctx!.options!.retry());
    await wait(0);
    expect(getFilterOptions).toHaveBeenCalledTimes(2);
  });
});

describe('列の自前のフィルター画面: 打ちかけ', () => {
  it('setDraft は表に効かず、footer の「適用」で効いて閉じ、「クリア」で外れて閉じる', async () => {
    const { open, shown } = renderGrid([priceColumn()]);
    await open('price');
    const input = panel()!.querySelector('input')!;
    expect(document.activeElement).toBe(input);
    act(() => {
      fireEvent.change(input, { target: { value: '300' } });
    });
    expect(input.value).toBe('300');
    expect(shown()).toBe(4);
    act(() => {
      fireEvent.pointerDown(button('適用'), { button: 0 });
    });
    expect(shown()).toBe(2);
    expect(panel()).toBeNull();
    await open('price');
    expect(ctx?.draft).toEqual({ min: 300 });
    act(() => {
      fireEvent.pointerDown(button('クリア'), { button: 0 });
    });
    expect(shown()).toBe(4);
    expect(panel()).toBeNull();
  });

  it('入力欄の Enter で効く(開いたまま)。変換中の Enter では効かず、Escape は打ちかけを捨てて閉じる', async () => {
    const { open, shown, ref } = renderGrid([priceColumn()]);
    await open('price');
    let input = panel()!.querySelector('input')!;
    act(() => {
      fireEvent.change(input, { target: { value: '200' } });
    });
    act(() => {
      fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    });
    expect(shown()).toBe(4);
    act(() => {
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    expect(shown()).toBe(3);
    expect(panel()).not.toBeNull();
    act(() => {
      fireEvent.change(input, { target: { value: '400' } });
    });
    act(() => {
      fireEvent.keyDown(input, { key: 'Escape' });
    });
    expect(panel()).toBeNull();
    expect(shown()).toBe(3);
    expect(ref.current?.getState().filters.columnFilters).toEqual({ price: { kind: 'custom', value: { min: 200 } } });
    await open('price');
    input = panel()!.querySelector('input')!;
    expect(input.value).toBe('200');
  });

  it('setDraft の直後に apply() と続けて呼べる。イベントを渡しても打ちかけを効かせ、打ちかけが無ければ何もしない', async () => {
    const { open, shown } = renderGrid([priceColumn()]);
    await open('price');
    act(() => ctx!.apply());
    expect(shown()).toBe(4);
    act(() => {
      ctx!.setDraft({ min: 400 });
      ctx!.apply();
    });
    expect(shown()).toBe(1);
    act(() => {
      ctx!.setDraft({ min: 300 });
      ctx!.apply(new MouseEvent('click'));
    });
    expect(shown()).toBe(2);
    act(() => ctx!.apply(undefined));
    expect(shown()).toBe(4);
  });

  it('遅れて呼んだ apply は、その間に開いた別の列ではなく元の列へ効く', async () => {
    const { open, ref } = renderGrid([priceColumn(), statusColumn()]);
    await open('price');
    const late = ctx!;
    await open('status');
    act(() => {
      late.setDraft({ min: 1 });
      late.close();
    });
    expect(panel()?.getAttribute('aria-label')).toBe('列フィルター: 状態');
    act(() => late.apply({ min: 300 }));
    expect(ref.current?.getState().filters.columnFilters).toEqual({ price: { kind: 'custom', value: { min: 300 } } });
  });
});

describe('列の自前のフィルター画面: フォーカスと、書かない列', () => {
  it('押したボタンが描き直しで消えたら、フォーカスをパネルへ戻す', async () => {
    const { open } = renderGrid([
      statusColumn({
        renderFilter: (next) => {
          ctx = next;
          return next.value === undefined ? (
            <button type="button" onClick={() => next.apply(['受付'])}>
              受付だけ
            </button>
          ) : (
            <span>受付</span>
          );
        },
      }),
    ]);
    await open('status');
    expect(document.activeElement).toBe(button('受付だけ'));
    act(() => button('受付だけ').click());
    await wait(0);
    expect(document.activeElement).toBe(panel());
  });

  it('列の定義を作り直しても、フォーカスを最初の欄へ戻さない', async () => {
    const columns = () => [
      priceColumn({
        renderFilter: () => (
          <div>
            <input aria-label="1" />
            <input aria-label="2" />
          </div>
        ),
      }),
    ];
    const { open, rerender } = renderGrid(columns());
    await open('price');
    const second = panel()!.querySelectorAll('input')[1]!;
    act(() => second.focus());
    rerender(<SpreadsheetGrid<Row> rows={ROWS} columns={columns()} rowKeyGetter={(row) => row.id} headerFilters showFilterChipBar />);
    await wait(60);
    expect(document.activeElement).toBe(second);
  });

  it('undefined を返した列は今の文字の入力欄のまま', async () => {
    const { open } = renderGrid([statusColumn({ renderFilter: () => undefined })]);
    await open('status');
    expect(panel()?.className).not.toContain('--custom');
    expect(panel()?.style.width).toBe('240px');
    expect(panel()?.querySelector('.ssg-filter-title')?.textContent).toBe('列フィルター: 状態');
    expect(document.activeElement).toBe(panel()?.querySelector('input'));
  });
});

// 追加(2.5.0 / 別視点の見直し R3-2 / R3-4〜R3-6 / R3-11)。
describe('列の自前のフィルター画面: 見直しで直したもの', () => {
  it('autoFocus の要素が描き直しで消えても、フォーカスをパネルへ戻す', async () => {
    const { open } = renderGrid([
      statusColumn({
        renderFilter: (next) =>
          next.value === undefined ? (
            <button type="button" autoFocus onClick={() => next.apply(['受付'])}>
              受付だけ
            </button>
          ) : (
            <span>受付</span>
          ),
      }),
    ]);
    await open('status');
    expect(document.activeElement).toBe(button('受付だけ'));
    act(() => button('受付だけ').click());
    await wait(0);
    expect(document.activeElement).toBe(panel());
  });

  it('遅れて呼んだ apply は、隠した列には効き、消えた列とフィルターを切った表には効かない', async () => {
    const { open, ref, rerender } = renderGrid([priceColumn(), statusColumn()]);
    await open('price');
    const late = ctx!;
    const grid = (columns: GridColumn<Row>[], enableColumnFilter: boolean) => (
      <SpreadsheetGrid<Row>
        ref={ref}
        rows={ROWS}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        enableColumnFilter={enableColumnFilter}
      />
    );
    const filters = () => ref.current?.getState().filters.columnFilters;
    rerender(grid([statusColumn()], true));
    act(() => late.apply({ min: 300 }));
    expect(filters()).toEqual({});
    rerender(grid([priceColumn(), statusColumn()], false));
    act(() => late.apply({ min: 300 }));
    expect(filters()).toEqual({});
    rerender(grid([priceColumn({ visible: false }), statusColumn()], true));
    act(() => late.apply({ min: 300 }));
    expect(filters()).toEqual({ price: { kind: 'custom', value: { min: 300 } } });
  });

  it('onBlur で setDraft する欄の値も、footer の「適用」で効く', async () => {
    const { open, shown } = renderGrid([
      priceColumn({
        renderFilter: (next) => (
          <div>
            <input aria-label="下限" defaultValue="" onBlur={(event) => next.setDraft({ min: Number(event.target.value) })} />
            {next.footer}
          </div>
        ),
      }),
    ]);
    await open('price');
    const input = panel()!.querySelector('input')!;
    expect(document.activeElement).toBe(input);
    act(() => {
      input.value = '300';
      fireEvent.pointerDown(button('適用'), { button: 0 });
    });
    expect(shown()).toBe(2);
    expect(panel()).toBeNull();
  });

  it('中身の <form> の中の Enter は、form の送信に任せる', async () => {
    const { open, shown } = renderGrid([
      priceColumn({
        renderFilter: (next) => (
          <form>
            <input aria-label="下限" onChange={(event) => next.setDraft({ min: Number(event.target.value) })} />
          </form>
        ),
      }),
    ]);
    await open('price');
    const input = panel()!.querySelector('input')!;
    act(() => {
      fireEvent.change(input, { target: { value: '300' } });
    });
    let notPrevented = false;
    act(() => {
      notPrevented = fireEvent.keyDown(input, { key: 'Enter' });
    });
    expect(notPrevented).toBe(true);
    expect(shown()).toBe(4);
  });

  it('候補の一覧を開いている入力欄(combobox)の Escape と Enter は一覧のもの。閉じた後の Escape で画面が閉じる', async () => {
    // Mantine の MultiSelect のように、preventDefault せずに一覧を閉じる部品。
    const Combobox = () => {
      const [expanded, setExpanded] = useState(true);
      return (
        <input
          role="combobox"
          aria-expanded={expanded}
          aria-controls="owner-list"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setExpanded(false);
            }
          }}
        />
      );
    };
    const { open, shown } = renderGrid([
      priceColumn({
        renderFilter: (next) => (
          <div>
            <button type="button" className="my-draft-300" onClick={() => next.setDraft({ min: 300 })} />
            <Combobox />
          </div>
        ),
      }),
    ]);
    await open('price');
    act(() => {
      fireEvent.click(panel()!.querySelector('.my-draft-300')!);
    });
    const input = panel()!.querySelector('input')!;
    act(() => {
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    expect(shown()).toBe(4);
    act(() => {
      fireEvent.keyDown(input, { key: 'Escape' });
    });
    expect(panel()).not.toBeNull();
    expect(input.getAttribute('aria-expanded')).toBe('false');
    act(() => {
      fireEvent.keyDown(input, { key: 'Escape' });
    });
    expect(panel()).toBeNull();
    expect(shown()).toBe(4);
  });

  it('body の下に出した部品の Escape では画面を閉じない', async () => {
    const { open } = renderGrid([
      statusColumn({
        renderFilter: () => (
          <div>
            <button type="button">開く</button>
            {createPortal(<button type="button" data-testid="outside" data-ssg-filter-keep-open />, document.body)}
          </div>
        ),
      }),
    ]);
    await open('status');
    act(() => {
      fireEvent.keyDown(document.querySelector('[data-testid="outside"]')!, { key: 'Escape' });
    });
    expect(panel()).not.toBeNull();
    act(() => {
      fireEvent.keyDown(button('開く'), { key: 'Escape' });
    });
    expect(panel()).toBeNull();
  });
});