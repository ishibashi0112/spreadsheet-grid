// 追加(2026-12-15): 本番のビルドの <Show> の置き換え(Solid の JSX コンパイラの lowerShow)で、出していた部分を消すと
//   中の部品の memo が null を読んで表が止まっていた(固定行を外す・列のグループを入れると同時でも。Solid 版 0.1.0 から)。
//   ふつうの `test` では <Show> は部品のまま(開発時の変換)なので起きない。`test:prod`(vitest.prod.config.ts)が同じテストを
//   本番と同じ変換で回す。直し方は primitives/heldValue。
import { beforeAll, describe, expect, it } from 'vitest';
import { createRoot, createSignal, flush } from 'solid-js';
import { render } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridProps } from './index';
import { createHeldValue } from './primitives/heldValue';

type Row = { id: number; name: string; qty: number; price: number; category: string };

const columns: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 60 },
  { key: 'name', title: '品名', width: 120, filterType: 'text' },
  { key: 'qty', title: '数量', width: 80, filterType: 'number', aggFunc: 'sum' },
  { key: 'price', title: '単価', width: 80, filterType: 'number' },
  { key: 'category', title: '分類', width: 80, filterType: 'text' },
];
const rows: Row[] = Array.from({ length: 20 }, (_, index) => ({
  id: index,
  name: `品${index}`,
  qty: index,
  price: index * 10,
  category: index % 2 === 0 ? 'a' : 'b',
}));
const pinnedRow = (id: number, name: string): Row => ({ id, name, qty: 0, price: 0, category: '' });
const columnGroups: SpreadsheetGridProps<Row>['columnGroups'] = [
  { key: 'item', title: '商品', children: ['id', 'name'] },
  { key: 'sales', title: '売上', children: [{ key: 'amount', title: '金額', children: ['qty', 'price'] }, 'category'] },
];

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
});

// props を後から足し引きできるグリッドを描く。
function renderGrid(initial: Partial<SpreadsheetGridProps<Row>>) {
  let update: (next: Partial<SpreadsheetGridProps<Row>>) => void = () => {};
  const view = render(() => {
    const [extra, setExtra] = createSignal<Partial<SpreadsheetGridProps<Row>>>(initial);
    update = (next) => setExtra((previous) => ({ ...previous, ...next }));
    return <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={(row) => row.id} {...extra()} />;
  });
  flush();
  return {
    container: view.container,
    set(next: Partial<SpreadsheetGridProps<Row>>) {
      update(next);
      flush();
    },
  };
}

// 固定行の文字(左と中央のペインに 1 つずつ描かれる)。
const pinnedText = (container: HTMLElement, position: 'top' | 'bottom') =>
  Array.from(container.querySelectorAll(`.ssg-pinned-rows--${position}`), (element) => element.textContent).join('');

describe('出していた部分を消しても表が止まらない(本番のビルドの <Show>)', () => {
  it('上の固定行を外すと同時に列のグループを入れる', () => {
    const grid = renderGrid({ pinnedTopRows: [pinnedRow(-1, '上1')], headerFilters: true });
    expect(grid.container.querySelector('.ssg-pinned-rows--top')).not.toBeNull();
    grid.set({ pinnedTopRows: undefined, columnGroups });
    expect(grid.container.querySelector('.ssg-pinned-rows--top')).toBeNull();
    expect(grid.container.querySelector('.ssg-col-group-cell')).not.toBeNull();
    // 表は止まらず、続けて固定行を戻せる。
    grid.set({ pinnedTopRows: [pinnedRow(-1, '上1')] });
    expect(pinnedText(grid.container, 'top')).toContain('上1');
  });

  it('下の固定行を空にする(合計行あり)', () => {
    const grid = renderGrid({ pinnedBottomRows: [pinnedRow(-2, '下1')], totalRow: true });
    expect(grid.container.querySelector('.ssg-pinned-rows--bottom')).not.toBeNull();
    grid.set({ pinnedBottomRows: [] });
    expect(grid.container.querySelector('.ssg-pinned-rows--bottom')).toBeNull();
    grid.set({ pinnedBottomRows: [pinnedRow(-3, '下2')] });
    expect(pinnedText(grid.container, 'bottom')).toContain('下2');
  });

  it('ページ送りを外す', () => {
    const grid = renderGrid({ pagination: { pageSize: 5 } });
    expect(grid.container.querySelector('.ssg-pager')).not.toBeNull();
    grid.set({ pagination: false });
    expect(grid.container.querySelector('.ssg-pager')).toBeNull();
    grid.set({ pagination: { pageSize: 5 }, showBottomBar: false });
    expect(grid.container.querySelector('.ssg-pager')).not.toBeNull();
    grid.set({ pagination: undefined });
    expect(grid.container.querySelector('.ssg-pager')).toBeNull();
  });

  it('見出しのフィルター欄を外す・列の欄を消す', () => {
    const grid = renderGrid({ headerFilters: { operators: true } });
    expect(grid.container.querySelector('[data-ssg-header-filter-key="name"] input')).not.toBeNull();
    grid.set({ columns: columns.map((column) => (column.key === 'name' ? { ...column, headerFilter: false } : column)) });
    expect(grid.container.querySelector('[data-ssg-header-filter-key="name"] input')).toBeNull();
    expect(grid.container.querySelector('[data-ssg-header-filter-key="price"] input')).not.toBeNull();
    grid.set({ headerFilters: false });
    expect(grid.container.querySelector('.ssg-header-filter-row')).toBeNull();
  });
});

describe('createHeldValue', () => {
  it('最後に真だった値を返し続ける', () => {
    const [value, setValue] = createSignal<{ name: string } | null>({ name: 'a' });
    const { held, dispose } = createRoot((dispose) => ({ held: createHeldValue(value), dispose }));
    flush();
    expect(held().name).toBe('a');
    setValue(null);
    flush();
    expect(held().name).toBe('a');
    setValue({ name: 'b' });
    flush();
    expect(held().name).toBe('b');
    dispose();
  });
});