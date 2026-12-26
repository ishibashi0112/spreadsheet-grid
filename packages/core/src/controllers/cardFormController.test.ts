// 追加(2.10.0 / カード表示 view="cards"): 1 件の編集画面のコントローラ(controllers/cardFormController)のテストです。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GridColumn, GridGroupRow, GridRowKey, GridSelectEditorOption, RowModel } from '../model/gridTypes.unbound';
import { DEFAULT_GRID_LOCALE_TEXT } from '../logic/localeText';
import { createCardFormController, type CardFormControllerArgs } from './cardFormController';

type Row = { id: number; name: string; qty: number; kind: string; tags: string[]; maker: string };
const options: GridSelectEditorOption[] = [
  { value: 'a', label: 'エー' },
  { value: 'b', label: 'ビー' },
];
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 80, editor: { type: 'text' }, validate: ({ value }) => (value === '' ? '品名は必須です' : true), validationMode: 'reject' },
  { key: 'qty', title: '数量', width: 80, editor: { type: 'number' } },
  {
    key: 'kind',
    title: '区分',
    width: 80,
    editor: { type: 'select', search: true, options, fillRow: (option) => ({ maker: `${option.label}社` }) },
  },
  { key: 'tags', title: '印', width: 80, editor: { type: 'select', multiple: true, options } },
];
const makeRows = (): Row[] => [1, 2, 3].map((id) => ({ id, name: `品 ${id}`, qty: id, kind: '', tags: [], maker: '' }));
const modelOf = (rows: readonly Row[], order = rows.map((_, i) => i), extra: Partial<RowModel<Row>> = {}): RowModel<Row> => ({
  getRow: (i) => rows[order[i]] as Row,
  getRowCount: () => order.length,
  getSourceIndex: (i) => order[i],
  getRowKey: (i) => rows[order[i]]?.id ?? i,
  ...extra,
});

const setup = (initial: GridRowKey = 1, extra: Partial<CardFormControllerArgs<Row>> = {}) => {
  const controller = createCardFormController<Row>(initial);
  const leave = vi.fn((done: () => void) => done());
  const effects = { leave, focusField: vi.fn(), showTop: vi.fn() };
  controller.connect(effects);
  const rows = (extra.rows as Row[] | undefined) ?? makeRows();
  let args: CardFormControllerArgs<Row> = {
    rows,
    rowModel: modelOf(rows),
    visibleColumns: columns,
    columns,
    readOnly: false,
    canEditCell: undefined,
    validateRow: undefined,
    localeTexts: DEFAULT_GRID_LOCALE_TEXT,
    titleKey: undefined,
    valueKey: undefined,
    fields: undefined,
    requestedKey: initial,
    rowKeyGetter: (row) => row.id,
    saveLocked: false,
    commitRows: vi.fn(),
    serverSide: false,
    applyServerSideCellEdits: undefined,
    setOpenCard: vi.fn(),
    ...extra,
  };
  const update = (next: Partial<CardFormControllerArgs<Row>> = {}) => {
    args = { ...args, ...next };
    controller.update(args);
  };
  // 表のように、保存した行と開いている行をつなぎます。
  args.commitRows = vi.fn((next: Row[]) => update({ rows: next, rowModel: modelOf(next) }));
  args.setOpenCard = vi.fn((rowKey: GridRowKey | null) => {
    if (rowKey !== null) {
      update({ requestedKey: rowKey });
    }
  });
  if (extra.commitRows) args.commitRows = extra.commitRows;
  update();
  return {
    controller,
    effects,
    update,
    get args() {
      return args;
    },
    view: () => controller.resolveView(controller.getState(), args)!,
    field: (key: string) =>
      controller
        .resolveView(controller.getState(), args)!
        .groups.flatMap((group) => group.fields)
        .find((entry) => entry.key === key)!,
  };
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('開いた行と前後', () => {
  it('何件目かと前後の行を見せる', () => {
    const t = setup(2);
    expect(t.view()).toMatchObject({
      rowKey: 2,
      title: '品 2',
      status: 'shown',
      position: { index: 2, count: 3 },
      previous: { rowKey: 1 },
      next: { rowKey: 3 },
      picker: null,
    });
  });

  it('前後へ送るとき、グループの見出し・ラベル行・消えた行は飛ばす', () => {
    const rows = makeRows();
    const rowModel = modelOf(rows, [0, 1, 2], { getLabelRow: (i) => (i === 1 ? { kind: 'label', row: rows[1], sourceIndex: 1, label: '見出し', sectionRowCount: 1 } : undefined) });
    const t = setup(1, { rows, rowModel, labelViewIndexes: [1] });
    expect(t.view()).toMatchObject({ next: { rowKey: 3 }, position: { index: 1, count: 2 } });
    const grouped = setup(2, {
      rows,
      rowModel: modelOf(rows, [0, 1, 2], { getGroupRow: (i) => (i === 0 ? ({ groupKey: 'g' } as unknown as GridGroupRow) : undefined) }),
    });
    expect(grouped.view()).toMatchObject({ previous: null, next: { rowKey: 3 }, position: null });
  });

  it('無い行のキーで開いたら、開かずに閉じる', () => {
    const t = setup(99);
    expect(t.controller.resolveView(t.controller.getState(), t.args)).toBeNull();
    expect(t.args.setOpenCard).toHaveBeenCalledWith(null);
  });

  it('rowKeyGetter の無い表でも、上に行が増えたら同じ行を見せ続ける', () => {
    const rows = makeRows();
    const keyless = (next: readonly Row[]) => modelOf(next, undefined, { getRowKey: (i) => i });
    const t = setup(1, { rows, rowModel: keyless(rows), rowKeyGetter: undefined });
    expect(t.view().title).toBe('品 2');
    const next = [{ ...rows[0], id: 9, name: '新しい行' }, ...rows];
    t.update({ rows: next, rowModel: keyless(next) });
    expect(t.view()).toMatchObject({ title: '品 2', viewIndex: 2 });
  });
});

describe('直す・保存する', () => {
  it('打った文字はそのまま見せ、値は列の読み方で下書きへ。元の値へ戻すと直しが消える', () => {
    const t = setup();
    t.controller.input('qty', '１２');
    expect(t.field('qty')).toMatchObject({ text: '１２', value: 12, changed: true });
    expect(t.view().changedCount).toBe(1);
    t.controller.blur('qty');
    expect(t.field('qty').text).toBe('12');
    t.controller.input('qty', '1');
    expect(t.view().changedCount).toBe(0);
  });

  it('保存は行 1 つの差し替え 1 回。次の行へ進み、先頭から見せる', () => {
    const t = setup();
    const second = t.args.rows[1];
    t.controller.input('name', 'ねじ');
    t.controller.input('qty', '5');
    expect(t.controller.submit({ to: 'next' })).toBe(true);
    expect(t.args.commitRows).toHaveBeenCalledTimes(1);
    const saved = vi.mocked(t.args.commitRows!).mock.calls[0][0];
    expect(saved[0]).toMatchObject({ id: 1, name: 'ねじ', qty: 5 });
    expect(saved[1]).toBe(second);
    expect(t.view()).toMatchObject({ rowKey: 2, changedCount: 0 });
    expect(t.effects.showTop).toHaveBeenCalledTimes(1);
  });

  it('直していなければ書かずに進む。最後の行の「次へ」は一覧へ', () => {
    const t = setup(3);
    expect(t.controller.submit({ to: 'next' })).toBe(true);
    expect(t.args.commitRows).not.toHaveBeenCalled();
    expect(t.effects.leave).toHaveBeenCalledTimes(1);
    expect(t.args.setOpenCard).toHaveBeenCalledWith(null);
  });

  it('保存で並びが変わっても、保存する前の並びの次の行へ進む', () => {
    const t = setup(1, {
      commitRows: vi.fn((next: Row[]) => {
        // 数量の順に並べた表(1 件目が最後へ)。
        const order = next.map((_, i) => i).sort((a, b) => next[a].qty - next[b].qty);
        t.update({ rows: next, rowModel: modelOf(next, order) });
      }),
    });
    t.controller.input('qty', '100');
    t.controller.submit({ to: 'next' });
    expect(t.view().rowKey).toBe(2);
  });

  it('通らない値があると書かず、文を出してその欄へ移る', () => {
    const t = setup(1, { validateRow: (row: Row) => ({ qty: row.qty > 10 ? '10 まで' : undefined }) });
    t.controller.input('qty', '11');
    t.controller.input('name', '');
    expect(t.field('name').error).toBeNull();
    expect(t.controller.submit({ to: 'next' })).toBe(false);
    expect(t.args.commitRows).not.toHaveBeenCalled();
    expect(t.field('name').error).toBe('品名は必須です');
    expect(t.field('qty').error).toBe('10 まで');
    expect(t.effects.focusField).toHaveBeenCalledWith('name');
    // 直すと、打つたびに文が消える。
    t.controller.input('name', 'ねじ');
    expect(t.field('name').error).toBeNull();
  });

  it('外から行が変わっても、直していない欄は外の値のまま保存する', () => {
    const t = setup();
    t.controller.input('name', 'ねじ');
    const rows = t.args.rows.map((row) => (row.id === 1 ? { ...row, qty: 77 } : row));
    t.update({ rows, rowModel: modelOf(rows) });
    expect(t.field('qty').value).toBe(77);
    t.controller.submit({ to: 'list' });
    expect(vi.mocked(t.args.commitRows!).mock.calls[0][0][0]).toMatchObject({ name: 'ねじ', qty: 77 });
  });

  it('候補を選ぶと fillRow の項目も書く', () => {
    const t = setup();
    t.controller.openPicker('kind');
    expect(t.view().picker).toMatchObject({ title: '区分', search: true, multiple: false });
    t.controller.searchPicker('ビ', false);
    expect(t.view().picker?.results.map(({ option }) => option.value)).toEqual(['b']);
    t.controller.pick(options[1]);
    expect(t.view().picker).toBeNull();
    t.controller.submit({ to: 'list' });
    expect(vi.mocked(t.args.commitRows!).mock.calls[0][0][0]).toMatchObject({ kind: 'b', maker: 'ビー社' });
  });

  it('複数選択は開いたまま足し引きし、候補の順に並べる', () => {
    const t = setup();
    t.controller.openPicker('tags');
    t.controller.pick(options[1]);
    t.controller.pick(options[0]);
    expect(t.view().picker?.selected).toEqual(new Set(['a', 'b']));
    expect(t.field('tags').value).toEqual(['a', 'b']);
    t.controller.pick(options[1]);
    expect(t.field('tags').value).toEqual(['a']);
    t.controller.closePicker();
    expect(t.view().picker).toBeNull();
  });

  it('IME の変換中は候補を絞り直さない', () => {
    const t = setup();
    t.controller.openPicker('kind');
    t.controller.searchPicker('び', true);
    expect(t.view().picker).toMatchObject({ text: 'び' });
    expect(t.view().picker?.results).toHaveLength(2);
    t.controller.searchPicker('ビー', false);
    expect(t.view().picker?.results).toHaveLength(1);
  });

  it('custom エディタの確定は結果を返す(通らない値は rejected)', () => {
    const t = setup();
    t.controller.openCustom('name');
    expect(t.controller.change('name', '')).toEqual({ status: 'rejected', message: '品名は必須です' });
    expect(t.controller.change('name', 'ねじ')).toEqual({ status: 'committed' });
    expect(t.controller.getState().customKey).toBeNull();
  });
});

describe('離れるときの確かめ', () => {
  it('直した欄があれば聞く。続けて直す・捨てる・保存する', () => {
    const t = setup();
    t.controller.input('name', 'ねじ');
    t.controller.back();
    expect(t.controller.getState().asking).toEqual({ to: 'list' });
    t.controller.answer('keep');
    expect(t.controller.getState()).toMatchObject({ asking: null });
    expect(t.view().changedCount).toBe(1);

    t.controller.move({ to: 'next' });
    t.controller.answer('discard');
    expect(t.args.commitRows).not.toHaveBeenCalled();
    expect(t.view()).toMatchObject({ rowKey: 2, changedCount: 0 });

    t.controller.input('name', 'ボルト');
    t.controller.move({ to: 'previous' });
    t.controller.answer('save');
    expect(t.args.commitRows).toHaveBeenCalledTimes(1);
    expect(t.view().rowKey).toBe(1);
  });

  it('戻る(Esc)は、確かめ → 候補の画面 → 自分の部品 → 一覧 の順に閉じる', () => {
    const t = setup();
    t.controller.openPicker('kind');
    t.controller.back();
    expect(t.controller.getState().picker).toBeNull();
    t.controller.openCustom('name');
    t.controller.back();
    expect(t.controller.getState().customKey).toBeNull();
    expect(t.effects.leave).not.toHaveBeenCalled();
    t.controller.back();
    expect(t.effects.leave).toHaveBeenCalledTimes(1);
  });

  it('アプリが別の行を開こうとしたときも聞き、続けて直すなら今の行に戻す', () => {
    const t = setup();
    t.controller.input('name', 'ねじ');
    t.update({ requestedKey: 3 });
    expect(t.controller.getState()).toMatchObject({ rowKey: 1, asking: { to: 'row', rowKey: 3 } });
    t.controller.answer('keep');
    expect(t.args.setOpenCard).toHaveBeenCalledWith(1);
    expect(t.controller.getState()).toMatchObject({ rowKey: 1, asking: null });
    t.update({ requestedKey: 3 });
    t.controller.answer('discard');
    expect(t.view().rowKey).toBe(3);
  });

  it('アプリが閉じようとしたとき(closeCard)、直していなければそのまま一覧へ', () => {
    const t = setup();
    t.update({ requestedKey: null });
    expect(t.effects.leave).toHaveBeenCalledTimes(1);
  });
});

describe('保存できなかったとき・続けて押したとき', () => {
  it('アプリが別の行を開こうとして「保存する」を選んでも、通らなければ今の行に戻す', () => {
    const t = setup(1);
    t.controller.input('name', '');
    t.update({ requestedKey: 3 });
    expect(t.controller.getState().asking).toEqual({ to: 'row', rowKey: 3 });
    t.controller.answer('save');
    expect(t.args.commitRows).not.toHaveBeenCalled();
    expect(t.args.setOpenCard).toHaveBeenLastCalledWith(1);
    expect(t.args.requestedKey).toBe(1);
    expect(t.view()).toMatchObject({ rowKey: 1, panel: null });
  });

  it('打っている間に書けなくなった欄は元の値へ戻して知らせ、ほかの直しは残す', () => {
    const t = setup(1);
    t.controller.input('name', 'ねじ');
    t.controller.input('qty', '9');
    t.update({ canEditCell: (_rowIndex, _colIndex, _row, column) => column.key !== 'qty' });
    expect(t.controller.submit({ to: 'next' })).toBe(false);
    expect(t.args.commitRows).not.toHaveBeenCalled();
    expect(t.controller.getState().notice).toEqual({ reverted: '数量' });
    expect(t.view()).toMatchObject({ rowKey: 1, changedCount: 1 });
    // 指の二度押しの 2 回目では、案内を見せないまま残りを保存しない。
    expect(t.controller.submit({ to: 'next' })).toBe(false);
    vi.setSystemTime(Date.now() + 500);
    expect(t.controller.submit({ to: 'next' })).toBe(true);
    expect(vi.mocked(t.args.commitRows!).mock.calls[0][0][0]).toMatchObject({ name: 'ねじ', qty: 1 });
  });

  it('書けなくなった欄が候補を選ぶ欄なら、fillRow で入れた項目も戻す', () => {
    const t = setup(1);
    t.controller.input('name', 'ねじ');
    t.controller.change('kind', 'a', options[0]);
    t.update({ canEditCell: (_rowIndex, _colIndex, _row, column) => column.key !== 'kind' });
    t.controller.submit({ to: 'next' });
    vi.setSystemTime(Date.now() + 500);
    t.controller.submit({ to: 'next' });
    expect(vi.mocked(t.args.commitRows!).mock.calls[0][0][0]).toMatchObject({ name: 'ねじ', kind: '', maker: '' });
  });

  it('書く処理が例外を投げたら、打った内容を残して例外を外へ出す', () => {
    const t = setup(1, {
      commitRows: () => {
        throw new Error('保存できません');
      },
    });
    t.controller.input('name', 'ねじ');
    expect(() => t.controller.submit({ to: 'next' })).toThrow('保存できません');
    expect(t.view()).toMatchObject({ rowKey: 1, changedCount: 1 });
    expect(t.field('name').text).toBe('ねじ');
  });

  it('保存して次へ移った直後の二度押しで、もう 1 件先へ進まない', () => {
    const t = setup(1);
    t.controller.input('name', 'ねじ');
    t.controller.submit({ to: 'next' });
    expect(t.view().rowKey).toBe(2);
    expect(t.controller.submit({ to: 'next' })).toBe(false);
    t.controller.move({ to: 'previous' });
    expect(t.view().rowKey).toBe(2);
    vi.advanceTimersByTime(400);
    expect(t.controller.submit({ to: 'next' })).toBe(true);
    expect(t.view().rowKey).toBe(3);
  });

  it('移った先でもう打っていれば、すぐ保存できる', () => {
    const t = setup(1);
    t.controller.input('name', 'ねじ');
    t.controller.submit({ to: 'next' });
    t.controller.input('name', 'ナット');
    expect(t.controller.submit({ to: 'next' })).toBe(true);
    expect(t.view().rowKey).toBe(3);
  });
});

describe('描き終わるまでの間・表の作りが替わったとき', () => {
  it('前の行の画面がまだ見えている間に打った文字は、新しい行へ入れない', () => {
    const t = setup(1);
    t.controller.drawn(1);
    t.controller.move({ to: 'next' });
    expect(t.view().rowKey).toBe(2);
    t.controller.input('name', 'ねじ');
    expect(t.controller.change('qty', 9)).toEqual({ status: 'noop' });
    t.controller.openPicker('kind');
    t.controller.move({ to: 'next' });
    expect(t.view()).toMatchObject({ rowKey: 2, changedCount: 0, picker: null });
    expect(t.controller.getState().notice).toBe('canceled');
    t.controller.drawn(2);
    t.controller.input('name', 'ねじ');
    expect(t.view().changedCount).toBe(1);
    expect(t.controller.getState().notice).toBeNull();
  });

  it('開いていた小さな画面の列が消えたら閉じ、下の画面を使えるようにする', () => {
    const t = setup(1);
    t.controller.openPicker('kind');
    expect(t.view().panel).toBe('picker');
    t.update({ visibleColumns: columns.filter((column) => column.key !== 'kind') });
    expect(t.view().panel).toBeNull();
    t.update({ visibleColumns: columns });
    expect(t.view().panel).toBeNull();
  });
});

describe('行が並びから外れた・無くなった', () => {
  it('絞り込みから外れても開いたまま保存でき、同じ位置に来た行へ進む', () => {
    const t = setup(2);
    const { rows } = t.args;
    t.update({ rowModel: modelOf(rows, [0, 2]) });
    expect(t.view()).toMatchObject({ status: 'filtered', position: null, previous: { rowKey: 1 }, next: { rowKey: 3 }, canSave: true });
    t.controller.input('name', 'ねじ');
    t.controller.submit({ to: 'next' });
    expect(vi.mocked(t.args.commitRows!).mock.calls[0][0][1]).toMatchObject({ id: 2, name: 'ねじ' });
  });

  it('無くなった行は書かない(ほかの行を書き換えない)', () => {
    const t = setup(2);
    t.controller.input('name', 'ねじ');
    const rows = t.args.rows.filter((row) => row.id !== 2);
    t.update({ rows, rowModel: modelOf(rows) });
    expect(t.view()).toMatchObject({ status: 'gone', canSave: false, title: 'ねじ' });
    expect(t.controller.submit({ to: 'next' })).toBe(false);
    expect(t.args.commitRows).not.toHaveBeenCalled();
    t.controller.move({ to: 'list' });
    t.controller.answer('discard');
    expect(t.effects.leave).toHaveBeenCalledTimes(1);
  });
});

describe('書き戻しを受け付けない間・serverSide', () => {
  it('読み込み中に押した保存は待ち、終わったら 1 回だけ書いて進む', () => {
    const t = setup(1, { saveLocked: true });
    t.controller.input('name', 'ねじ');
    expect(t.controller.submit({ to: 'next' })).toBe(false);
    expect(t.controller.getState().notice).toBe('waiting');
    t.update({ saveLocked: false });
    expect(t.args.commitRows).toHaveBeenCalledTimes(1);
    expect(t.view()).toMatchObject({ rowKey: 2 });
    expect(t.controller.getState().notice).toBeNull();
  });

  it.each([
    ['続けて打った', (t: ReturnType<typeof setup>) => t.controller.input('name', 'ねじ大')],
    ['候補の画面を開いた', (t: ReturnType<typeof setup>) => t.controller.openPicker('kind')],
    ['一覧へ戻ろうとした(確かめの画面)', (t: ReturnType<typeof setup>) => t.controller.move({ to: 'list' })],
  ])('待っている間に%sら、待つのをやめる(答える前・打っている途中で保存しない)', (_name, act) => {
    const t = setup(1, { saveLocked: true });
    t.controller.input('name', 'ねじ');
    t.controller.submit({ to: 'next' });
    act(t);
    expect(t.controller.getState().notice).toBeNull();
    t.update({ saveLocked: false });
    expect(t.args.commitRows).not.toHaveBeenCalled();
    expect(t.view()).toMatchObject({ rowKey: 1, changedCount: 1 });
  });

  // 保存の決着を後から付けられる serverSide の表。
  const serverSide = (extra: Partial<CardFormControllerArgs<Row>> = {}) => {
    const settles: ((saved: boolean) => void)[] = [];
    const apply = vi.fn((edits: readonly unknown[], onSettled?: (saved: boolean) => void) => {
      settles.push(onSettled!);
      return edits.length;
    });
    return { ...setup(1, { serverSide: true, applyServerSideCellEdits: apply, commitRows: undefined, ...extra }), apply, settles };
  };

  it('serverSide は直した欄をまとめて 1 回。失敗は次の行を開いた後も知らせ、その行を開くと直した欄が戻る', () => {
    const t = serverSide();
    const { apply } = t;
    t.controller.input('name', 'ねじ');
    t.controller.input('qty', '9');
    expect(t.controller.submit({ to: 'next' })).toBe(true);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(apply.mock.calls[0][0]).toMatchObject([
      { viewIndex: 0, column: { key: 'name' }, value: 'ねじ' },
      { viewIndex: 0, column: { key: 'qty' }, value: 9 },
    ]);
    expect(t.view().rowKey).toBe(2);
    t.controller.input('name', '次の品');
    t.settles[0](false);
    expect(t.controller.getState().notice).toBeNull();
    expect(t.view().failed).toEqual([{ rowKey: 1, title: 'ねじ', canOpen: true }]);
    // 直しかけがあれば聞いてから開く。
    t.controller.move({ to: 'row', rowKey: 1 });
    expect(t.view()).toMatchObject({ rowKey: 2, panel: 'asking' });
    t.controller.answer('discard');
    expect(t.view()).toMatchObject({ rowKey: 1, title: 'ねじ', changedCount: 2, failed: [] });
    expect(t.field('qty').text).toBe('9');
    expect(t.controller.getState().notice).toEqual({ failed: 'ねじ' });
    vi.advanceTimersByTime(1000);
    expect(t.controller.submit({ to: 'next' })).toBe(true);
    expect(apply).toHaveBeenCalledTimes(2);
    expect(t.controller.getState().notice).toBeNull();
  });

  it('後から失敗した行をまだ開いていたら、その場で直した欄を戻す(その後に直した欄はそのまま)', () => {
    const t = serverSide({ rows: [makeRows()[0]] });
    t.controller.input('name', 'ねじ');
    t.controller.input('qty', '9');
    // 行が 1 つだけなので、保存すると一覧へ戻る途中(画面が消える前に決着が付いた)。
    expect(t.controller.submit({ to: 'list' })).toBe(true);
    t.controller.input('qty', '7');
    t.settles[0](false);
    expect(t.field('name').text).toBe('ねじ');
    expect(t.field('qty').text).toBe('7');
    expect(t.view().failed).toEqual([]);
    expect(t.controller.getState().notice).toEqual({ failed: 'ねじ' });
  });

  it('同じ行が 2 回失敗したら 1 つにまとめ、消すと直した欄も捨てる。並びに無い行は開けない', () => {
    const t = serverSide();
    t.controller.input('name', 'ねじ');
    t.controller.submit({ to: 'next' });
    vi.advanceTimersByTime(1000);
    t.controller.move({ to: 'previous' });
    t.controller.input('qty', '9');
    t.controller.submit({ to: 'next' });
    t.settles[0](false);
    t.settles[1](false);
    expect(t.view().failed).toHaveLength(1);
    expect(t.controller.getState().failed[0].ops.size).toBe(2);
    t.update({ rowModel: modelOf(t.args.rows, [1, 2]) });
    expect(t.view().failed).toMatchObject([{ rowKey: 1, canOpen: false }]);
    t.controller.dismissFailed(1);
    expect(t.view().failed).toEqual([]);
  });

  it('次の行を読み込んでいる間は待ってから保存し、読み込めなかったら保存だけしてこの行に留まる', () => {
    let loading = true;
    const retryLoad = vi.fn();
    const t = serverSide({ isLoading: () => loading, retryLoad });
    const { rows } = t.args;
    t.update({ rowModel: modelOf(rows, [0, 9]) });
    expect(t.view()).toMatchObject({ next: 'loading', canRetryLoad: false });
    t.controller.input('name', 'ねじ');
    expect(t.controller.submit({ to: 'next' })).toBe(false);
    expect(t.controller.getState().notice).toBe('waiting');
    loading = false;
    t.update({ rowModel: modelOf(rows, [0, 1]) });
    expect(t.apply).toHaveBeenCalledTimes(1);
    expect(t.view().rowKey).toBe(2);

    vi.advanceTimersByTime(1000);
    t.update({ rowModel: modelOf(rows, [0, 1, 9]), loadFailed: true });
    expect(t.view()).toMatchObject({ next: 'loading', canRetryLoad: true });
    t.controller.input('name', '品 2 の直し');
    expect(t.controller.submit({ to: 'next' })).toBe(true);
    expect(t.apply).toHaveBeenCalledTimes(2);
    expect(t.view()).toMatchObject({ rowKey: 2, changedCount: 0 });
    expect(t.args.setOpenCard).not.toHaveBeenCalledWith(null);
  });

  it('取り直しに失敗したら「無くなった」にせず、もう一度読み込んだ後に保存する', () => {
    let loading = true;
    const t = serverSide({ isLoading: () => loading, retryLoad: vi.fn() });
    const { rows } = t.args;
    t.controller.input('name', 'ねじ');
    t.update({ rowModel: modelOf(rows, [9]) });
    t.controller.submit({ to: 'list' });
    expect(t.controller.getState().notice).toBe('waiting');
    loading = false;
    t.update({ rowModel: modelOf(rows, [9]), loadFailed: true });
    expect(t.view()).toMatchObject({ status: 'unloaded', changedCount: 1, canRetryLoad: true });
    expect(t.apply).not.toHaveBeenCalled();
    t.update({ rowModel: modelOf(rows), loadFailed: false });
    expect(t.apply).toHaveBeenCalledTimes(1);
    expect(t.args.setOpenCard).toHaveBeenLastCalledWith(null);
  });

  it('「一覧」のボタンは、自分の部品を開いていても 1 回で戻る。直していれば聞く', () => {
    const visibleColumns: GridColumn<Row>[] = [columns[0], { ...columns[1], editor: { type: 'custom', render: () => null } }];
    const t = setup(1, { visibleColumns, columns: visibleColumns });
    t.controller.openCustom('qty');
    expect(t.view().panel).toBe('custom');
    t.controller.back();
    expect(t.view().panel).toBeNull();
    t.controller.openCustom('qty');
    t.controller.input('name', 'ねじ');
    t.controller.leave();
    expect(t.view().panel).toBe('asking');
    t.controller.answer('discard');
    expect(t.args.setOpenCard).toHaveBeenLastCalledWith(null);
  });

  it('書き戻し先の無い serverSide の表でも開き、読むだけ(行は rows ではなく読み込んだ行から探す)', () => {
    const t = setup(1, { serverSide: true, readOnly: true, rows: [], rowModel: modelOf(makeRows()), commitRows: undefined });
    expect(t.args.setOpenCard).not.toHaveBeenCalled();
    expect(t.view()).toMatchObject({ rowKey: 1, status: 'shown', canSave: false });
    t.controller.submit({ to: 'next' });
    expect(t.view()).toMatchObject({ rowKey: 2 });
  });

  it('serverSide で受け取られなかったら、直した欄を残して知らせる', () => {
    const t = setup(1, { serverSide: true, applyServerSideCellEdits: () => 0 });
    t.controller.input('name', 'ねじ');
    expect(t.controller.submit({ to: 'next' })).toBe(false);
    expect(t.view()).toMatchObject({ rowKey: 1, changedCount: 1 });
    expect(t.controller.getState().notice).toEqual({ failed: 'ねじ' });
  });

  it('serverSide の取り直しの間は「読み込んでいる」、終わって無ければ「無くなった」', () => {
    let loading = true;
    const t = setup(1, { serverSide: true, applyServerSideCellEdits: () => 1, isLoading: () => loading });
    const { rows } = t.args;
    t.update({ rowModel: modelOf(rows, [1, 2]) });
    expect(t.view()).toMatchObject({ status: 'loading', title: '品 1' });
    loading = false;
    t.update({ rowModel: modelOf(rows, [1, 2]) });
    expect(t.view().status).toBe('gone');
  });
});

describe('候補を取りに行く(loadOptions)', () => {
  const remote = (loadOptions: (params: { query: string; signal: AbortSignal }) => Promise<GridSelectEditorOption[]>) => {
    const visibleColumns = columns.map((column) =>
      column.key === 'kind' ? { ...column, editor: { type: 'select' as const, options: [], loadOptions, allowFreeText: true } } : column,
    );
    return setup(1, { visibleColumns, columns: visibleColumns });
  };

  it('開いたらすぐ、打ったら少し待って取りに行き、前の問い合わせは中断する', async () => {
    const signals: AbortSignal[] = [];
    const load = vi.fn(async ({ query, signal }: { query: string; signal: AbortSignal }) => {
      signals.push(signal);
      return [{ value: `v${query}`, label: `名 ${query}` }];
    });
    const t = remote(load);
    t.controller.openPicker('kind');
    expect(load).toHaveBeenCalledTimes(1);
    expect(t.view().picker?.status).toBe('loading');
    await vi.advanceTimersByTimeAsync(0);
    expect(t.view().picker).toMatchObject({ status: 'idle', results: [{ option: { value: 'v' } }] });

    t.controller.searchPicker('あ', false);
    t.controller.searchPicker('あい', false);
    await vi.advanceTimersByTimeAsync(199);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(load).toHaveBeenCalledTimes(2);
    expect(load.mock.calls[1][0].query).toBe('あい');
    expect(t.view().picker).toMatchObject({ freeText: 'あい' });
    t.controller.closePicker();
    await vi.advanceTimersByTimeAsync(10);
    expect(t.view().picker).toBeNull();
  });

  it('失敗したら文を出し、もう一度取りに行ける。閉じたら中断する', async () => {
    let fail = true;
    const signals: AbortSignal[] = [];
    const t = remote(async ({ signal }) => {
      signals.push(signal);
      if (fail) {
        throw new Error('つながりません');
      }
      return [];
    });
    t.controller.openPicker('kind');
    await vi.advanceTimersByTimeAsync(0);
    expect(t.view().picker).toMatchObject({ status: 'error', errorMessage: 'つながりません' });
    fail = false;
    t.controller.retryPicker();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.view().picker).toMatchObject({ status: 'idle', results: [] });
    t.controller.searchPicker('x', false);
    t.controller.pickFreeText('新しい区分');
    await vi.advanceTimersByTimeAsync(500);
    expect(signals).toHaveLength(2);
    expect(t.field('kind').value).toBe('新しい区分');
  });

  it('dispose の後に届いた答えでは何も起きず、もう一度 update すると動く(StrictMode)', async () => {
    const t = remote(async () => [{ value: 'x', label: 'x' }]);
    t.controller.openPicker('kind');
    t.controller.dispose();
    const before = t.controller.getState();
    await vi.advanceTimersByTimeAsync(0);
    expect(t.controller.getState()).toBe(before);
    t.update();
    t.controller.input('name', 'ねじ');
    expect(t.view().changedCount).toBe(1);
  });
});