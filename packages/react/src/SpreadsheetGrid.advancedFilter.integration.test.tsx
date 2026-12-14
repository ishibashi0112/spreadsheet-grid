// 追加(1.21.0 / 詳細フィルターと印刷): 全部入りの表での詳細フィルター(enableAdvancedFilter)と印刷のキー(printShortcut)の
//   結合テストです。ツールパネルの「フィルター」のタブの組み立ての画面(条件を足す・下書き・「適用」・「元に戻す」)、列フィルターとの
//   「かつ」、チップ「詳細」(要約・押すと編集・× で外す)、タブの件数、パネルの「すべてクリア」は列フィルターだけ・チップのバーの
//   「すべてクリア」は詳細フィルターも、openAdvancedFilter() のフォーカス、下部バーの要約、printShortcut の Ctrl+P を固定します。
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterAll, afterEach, beforeEach } from 'vitest';
import { render, cleanup, act, fireEvent, screen } from '@testing-library/react';
import { createRef } from 'react';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';
import type { GridAdvancedFilter, GridColumn, SpreadsheetGridHandle } from './model/gridTypes';
import { resetAdvancedFilterWarnings } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/advancedFilterWarnings';

type Row = { id: number; name: string; area: string; amount: number };

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 120, filterType: 'text' },
  { key: 'area', title: '地域', width: 100, filterType: 'set' },
  { key: 'amount', title: '金額', width: 100, filterType: 'number', editor: { type: 'number' } },
];

const rows: Row[] = [
  { id: 1, name: '佐藤', area: '東京', amount: 100 },
  { id: 2, name: '鈴木', area: '大阪', amount: 300 },
  { id: 3, name: '高橋', area: '東京', amount: 500 },
  { id: 4, name: '田中', area: '福岡', amount: 50 },
];

const tokyoOrBig: GridAdvancedFilter = {
  join: 'or',
  items: [
    { columnKey: 'area', filter: { kind: 'set', values: ['東京'] } },
    { columnKey: 'amount', filter: { kind: 'number', raw: '>=300', parsed: { mode: 'comparison', operator: '>=', value: 300 } } },
  ],
};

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

const shown = (ref: { current: SpreadsheetGridHandle<Row> | null }) => ref.current?.getRowCounts().shown;
const section = () => document.querySelector<HTMLElement>('.ssg-advanced-filter');
const applyButton = () => document.querySelector<HTMLButtonElement>('.ssg-advanced-filter-apply')!;
const revertButton = () => document.querySelector<HTMLButtonElement>('.ssg-advanced-filter-revert')!;

const renderGrid = (props: Partial<Parameters<typeof SpreadsheetGrid<Row>>[0]> = {}) => {
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  render(
    <SpreadsheetGrid ref={ref} columns={columns} rows={rows} rowKeyGetter={(row) => row.id} enableAdvancedFilter {...props} />,
  );
  return ref;
};

describe('詳細フィルター(enableAdvancedFilter・結合)', () => {
  it('ツールパネルの「フィルター」のタブに組み立ての画面が出て、パネルは広い幅になる', () => {
    const ref = renderGrid();
    act(() => {
      ref.current?.openFilterManager();
    });
    expect(section()).toBeTruthy();
    // 節(region)の名前が「詳細フィルター」(見出しの要素にはしない = 表の外のページの見出しの段が分からないため。AF3-10)。
    expect(screen.getByRole('region', { name: '詳細フィルター' })).toBeTruthy();
    expect(section()?.textContent).toContain('条件はまだありません');
    const panel = document.querySelector<HTMLElement>('.ssg-toolpanel');
    expect(panel?.style.width).toBe('560px');
  });

  it('enableAdvancedFilter が無ければ組み立ての画面は出ず、パネルは今までの幅', () => {
    const ref = renderGrid({ enableAdvancedFilter: false });
    act(() => {
      ref.current?.openFilterManager();
    });
    expect(screen.getByLabelText('フィルターを追加する列を選択')).toBeTruthy();
    expect(section()).toBeNull();
    expect(document.querySelector<HTMLElement>('.ssg-toolpanel')?.style.width).not.toBe('560px');
    expect(ref.current?.openAdvancedFilter).toBeTypeOf('function');
    // 機能が効いていないときの openAdvancedFilter() は何もしない。
    act(() => {
      ref.current?.closeFilterManager();
      ref.current?.openAdvancedFilter();
    });
    expect(screen.queryByLabelText('フィルターを追加する列を選択')).toBeNull();
  });

  it('条件を足して値を入れると下書き(表は変わらない)、「適用」で絞り込み、元に戻すで下書きを捨てる', () => {
    const onFiltersChange = vi.fn();
    const ref = renderGrid({ onFiltersChange });
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    // 条件が無いときは「+ 条件」へフォーカス。
    expect(document.activeElement?.textContent).toBe('+ 条件');
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    const value = section()!.querySelector<HTMLInputElement>('input[aria-label="値"]')!;
    fireEvent.change(value, { target: { value: '佐' } });
    expect(section()?.querySelector('[data-ssg-dirty]')?.textContent).toBe('適用していない変更があります');
    expect(shown(ref)).toBe(4);
    expect(onFiltersChange).not.toHaveBeenCalled();
    fireEvent.click(revertButton());
    expect(section()?.querySelector('input[aria-label="値"]')).toBeNull();
    expect(section()?.textContent).toContain('表の絞り込みと同じです');

    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    fireEvent.change(section()!.querySelector<HTMLInputElement>('input[aria-label="値"]')!, { target: { value: '佐' } });
    act(() => {
      fireEvent.click(applyButton());
    });
    expect(shown(ref)).toBe(1);
    expect(ref.current?.getState().filters.advancedFilter).toEqual({
      join: 'and',
      items: [{ columnKey: 'name', filter: { kind: 'text', value: '佐' } }],
    });
    expect(onFiltersChange).toHaveBeenCalledTimes(1);
    expect(applyButton().disabled).toBe(true);
  });

  it('「を含まない」は詳細フィルターだけの条件(否定の条件として保存する)', () => {
    const ref = renderGrid();
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    const operator = section()!.querySelector<HTMLSelectElement>('select[aria-label="条件"]')!;
    expect([...operator.options].map((option) => option.value)).toContain('notContains');
    fireEvent.change(operator, { target: { value: 'notContains' } });
    fireEvent.change(section()!.querySelector<HTMLInputElement>('input[aria-label="値"]')!, { target: { value: '藤' } });
    act(() => {
      fireEvent.click(applyButton());
    });
    expect(shown(ref)).toBe(3);
    expect(ref.current?.getState().filters.advancedFilter?.items[0]).toMatchObject({ columnKey: 'name', not: true });
  });

  it('列フィルターと「かつ」で効き、タブの件数とパネルの「すべてクリア」は列フィルターだけを外す', () => {
    const ref = renderGrid();
    act(() => {
      ref.current?.applyState({
        filters: { columnFilters: { name: { kind: 'text', value: '高' } }, advancedFilter: tokyoOrBig },
      });
    });
    // 詳細(東京 または 300 以上 = 佐藤・鈴木・高橋)かつ 名前に「高」= 高橋。
    expect(shown(ref)).toBe(1);
    act(() => {
      ref.current?.openFilterManager();
    });
    expect(section()?.textContent).toContain('ほかに 列フィルター(1 列) も「かつ」で効いています。');
    const filterTab = screen.getByRole('tab', { name: /フィルター/ });
    expect(filterTab.textContent).toContain('2');
    fireEvent.click(screen.getByRole('button', { name: 'すべてクリア' }));
    expect(ref.current?.getState().filters.columnFilters).toEqual({});
    expect(ref.current?.getState().filters.advancedFilter).toEqual(tokyoOrBig);
    expect(shown(ref)).toBe(3);
  });

  it('チップ「詳細」は要約を出し、押すと組み立ての画面を開き、× で外す。バーの「すべてクリア」は詳細フィルターも外す', () => {
    const ref = renderGrid({ showFilterChipBar: true });
    expect(document.querySelector('.ssg-filter-chip-bar')).toBeNull();
    act(() => {
      ref.current?.applyState({ filters: { advancedFilter: tokyoOrBig } });
    });
    const chip = document.querySelector<HTMLElement>('.ssg-filter-chip--advanced');
    expect(chip).toBeTruthy();
    const label = chip!.querySelector<HTMLButtonElement>('.ssg-filter-chip-label')!;
    expect(label.textContent).toContain('詳細');
    expect(label.textContent).toContain('東京');
    expect(label.getAttribute('data-ssg-tooltip') ?? label.title).toContain('または');
    act(() => {
      fireEvent.click(label);
    });
    expect(section()).toBeTruthy();
    act(() => {
      ref.current?.closeFilterManager();
    });

    fireEvent.click(screen.getByRole('button', { name: '詳細フィルターを外す' }));
    expect(ref.current?.getState().filters.advancedFilter).toBeUndefined();
    expect(document.querySelector('.ssg-filter-chip-bar')).toBeNull();
    expect(shown(ref)).toBe(4);

    act(() => {
      ref.current?.applyState({
        filters: { columnFilters: { name: { kind: 'text', value: '高' } }, advancedFilter: tokyoOrBig },
      });
    });
    expect(document.querySelectorAll('.ssg-filter-chip')).toHaveLength(2);
    const bar = document.querySelector<HTMLElement>('.ssg-filter-chip-bar')!;
    const clearAll = [...bar.querySelectorAll('button')].find((button) => button.textContent === 'すべてクリア')!;
    fireEvent.click(clearAll);
    expect(ref.current?.getState().filters.columnFilters).toEqual({});
    expect(ref.current?.getState().filters.advancedFilter).toBeUndefined();
    expect(shown(ref)).toBe(4);
  });

  it('適用中の詳細フィルターは下部バーの絞り込みの要約に出る', () => {
    const ref = renderGrid();
    act(() => {
      ref.current?.applyState({ filters: { advancedFilter: tokyoOrBig } });
    });
    expect(screen.getByLabelText('フィルター管理パネルを開閉').textContent).toContain('詳細');
  });

  it('下書きはパネルを閉じても残り、適用中の条件が外から変わったら捨てる', () => {
    const ref = renderGrid();
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    fireEvent.change(section()!.querySelector<HTMLInputElement>('input[aria-label="値"]')!, { target: { value: '鈴' } });
    act(() => {
      ref.current?.closeFilterManager();
    });
    act(() => {
      ref.current?.openFilterManager();
    });
    expect(section()!.querySelector<HTMLInputElement>('input[aria-label="値"]')?.value).toBe('鈴');
    act(() => {
      ref.current?.applyState({ filters: { advancedFilter: tokyoOrBig } });
    });
    const values = [...section()!.querySelectorAll<HTMLInputElement>('input[aria-label="値"]')].map((input) => input.value);
    expect(values).toEqual(['300']);
    expect(section()!.querySelectorAll('[data-ssg-advanced-filter-row]')).toHaveLength(2);
    expect(section()?.textContent).toContain('表の絞り込みと同じです');
  });

  it('選ぶ条件(set)の候補は表の値から集め、押した候補で絞る', () => {
    const ref = renderGrid();
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    fireEvent.change(section()!.querySelector<HTMLSelectElement>('select[aria-label="列"]')!, { target: { value: 'area' } });
    const choices = [...section()!.querySelectorAll<HTMLButtonElement>('.ssg-advanced-filter-choice')];
    expect(choices.map((button) => button.textContent)).toEqual(['大阪', '東京', '福岡']);
    fireEvent.click(choices[2]!);
    expect(choices[2]!.getAttribute('aria-pressed')).toBe('true');
    act(() => {
      fireEvent.click(applyButton());
    });
    expect(shown(ref)).toBe(1);
  });
});

describe('詳細フィルター(見直しの直し・段 5)', () => {
  it('条件ごとに名前つきのまとまり、読めない値の欄だけ aria-invalid', () => {
    const ref = renderGrid();
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    expect(screen.getByRole('group', { name: '条件 1' })).toBeTruthy();
    fireEvent.change(section()!.querySelector<HTMLSelectElement>('select[aria-label="列"]')!, { target: { value: 'amount' } });
    const value = () => section()!.querySelector<HTMLInputElement>('input[aria-label="値"]')!;
    fireEvent.change(value(), { target: { value: 'abc' } });
    expect(value().getAttribute('aria-invalid')).toBe('true');
    expect(section()!.querySelector('select[aria-label="列"]')!.hasAttribute('aria-invalid')).toBe(false);
    fireEvent.change(value(), { target: { value: '300' } });
    expect(value().hasAttribute('aria-invalid')).toBe(false);
  });

  it('隠した列は新しい条件の列に出ず、その列の条件の中だけに出る', () => {
    const hiddenColumns: GridColumn<Row>[] = columns.map((column) => (column.key === 'area' ? { ...column, visible: false } : column));
    const ref = renderGrid({ columns: hiddenColumns });
    act(() => {
      ref.current?.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'area', filter: { kind: 'set', values: ['東京'] } }] } } });
    });
    expect(shown(ref)).toBe(2);
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    const selects = () => [...section()!.querySelectorAll<HTMLSelectElement>('select[aria-label="列"]')];
    expect([...selects()[0]!.options].map((option) => option.value)).toContain('area');
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    expect(selects()).toHaveLength(2);
    expect([...selects()[1]!.options].map((option) => option.value)).toEqual(['name', 'amount']);
  });

  it('空のセルの候補は表の文言(localeText の blank)で出す', () => {
    const ref = renderGrid({ rows: [...rows, { id: 5, name: '伊藤', area: '', amount: 10 }], localeText: { blank: '(なし)' } });
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    fireEvent.change(section()!.querySelector<HTMLSelectElement>('select[aria-label="列"]')!, { target: { value: 'area' } });
    const choices = [...section()!.querySelectorAll<HTMLButtonElement>('.ssg-advanced-filter-choice')];
    expect(choices.map((button) => button.textContent)).toContain('(なし)');
  });

  it('「適用」の後はフォーカスを組み立ての画面の最初の操作へ移す(押せなくなったボタンに残さない)', async () => {
    const ref = renderGrid();
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    fireEvent.change(section()!.querySelector<HTMLInputElement>('input[aria-label="値"]')!, { target: { value: '佐' } });
    applyButton().focus();
    act(() => {
      fireEvent.click(applyButton());
    });
    await act(async () => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    });
    expect(applyButton().disabled).toBe(true);
    expect(document.activeElement).not.toBe(applyButton());
    expect(section()!.contains(document.activeElement)).toBe(true);
  });
});

describe('詳細フィルター(点検の直し・段 6c)', () => {
  const columnSelects = () => [...section()!.querySelectorAll<HTMLSelectElement>('select[aria-label="列"]')];

  it('値の欄の Enter で適用し、同じ位置の値の欄へ戻る。IME の変換中・読めない値の欄の Enter は適用しない', async () => {
    const ref = renderGrid();
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    const value = () => section()!.querySelector<HTMLInputElement>('input[aria-label="値"]')!;
    fireEvent.change(value(), { target: { value: '佐' } });
    value().focus();
    fireEvent.keyDown(value(), { key: 'Enter', keyCode: 229, isComposing: true });
    expect(shown(ref)).toBe(4);
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    act(() => {
      value().dispatchEvent(enter);
    });
    expect(enter.defaultPrevented).toBe(true);
    expect(shown(ref)).toBe(1);
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    expect(document.activeElement).toBe(value());
    // 読めない値の欄の Enter は何もしない(打った条件を落として適用しない)。
    fireEvent.change(columnSelects()[0]!, { target: { value: 'amount' } });
    fireEvent.change(value(), { target: { value: 'abc' } });
    expect(value().getAttribute('aria-invalid')).toBe('true');
    const before = ref.current?.getState().filters.advancedFilter;
    const invalidEnter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    act(() => {
      value().dispatchEvent(invalidEnter);
    });
    expect(invalidEnter.defaultPrevented).toBe(true);
    expect(ref.current?.getState().filters.advancedFilter).toEqual(before);
    expect(shown(ref)).toBe(1);
  });

  it('「+ 条件」「+ まとまり」の後は足した行の列の欄へ、× の後は隣の行へフォーカスを移す', async () => {
    const ref = renderGrid();
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    const settle = () =>
      act(async () => {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      });
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    await settle();
    expect(document.activeElement).toBe(columnSelects()[0]);
    fireEvent.click(screen.getByRole('button', { name: '+ まとまり' }));
    await settle();
    expect(columnSelects()).toHaveLength(2);
    expect(document.activeElement).toBe(columnSelects()[1]);
    // 一番外の「+ 条件」(まとまりの中にも同じ名前のボタンがある)。
    fireEvent.click(section()!.querySelector<HTMLButtonElement>('.ssg-advanced-filter-add:not(.ssg-advanced-filter-add--group) button')!);
    await settle();
    expect(document.activeElement).toBe(columnSelects()[2]);
    // 一番外の最後の条件を消す → 前の行(まとまり)のつなぎ方の選択へ。
    const removes = () => [...section()!.querySelectorAll<HTMLButtonElement>('button[aria-label="この条件を消す"]')];
    fireEvent.click(removes()[2]!);
    await settle();
    expect(document.activeElement?.classList.contains('ssg-advanced-filter-join-select')).toBe(true);
    expect(section()!.querySelector('.ssg-advanced-filter-group')!.contains(document.activeElement)).toBe(true);
    // まとまりの最後の条件を消す → まとまりごと消え、前の行の列の欄へ。
    fireEvent.click(removes()[1]!);
    await settle();
    expect(document.activeElement).toBe(columnSelects()[0]);
    // 最後の 1 つを消す → 「+ 条件」へ。
    fireEvent.click(removes()[0]!);
    await settle();
    expect(document.activeElement?.textContent).toBe('+ 条件');
  });

  it('選ぶ条件の行は 列 → 条件 → 候補 → × の順(DOM の順 = Tab の順)', () => {
    const ref = renderGrid();
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    fireEvent.change(columnSelects()[0]!, { target: { value: 'area' } });
    const row = section()!.querySelector('[data-ssg-advanced-filter-row]')!;
    const order = [...row.children].map((child) => child.className);
    expect(order.indexOf('ssg-advanced-filter-choices')).toBeLessThan(order.indexOf('ssg-advanced-filter-remove'));
  });

  it('値の欄は画面の下の説明を aria-describedby で読む', () => {
    const ref = renderGrid();
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    const value = section()!.querySelector<HTMLInputElement>('input[aria-label="値"]')!;
    const hint = document.getElementById(value.getAttribute('aria-describedby') ?? '');
    expect(hint?.textContent).toBe('値の入っていない条件と読めない値の条件は使いません(列の枠が点線)。');
  });

  it('開いたまま外で詳細フィルターが変わって欄が消えたら、フォーカスを最初の操作へ戻す(body に落とさない)', async () => {
    const ref = renderGrid({ initialState: { filters: { columnFilters: {}, advancedFilter: tokyoOrBig } } });
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    const value = section()!.querySelector<HTMLInputElement>('input[aria-label="値"]')!;
    value.focus();
    expect(document.activeElement).toBe(value);
    act(() => {
      ref.current?.applyState({ filters: { advancedFilter: null } });
    });
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    expect(value.isConnected).toBe(false);
    expect(section()!.contains(document.activeElement)).toBe(true);
  });

  it('serverSide で列に filterOptions が無い選ぶ条件は、候補の無い理由の文を出す', () => {
    const ref = renderGrid({
      rows: [],
      dataSource: { getRows: () => Promise.resolve({ rows: [], totalRowCount: 0 }) },
    });
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    fireEvent.click(screen.getByRole('button', { name: '+ 条件' }));
    fireEvent.change(columnSelects()[0]!, { target: { value: 'area' } });
    expect(section()!.querySelector('.ssg-advanced-filter-note')?.textContent).toBe(
      '候補が未指定です（serverSide では列に filterOptions などの候補供給が必要）',
    );
  });
});

describe('詳細フィルターの開発時の警告(点検の直し・段 6c)', () => {
  beforeEach(() => {
    resetAdvancedFilterWarnings();
  });
  const warnings = (warn: { mock: { calls: unknown[][] } }) => warn.mock.calls.map((call) => String(call[0]));

  it('openAdvancedFilter() が開けない表(enableAdvancedFilter が無い・列フィルターが効かない)は理由を知らせる', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const ref = renderGrid({ enableAdvancedFilter: false });
    act(() => {
      ref.current?.openAdvancedFilter();
    });
    cleanup();
    const ref2 = renderGrid({ enableColumnFilter: false });
    act(() => {
      ref2.current?.openAdvancedFilter();
    });
    const texts = warnings(warn);
    expect(texts.some((text) => text.includes('enableAdvancedFilter の無い表'))).toBe(true);
    expect(texts.some((text) => text.includes('enableColumnFilter={false}'))).toBe(true);
  });

  it('columns から条件のある列を外すと、条件が外れたことを知らせる', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const { rerender } = render(
      <SpreadsheetGrid
        ref={ref}
        columns={columns}
        rows={rows}
        rowKeyGetter={(row) => row.id}
        enableAdvancedFilter
        initialState={{ filters: { columnFilters: {}, advancedFilter: tokyoOrBig } }}
      />,
    );
    expect(shown(ref)).toBe(3);
    rerender(
      <SpreadsheetGrid
        ref={ref}
        columns={columns.filter((column) => column.key !== 'area')}
        rows={rows}
        rowKeyGetter={(row) => row.id}
        enableAdvancedFilter
      />,
    );
    expect(ref.current?.getState().filters.advancedFilter?.items).toHaveLength(1);
    expect(warnings(warn).some((text) => text.includes('`area`') && text.includes('詳細フィルターから外しました'))).toBe(true);
  });

  it('applyState の読めない条件を捨てたら件数を知らせる', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const ref = renderGrid();
    act(() => {
      ref.current?.applyState({
        filters: {
          advancedFilter: {
            join: 'and',
            items: [
              { columnKey: 'name', filter: { kind: 'text', value: '佐' } },
              { columnKey: 'name', filter: 'bad' } as never,
            ],
          },
        },
      });
    });
    expect(shown(ref)).toBe(1);
    expect(warnings(warn).some((text) => text.includes('applyState') && text.includes('1 件'))).toBe(true);
  });
});

describe('印刷のキー(printShortcut・結合)', () => {
  it('printShortcut の表は Ctrl+P で print() を呼び、ブラウザの印刷を止める', () => {
    const ref = renderGrid({ printShortcut: true });
    const print = vi.spyOn(ref.current!, 'print').mockResolvedValue({ status: 'opened', rowCount: 4 });
    act(() => {
      ref.current?.selectCell(0, 0);
      ref.current?.focus();
    });
    expect(document.querySelector('.ssg-shell')?.contains(document.activeElement)).toBe(true);
    const event = new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true, cancelable: true });
    act(() => {
      document.activeElement!.dispatchEvent(event);
    });
    expect(print).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('編集中の Ctrl+P は打ちかけを確定してから印刷する', async () => {
    const onRowsChange = vi.fn();
    const ref = renderGrid({ printShortcut: true, onRowsChange });
    const print = vi.spyOn(ref.current!, 'print').mockResolvedValue({ status: 'opened', rowCount: 4 });
    act(() => {
      ref.current?.selectCell(0, 0);
      ref.current?.startEditing();
    });
    const input = document.querySelector<HTMLInputElement>('.ssg-shell input:not([type="checkbox"])');
    expect(input).toBeTruthy();
    fireEvent.change(input!, { target: { value: '佐藤 改' } });
    const event = new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true, cancelable: true });
    act(() => {
      input!.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(true);
    await act(async () => {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    });
    expect(onRowsChange).toHaveBeenCalled();
    expect(onRowsChange.mock.calls.at(-1)![0][0].name).toBe('佐藤 改');
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('printShortcut の無い表は Ctrl+P を素通しする(ブラウザの印刷のまま)', () => {
    const ref = renderGrid();
    const print = vi.spyOn(ref.current!, 'print');
    act(() => {
      ref.current?.selectCell(0, 0);
      ref.current?.focus();
    });
    const event = new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true, cancelable: true });
    act(() => {
      document.activeElement!.dispatchEvent(event);
    });
    expect(print).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});