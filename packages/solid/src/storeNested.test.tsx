// 追加(2.8.1 / 2.8.0 の総点検 V1-13): 値が配列やオブジェクトの列を store の行に持つ表でも、元に戻す・変更を取り消すが値まで戻す。
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createStore, flush, reconcile } from 'solid-js';
import { cleanup, fireEvent, render } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from './index';

type Row = { id: number; tags: string[]; owner: { id: string; address: { city: string } }; qty: number };

const columns: GridColumn<Row>[] = [
  {
    key: 'tags',
    title: 'Tags',
    width: 160,
    editor: { type: 'select', multiple: true, options: ['a', 'b', 'c', 'd'].map((value) => ({ value, label: value })) },
  },
  { key: 'owner', title: 'Owner', width: 100, valueFormatter: ({ value }) => (value as Row['owner']).address.city },
  { key: 'qty', title: 'Qty', width: 80, editor: { type: 'number' } },
];
const makeRows = (): Row[] =>
  Array.from({ length: 4 }, (_, i) => ({ id: i + 1, tags: ['a', 'b'], owner: { id: `u${i}`, address: { city: `町${i + 1}` } }, qty: i }));

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
});
afterEach(() => {
  cleanup();
});

describe.each(['assign', 'reconcile'] as const)('値が配列やオブジェクトの列(%s で戻す)', (write) => {
  const mount = () => {
    const [state, setState] = createStore<{ rows: Row[] }>({ rows: makeRows() });
    let grid!: SpreadsheetGridHandle<Row>;
    const view = render(() => (
      <SpreadsheetGrid<Row>
        ref={grid}
        rows={state.rows}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        trackChanges={{ rows: true }}
        height={300}
        onRowsChange={(next) =>
          setState((draft) => {
            if (write === 'assign') {
              draft.rows = next;
            } else {
              reconcile(next, 'id')(draft.rows);
            }
          })
        }
      />
    ));
    flush();
    const shell = view.container.querySelector<HTMLElement>('.ssg-shell') as HTMLElement;
    const run = (fn: () => void) => {
      fn();
      flush();
    };
    const key = (name: string) => run(() => void fireEvent.keyDown(shell, { key: name, ctrlKey: true }));
    const set = (rowKey: number, columnKey: string, value: unknown) =>
      run(() => void grid.setCellValues([{ rowKey, columnKey, value: value as never }]));
    const tags = () => state.rows.map((row) => row.tags.join(''));
    const text = (row: number, columnKey: string) =>
      view.container.querySelector(`.ssg-body-row[data-row-index="${row}"] [data-ssg-col-key="${columnKey}"]`)?.textContent;
    return { state, grid: () => grid, run, key, set, tags, text };
  };

  it('配列の値: 直す → 直す → 元に戻す × 2 → やり直す × 2 で、値と画面がそのつど戻る', () => {
    const t = mount();
    t.set(1, 'tags', ['c']);
    t.set(1, 'tags', ['c', 'd']);
    t.key('z');
    expect(t.tags()[0]).toBe('c');
    t.key('z');
    expect(t.tags()[0]).toBe('ab');
    expect(t.text(0, 'tags')).toBe('ab');
    t.key('y');
    expect(t.tags()[0]).toBe('c');
    t.key('y');
    expect(t.tags()[0]).toBe('cd');
    // 戻した後に別の列を直しても、値が復活しない。
    t.key('z');
    t.key('z');
    t.set(1, 'qty', 9);
    expect(t.tags()).toEqual(['ab', 'ab', 'ab', 'ab']);
    expect(t.state.rows[0]?.qty).toBe(9);
    t.key('z');
    expect(t.state.rows[0]?.qty).toBe(0);
    expect(t.grid().canUndo()).toBe(false);
  });

  it('配列の値: 変更を取り消すと元の値に戻り、未保存も消える', () => {
    const t = mount();
    t.set(2, 'tags', ['d']);
    t.set(2, 'qty', 5);
    t.run(() => void t.grid().revertChanges());
    expect(t.tags()[1]).toBe('ab');
    expect(t.state.rows[1]?.qty).toBe(1);
    expect(t.grid().getChanges().rows).toEqual([]);
    t.key('z');
    expect(t.tags()[1]).toBe('d');
    t.run(() => void t.grid().revertChanges());
    expect(t.tags()[1]).toBe('ab');
  });

  it.each<[string, (t: ReturnType<typeof mount>) => void]>([
    ['直す → 行を消す', (t) => t.set(2, 'tags', ['c'])],
    ['空にする → 並べ替える → 行を消す', (t) => {
      t.set(2, 'tags', []);
      t.run(() => t.grid().applyRows((rows) => rows.slice().reverse()));
    }],
    ['直す → 取り消す → 元に戻す → 行を消す', (t) => {
      t.set(2, 'tags', ['c']);
      t.run(() => void t.grid().revertChanges());
      t.key('z');
    }],
  ])('配列の値: %s → 変更を取り消すと、行も値も元に戻り、続けて直しても古い値が復活しない', (_name, steps) => {
    const t = mount();
    steps(t);
    const at = t.state.rows.findIndex((row) => row.id === 2);
    t.run(() => void t.grid().deleteRows([2]));
    expect(t.state.rows).toHaveLength(3);
    t.run(() => void t.grid().revertChanges());
    const row = () => t.state.rows.find((candidate) => candidate.id === 2);
    expect(row()?.tags.join('')).toBe('ab');
    expect(t.text(at, 'tags')).toBe('ab');
    t.set(2, 'qty', 7);
    expect(row()?.tags.join('')).toBe('ab');
    t.set(2, 'tags', ['d']);
    expect(row()?.tags.join('')).toBe('d');
    t.key('z');
    expect(row()?.tags.join('')).toBe('ab');
  });

  it('入れ子のオブジェクト: applyRows で入れ替えて元に戻す', () => {
    const t = mount();
    t.run(() =>
      t.grid().applyRows((rows) => rows.map((row) => (row.id === 3 ? { ...row, owner: { ...row.owner, address: { city: '新' } } } : row))),
    );
    expect(t.text(2, 'owner')).toBe('新');
    t.key('z');
    expect(t.state.rows[2]?.owner.address.city).toBe('町3');
    expect(t.text(2, 'owner')).toBe('町3');
    t.key('y');
    expect(t.text(2, 'owner')).toBe('新');
    t.key('z');
    t.set(3, 'qty', 8);
    expect(t.state.rows[2]?.owner).toEqual({ id: 'u2', address: { city: '町3' } });
  });
});