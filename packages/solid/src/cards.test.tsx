// 追加(2.10.0 / カード表示 view="cards"): Solid 版のカードの一覧と 1 件の編集画面の結合テストです(React 版の
//   SpreadsheetGrid.cards.integration.test.tsx と同じ場面)。同じ DOM・同じ通知かは parity/cards.parity.test.tsx、配置と指の動きは
//   audit/harness/t-cards.mjs(実ブラウザ)、値の読み方・検査・前後の送りは core の単体テストが確かめます。
//   どの場面でも、開発時の Solid の知らせが出ないことも見ます。
import { cleanup, fireEvent, render, screen, waitFor, within } from '@solidjs/testing-library';
import { createSignal, flush } from 'solid-js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { resetUnregisteredFeatureWarnings } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/featureWarnings';
import { DEFAULT_GRID_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import { cardViewFeature, createSpreadsheetGrid, SpreadsheetGrid } from './index';
import type { GridCardContext, GridColumn, SpreadsheetGridHandle, SpreadsheetGridProps } from './index';

type Row = { id: number; name: string; qty: number; kind: string; memo: string };

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 160 },
  { key: 'memo', title: 'メモ', width: 160, editable: false },
  { key: 'qty', title: '数量', width: 100, align: 'right', editor: { type: 'number', min: 0 }, validationMode: 'reject' },
  { key: 'kind', title: '区分', width: 100, editor: { type: 'select', options: [{ value: 'a', label: 'エー' }, { value: 'b', label: 'ビー' }] } },
];
const INITIAL: Row[] = [
  { id: 11, name: 'alpha', qty: 10, kind: 'a', memo: 'm1' },
  { id: 12, name: 'beta', qty: 20, kind: 'b', memo: 'm2' },
  { id: 13, name: 'gamma', qty: 30, kind: 'a', memo: 'm3' },
];

let restore: () => void;
const notices: string[] = [];
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => {
  restore();
});
beforeEach(() => {
  notices.length = 0;
  for (const level of ['warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      notices.push(args.map(String).join(' '));
    });
  }
});
afterEach(() => {
  cleanup();
  resetUnregisteredFeatureWarnings();
  vi.restoreAllMocks();
  // 開発時の Solid の知らせ([STRICT_READ_UNTRACKED] など)。
  expect(notices.filter((text) => /\[[A-Z]+(_[A-Z]+)+\]/.test(text))).toEqual([]);
});

const settle = async (frames = 3) => {
  flush();
  for (let i = 0; i < frames; i += 1) {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  flush();
};
let currentRows: readonly Row[] = [];
type Extra = Partial<SpreadsheetGridProps<Row>>;
const setup = async (initial?: Extra, Grid: typeof SpreadsheetGrid = SpreadsheetGrid) => {
  const [rows, setRows] = createSignal<readonly Row[]>(INITIAL);
  const [extra, writeExtra] = createSignal<Extra>(initial ?? {});
  const ref: { current: SpreadsheetGridHandle<Row> | null } = { current: null };
  currentRows = INITIAL;
  const view = render(() => (
    <Grid<Row>
      ref={(handle) => {
        ref.current = handle;
      }}
      rows={rows() as Row[]}
      columns={columns}
      rowKeyGetter={(row) => row.id}
      onRowsChange={(next) => {
        currentRows = next;
        setRows(next);
      }}
      view="cards"
      {...extra()}
    />
  ));
  await settle();
  const setExtra = async (next: Extra) => {
    writeExtra(() => next);
    await settle();
  };
  return { ...view, ref, setExtra, root: view.container.querySelector<HTMLElement>('.ssg-shell')! };
};

const cardTexts = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('.ssg-card'), (card) => card.querySelector('.ssg-card-content')?.textContent);
const openCard = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: `${name} の詳細を開く` }));
  return screen.findByRole('dialog', { name: new RegExp(name) });
};
const click = async (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await settle();
};
const type = (label: string, value: string) => {
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
  flush();
};

describe('一覧', () => {
  it('先頭の列を題名、次の 2 列をその下に。value と details も出せる。1 行 = 1 枚で、列見出しとセルは描かない', async () => {
    const { container, setExtra } = await setup();
    expect(cardTexts(container)).toEqual(['alpham110', 'betam220', 'gammam330']);
    expect(container.querySelector('.ssg-header-cell')).toBeNull();
    expect(container.querySelector('.ssg-body-cell')).toBeNull();
    expect(container.querySelector('.ssg-root')?.classList.contains('ssg-root--cards')).toBe(true);
    const grid = screen.getByRole('grid');
    expect(grid.getAttribute('aria-rowcount')).toBe('3');
    expect(grid.getAttribute('aria-colcount')).toBe('1');
    await setExtra({ cardView: { title: 'memo', subtitle: ['kind'], value: 'qty', details: ['name'] } });
    expect(cardTexts(container)[0]).toBe('m1aalpha10');
  });

  it('並べ替えは表と同じ状態を使い、表へ戻しても残る', async () => {
    const { container, ref, setExtra } = await setup();
    ref.current?.applyState({ sort: [{ columnKey: 'qty', direction: 'desc' }] });
    flush();
    await settle();
    expect(cardTexts(container)[0]).toContain('gamma');
    await setExtra({ view: 'table' });
    expect(container.querySelector('.ssg-card')).toBeNull();
    expect(container.querySelector('[data-row-index="0"] [data-ssg-col-key="name"]')?.textContent).toBe('gamma');
  });

  it('renderCard で中身を描ける(row・text・cell・unsavedCount)', async () => {
    const renderCard = vi.fn((card: GridCardContext<Row>) => (
      <b>
        {card.rowIndex}:{card.text('name')}/{card.cell('qty')}/{card.unsavedCount}
      </b>
    ));
    const { container } = await setup({ cardView: { renderCard } });
    expect(cardTexts(container)).toEqual(['0:alpha/10/0', '1:beta/20/0', '2:gamma/30/0']);
  });

  it('行の選択はチェックの丸で。押しても編集画面は開かない', async () => {
    const { ref } = await setup({ enableRowSelection: true });
    expect(screen.getByRole('grid').getAttribute('aria-colcount')).toBe('2');
    fireEvent.click(screen.getByRole('checkbox', { name: 'beta を選択' }));
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(ref.current?.getSelectedRowKeys()).toEqual([12]);
  });

  it('キー: ↓ で次のカード、Enter で開く、Escape で閉じると元のカードへ', async () => {
    const { container, root, ref } = await setup();
    ref.current?.setActiveCell({ row: 0, col: 0 });
    flush();
    root.focus();
    fireEvent.keyDown(root, { key: 'ArrowDown' });
    await settle();
    const active = container.querySelector('.ssg-card--active');
    expect(active?.getAttribute('data-row-key')).toBe('12');
    expect(root.getAttribute('aria-activedescendant')).toBe(active?.id);
    fireEvent.keyDown(root, { key: 'Enter' });
    const dialog = await screen.findByRole('dialog', { name: /beta/ });
    fireEvent.keyDown(within(dialog).getByRole('heading', { name: 'beta' }), { key: 'Escape' });
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(root);
  });

  it('キー: Home / End と Space(選択)', async () => {
    const { container, root, ref } = await setup({ enableRowSelection: true });
    ref.current?.setActiveCell({ row: 1, col: 0 });
    flush();
    root.focus();
    const activeKey = () => container.querySelector('.ssg-card--active')?.getAttribute('data-row-key');
    fireEvent.keyDown(root, { key: 'End' });
    await settle();
    expect(activeKey()).toBe('13');
    fireEvent.keyDown(root, { key: ' ' });
    await settle();
    expect(ref.current?.getSelectedRowKeys()).toEqual([13]);
    fireEvent.keyDown(root, { key: 'Home' });
    await settle();
    expect(activeKey()).toBe('11');
  });

  it('行のグループ: 見出しのカードを押すと開閉する', async () => {
    const grouped = columns.map((column): GridColumn<Row> =>
      column.key === 'kind' ? { ...column, rowGroup: true } : column.key === 'qty' ? { ...column, aggFunc: 'sum' } : column,
    );
    const { container } = await setup({ columns: grouped });
    const groups = () => Array.from(container.querySelectorAll('.ssg-card--group'));
    expect(groups()).toHaveLength(2);
    expect(cardTexts(container).filter((text) => text?.startsWith('gamma'))).toHaveLength(1);
    fireEvent.click(within(groups()[0] as HTMLElement).getByRole('button'));
    await settle();
    expect(groups()).toHaveLength(2);
    expect(cardTexts(container).filter((text) => text?.startsWith('gamma'))).toHaveLength(0);
  });

  it('ラベル行は見出しになり、開けない', async () => {
    const { container, ref } = await setup({ labelRow: { isLabelRow: (row) => row.id === 12, getLabel: (row) => `見出し ${row.name}` } });
    expect(container.querySelector('.ssg-card--label')?.textContent).toBe('見出し beta');
    expect(screen.queryByRole('button', { name: 'beta の詳細を開く' })).toBeNull();
    const opened = ref.current?.openCard(12);
    flush();
    await settle();
    expect(opened).toBe(false);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ページ送り: ほかのページの行を開いて次へ送ると、一覧のページも付いてくる', async () => {
    const { container } = await setup({ pagination: { pageSize: 2, pageSizeOptions: [2] } });
    expect(cardTexts(container)).toHaveLength(2);
    await openCard('beta');
    await click('次へ');
    expect(screen.getByRole('heading', { name: 'gamma' })).toBeTruthy();
    await click('一覧');
    expect(cardTexts(container)).toEqual(['gammam330']);
  });

  it('カードのときに効かない設定(合計行・固定行・結合・行の編集・入力行ほか)があっても、一覧は崩れない', async () => {
    const { container } = await setup({
      columns: columns.map((column) => (column.key === 'kind' ? { ...column, spanRows: true } : column)),
      totalRow: true,
      pinnedTopRows: [{ id: 90, name: 'top', qty: 0, kind: '', memo: '' }],
      headerFilters: true,
      editMode: 'row',
      newRow: true,
      getRowHeight: () => 120,
      detailRow: { render: () => 'detail' },
      enableRowDrag: true,
      touch: true,
    });
    expect(cardTexts(container)).toHaveLength(3);
    const tops = Array.from(container.querySelectorAll<HTMLElement>('.ssg-card'), (card) => card.style.top || card.style.transform);
    expect(new Set(tops).size).toBe(3);
    expect(container.querySelector('.ssg-total-row, .ssg-pinned-row, .ssg-header-filter-row')).toBeNull();
  });

  it('文字を打っても見えないセルの編集は始まらず、貼り付けも書かない', async () => {
    const { root, ref } = await setup();
    ref.current?.setActiveCell({ row: 0, col: 0 });
    flush();
    root.focus();
    fireEvent.keyDown(root, { key: 'x' });
    fireEvent.keyDown(root, { key: 'F2' });
    fireEvent.keyDown(root, { key: 'Delete' });
    fireEvent.paste(root, { clipboardData: { getData: () => 'zzz' } });
    ref.current?.startEditing();
    flush();
    await settle();
    expect(currentRows).toBe(INITIAL);
    expect(document.querySelector('.ssg-cell-editor, .ssg-editor-input')).toBeNull();
  });
});

describe('編集画面', () => {
  it('直して「保存して次へ」: 1 回の変更として書き、次の行へ。元に戻すで戻る', async () => {
    const { root } = await setup();
    const dialog = await openCard('alpha');
    expect(within(dialog).getByText('1 / 3')).toBeTruthy();
    type('名前', 'アルファ');
    type('数量', '15');
    fireEvent.change(screen.getByLabelText('区分'), { target: { value: '1' } });
    await click('保存して次へ');
    expect(currentRows[0]).toEqual({ id: 11, name: 'アルファ', qty: 15, kind: 'b', memo: 'm1' });
    expect(currentRows[1]).toBe(INITIAL[1]);
    expect(screen.getByRole('heading', { name: 'beta' })).toBeTruthy();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await settle();
    fireEvent.keyDown(root, { key: 'z', ctrlKey: true });
    await settle();
    expect(currentRows[0]).toEqual(INITIAL[0]);
  });

  it('通らない値は保存せず、欄に文を出す', async () => {
    await setup();
    await openCard('alpha');
    type('数量', '-5');
    await click('保存して次へ');
    expect(currentRows).toBe(INITIAL);
    expect(screen.getByLabelText('数量').getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).not.toBe('');
    expect(document.activeElement).toBe(screen.getByLabelText('数量'));
  });

  it('直したまま戻ると確かめる(保存・捨てる・続ける)', async () => {
    await setup();
    await openCard('alpha');
    type('名前', 'x');
    await click('一覧');
    const ask = screen.getByRole('alertdialog');
    expect(ask.textContent).toContain('1');
    fireEvent.click(within(ask).getByRole('button', { name: '続けて直す' }));
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect((screen.getByLabelText('名前') as HTMLInputElement).value).toBe('x');
    await click('一覧');
    await click('変更を捨てる');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(currentRows).toBe(INITIAL);
  });

  it('変更の追跡: 保存した欄の数だけカードに印が付く', async () => {
    const { container } = await setup({ trackChanges: true });
    await openCard('alpha');
    type('名前', 'x');
    type('数量', '1');
    await click('保存して次へ');
    await click('一覧');
    expect(container.querySelectorAll('.ssg-card-unsaved')).toHaveLength(1);
    expect(screen.getByRole('img', { name: /2/ })).toBeTruthy();
  });

  it('ハンドル: openCard は無い行に false、表のときも false。closeCard は直していれば聞く', async () => {
    const { ref, setExtra } = await setup();
    let opened = ref.current?.openCard(99);
    flush();
    expect(opened).toBe(false);
    opened = ref.current?.openCard(13);
    flush();
    expect(opened).toBe(true);
    await screen.findByRole('dialog', { name: /gamma/ });
    type('名前', 'x');
    ref.current?.closeCard();
    flush();
    await settle();
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    await click('変更を捨てる');
    expect(screen.queryByRole('dialog')).toBeNull();
    await setExtra({ view: 'table' });
    opened = ref.current?.openCard(13);
    flush();
    expect(opened).toBe(false);
  });

  it('readOnly の表と、書き戻し先の無い表では読むだけ', async () => {
    const { setExtra } = await setup({ readOnly: true });
    const dialog = await openCard('alpha');
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    expect(within(dialog).getByRole('button', { name: '次へ' })).toBeTruthy();
    await setExtra({ onRowsChange: undefined });
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    await setExtra({});
    expect(within(dialog).getAllByRole('textbox').length).toBeGreaterThan(0);
  });

  it('fields で欄を分けて並べる', async () => {
    await setup({ cardView: { fields: [{ title: '基本', columns: ['qty', 'name'] }, { columns: ['memo'] }] } });
    const dialog = await openCard('alpha');
    expect(within(dialog).getByRole('group', { name: '基本' })).toBeTruthy();
    const labels = Array.from(dialog.querySelectorAll('.ssg-card-field-label'), (el) => el.textContent);
    expect(labels).toEqual(['数量', '名前', 'メモ']);
  });

  it("form: 'grid' は表の枠の中に開く", async () => {
    const { container } = await setup({ cardView: { form: 'grid' } });
    const dialog = await openCard('alpha');
    expect(container.contains(dialog)).toBe(true);
  });

  it('custom エディタは押すと開き、確定した値を下書きへ', async () => {
    const custom = columns.map((column): GridColumn<Row> =>
      column.key === 'memo'
        ? {
            ...column,
            editable: true,
            editor: {
              type: 'custom',
              render: (ctx) => (
                <button type="button" onClick={() => ctx.commit(`${String(ctx.value)}!`)}>
                  決める
                </button>
              ),
            },
          }
        : column,
    );
    await setup({ columns: custom });
    await openCard('alpha');
    await click(/メモ/);
    await click('決める');
    expect(screen.queryByRole('button', { name: '決める' })).toBeNull();
    await click('保存して次へ');
    expect(currentRows[0].memo).toBe('m1!');
  });
});

describe('切り替えと片付け', () => {
  it('編集中のセルは、カードへ替えると確定する', async () => {
    const { container, ref, setExtra } = await setup({ view: 'table' });
    ref.current?.setActiveCell({ row: 0, col: 0 });
    flush();
    ref.current?.startEditing();
    flush();
    await settle();
    fireEvent.input(screen.getByRole('textbox', { name: '名前 を編集' }), { target: { value: '途中' } });
    await setExtra({ view: 'cards' });
    expect(currentRows[0].name).toBe('途中');
    expect(cardTexts(container)[0]).toContain('途中');
  });

  it('行の編集の途中でカードへ替えると 1 回で保存し、通らなければ書かずに知らせる', async () => {
    const onRowsChange = vi.fn();
    const editRow = async (col: number, values: readonly string[]) => {
      const input = () => document.querySelector<HTMLInputElement>('.ssg-cell-editor-input')!;
      const { ref, setExtra, unmount } = await setup({ view: 'table', editMode: 'row', onRowsChange });
      ref.current?.setActiveCell({ row: 0, col });
      flush();
      ref.current?.startEditing();
      flush();
      await settle();
      for (const [index, value] of values.entries()) {
        if (index > 0) {
          fireEvent.keyDown(input(), { key: 'Tab' });
          await settle();
        }
        fireEvent.input(input(), { target: { value } });
      }
      await setExtra({ view: 'cards', editMode: 'row', onRowsChange });
      return unmount;
    };
    const unmount = await editRow(0, ['途中', '15']);
    expect(onRowsChange).toHaveBeenCalledTimes(1);
    expect(onRowsChange.mock.calls[0][0][0]).toMatchObject({ name: '途中', qty: 15 });
    unmount();
    onRowsChange.mockClear();
    await editRow(2, ['-5']);
    expect(onRowsChange).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(DEFAULT_GRID_LOCALE_TEXT.editDiscarded);
  });

  it('開いていた列のメニューは、カードへ替えると閉じる', async () => {
    const { ref, root, setExtra } = await setup({ view: 'table', enableColumnMenu: true });
    ref.current?.setActiveCell({ row: 0, col: 0 });
    flush();
    fireEvent.keyDown(root, { key: 'ArrowDown', altKey: true });
    await settle();
    expect(screen.getByRole('menu')).toBeTruthy();
    await setExtra({ view: 'cards', enableColumnMenu: true });
    expect(screen.queryByRole('menu')).toBeNull();
    await setExtra({ view: 'table', enableColumnMenu: true });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('直した後で書けなくなった欄は、保存のときに元の値へ戻して知らせる(もう一度押すと残りを保存)', async () => {
    const { setExtra } = await setup();
    const dialog = await openCard('alpha');
    type('名前', 'x');
    type('数量', '15');
    await setExtra({ canEditCell: (_rowIndex, _colIndex, _row, column) => column.key !== 'name' });
    expect(within(dialog).queryByLabelText('名前')).toBeNull();
    await click('保存して次へ');
    expect(currentRows).toBe(INITIAL);
    expect(within(dialog).getAllByRole('alert').map((element) => element.textContent)).toEqual([
      '書けなくなった欄を元の値に戻しました: 名前',
    ]);
    // 続けて押した 1 回は受けない(案内を読む前に残りだけが保存されないように)。
    await new Promise((resolve) => setTimeout(resolve, 450));
    await click('保存して次へ');
    expect(currentRows[0]).toEqual({ ...INITIAL[0], qty: 15 });
  });

  it('欄にフォーカスを残したまま保存ボタンが押されても(Safari はボタンを押してもフォーカスを移さない)、次の行の題名へ移り、Solid の知らせを出さない', async () => {
    await setup();
    await openCard('alpha');
    screen.getByLabelText('名前').focus();
    type('名前', 'x');
    await click('保存して次へ');
    expect(currentRows[0].name).toBe('x');
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'beta' }));
  });

  it('閉じた後のフォーカスは表へ戻す。アプリの入力欄へ移していれば奪わない', async () => {
    const { root } = await setup();
    await openCard('alpha');
    await click('一覧');
    expect(root.contains(document.activeElement)).toBe(true);
    const search = document.body.appendChild(document.createElement('input'));
    try {
      await openCard('alpha');
      fireEvent.click(screen.getByRole('button', { name: '一覧' }));
      search.focus();
      await settle();
      expect(document.activeElement).toBe(search);
    } finally {
      search.remove();
    }
  });

  it('編集画面を開いたまま表へ替えると、直していなければ閉じ、直していれば聞く', async () => {
    const { container, setExtra } = await setup();
    await openCard('alpha');
    await setExtra({ view: 'table' });
    expect(screen.queryByRole('dialog')).toBeNull();
    await setExtra({ view: 'cards' });
    await openCard('beta');
    type('名前', 'x');
    await setExtra({ view: 'table' });
    expect(container.querySelector('.ssg-body-cell')).not.toBeNull();
    await click('変更を捨てる');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('外すと画面が残らない', async () => {
    const { unmount } = await setup();
    await openCard('alpha');
    type('名前', 'x');
    await click('保存して次へ');
    expect(currentRows[0].name).toBe('x');
    unmount();
    expect(document.querySelector('.ssg-card-form')).toBeNull();
  });

  it('serverSide: 保存は updateRows 1 回にまとめる', async () => {
    const updateRows = vi.fn(async () => undefined);
    const dataSource = { getRows: async () => ({ rows: INITIAL, totalRowCount: 3 }), updateRows };
    const { container } = await setup({ dataSource, rows: undefined, onRowsChange: undefined } as never);
    await waitFor(() => expect(cardTexts(container)[0] ?? '').toContain('alpha'));
    await openCard('alpha');
    type('名前', 'x');
    type('数量', '7');
    await click('保存して次へ');
    await waitFor(() => expect(updateRows).toHaveBeenCalledTimes(1));
    expect(JSON.stringify(updateRows.mock.calls)).toContain('"qty":7');
    expect(screen.getByRole('heading', { name: 'beta' })).toBeTruthy();
  });

  it('書き戻し先(updateRows)の無い serverSide の表では読むだけ', async () => {
    const dataSource = { getRows: async () => ({ rows: INITIAL, totalRowCount: 3 }) };
    const { container } = await setup({ dataSource, rows: undefined, onRowsChange: undefined } as never);
    await waitFor(() => expect(cardTexts(container)[0] ?? '').toContain('alpha'));
    const dialog = await openCard('alpha');
    expect(dialog.querySelector('input, select')).toBeNull();
    await click('次へ');
    expect(screen.getByRole('heading', { name: 'beta' })).toBeTruthy();
  });

  // 実アプリの点検(CA2-02): 次の行へ進んだ後に、前の行の保存がサーバーで失敗したとき。
  const failingServer = async () => {
    const pending: Array<{ resolve: () => void; reject: (error: Error) => void }> = [];
    const updateRows = vi.fn(
      () =>
        new Promise<undefined>((resolve, reject) => {
          pending.push({ resolve: () => resolve(undefined), reject });
        }),
    );
    const dataSource = { getRows: async () => ({ rows: INITIAL, totalRowCount: 3 }), updateRows };
    const view = await setup({ dataSource, rows: undefined, onRowsChange: undefined } as never);
    await waitFor(() => expect(cardTexts(view.container)[0] ?? '').toContain('alpha'));
    await openCard('alpha');
    type('名前', 'x');
    await click('保存して次へ');
    await waitFor(() => expect(updateRows).toHaveBeenCalledTimes(1));
    return { ...view, pending, updateRows };
  };
  // 行を替えた直後の続けて押した 1 回は受けない(400ms)。
  const afterDoublePress = () => new Promise((resolve) => setTimeout(resolve, 450));
  const alerts = () =>
    Array.from(document.querySelectorAll('.ssg-card-form [role="alert"]'), (element) => (element.querySelector('span') ?? element).textContent);

  it('後から失敗した保存は、開いている行に知らせを出し、「開いて直す」で打った値のまま戻れる', async () => {
    const { pending, updateRows } = await failingServer();
    expect(alerts()).toEqual([]);
    pending[0].reject(new Error('no'));
    await settle();
    // 開いている行(beta)はそのまま。
    expect(screen.getByRole('heading', { name: 'beta' })).toBeTruthy();
    expect(alerts()).toEqual(['x をサーバーに保存できませんでした']);
    await afterDoublePress();
    await click('開いて直す');
    expect((screen.getByLabelText('名前') as HTMLInputElement).value).toBe('x');
    expect(alerts()).toEqual(['x をサーバーに保存できませんでした']);
    expect(screen.queryByRole('button', { name: '開いて直す' })).toBeNull();
    // もう一度保存できる。
    await afterDoublePress();
    await click('保存して次へ');
    await waitFor(() => expect(updateRows).toHaveBeenCalledTimes(2));
    pending[1].resolve();
    await settle();
    expect(screen.getByRole('heading', { name: 'beta' })).toBeTruthy();
    expect(alerts()).toEqual([]);
  });

  it('後からの失敗: 直している途中なら「開いて直す」で聞き、「閉じる」で知らせだけを捨てる', async () => {
    const { pending } = await failingServer();
    type('名前', 'y');
    pending[0].reject(new Error('no'));
    await settle();
    await afterDoublePress();
    await click('開いて直す');
    expect(screen.getByRole('button', { name: '保存して開く' })).toBeTruthy();
    await click('続けて直す');
    expect((screen.getByLabelText('名前') as HTMLInputElement).value).toBe('y');
    await click('閉じる');
    expect(alerts()).toEqual([]);
    expect((screen.getByLabelText('名前') as HTMLInputElement).value).toBe('y');
  });

  it('serverSide: 編集画面を開いたまま取り直しが失敗したら、再試行を出す', async () => {
    let fail = false;
    const getRows = vi.fn(async () => {
      if (fail) {
        throw new Error('no');
      }
      return { rows: INITIAL, totalRowCount: 3 };
    });
    const { container, ref } = await setup({ dataSource: { getRows, updateRows: async () => undefined }, rows: undefined, onRowsChange: undefined } as never);
    await waitFor(() => expect(cardTexts(container)[0] ?? '').toContain('alpha'));
    await openCard('alpha');
    fail = true;
    ref.current?.refreshServerSide();
    await waitFor(() => expect(screen.getByText('データを読み込めませんでした').closest('.ssg-card-form')).not.toBeNull());
    fail = false;
    fireEvent.click(document.querySelector<HTMLElement>('.ssg-card-form-note-action')!);
    await waitFor(() => expect(document.querySelector('.ssg-card-form-note-action')).toBeNull());
    expect((screen.getByLabelText('名前') as HTMLInputElement).value).toBe('alpha');
  });
});

describe('/lite', () => {
  it('部品が無ければ表のまま(開発時に足す部品の名前を知らせる)', async () => {
    const { container, ref } = await setup(undefined, createSpreadsheetGrid({ features: {} }) as typeof SpreadsheetGrid);
    expect(container.querySelector('.ssg-card')).toBeNull();
    expect(container.querySelector('.ssg-body-cell')).not.toBeNull();
    expect(notices.some((text) => text.includes('cardView: cardViewFeature'))).toBe(true);
    const opened = ref.current?.openCard(11);
    flush();
    expect(opened).toBe(false);
  });

  it('cardViewFeature だけでも、開いて保存できる', async () => {
    const Grid = createSpreadsheetGrid({ features: { cardView: cardViewFeature } }) as typeof SpreadsheetGrid;
    await setup(undefined, Grid);
    await openCard('alpha');
    type('名前', 'x');
    await click('保存して次へ');
    expect(currentRows[0].name).toBe('x');
  });
});