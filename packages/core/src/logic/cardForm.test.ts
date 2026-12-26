// 追加(2.10.0 / カード表示 view="cards"): 1 件の編集画面に見せるもの(logic/cardForm)のテストです。
import { describe, expect, it } from 'vitest';
import type { GridColumn, RowModel } from '../model/gridTypes.unbound';
import {
  createCardFormState,
  resolveCardErrors,
  resolveCardDraft,
  resolveCardFieldColumns,
  resolveCardFieldDisplay,
  resolveCardFormActions,
  resolveCardFormView,
  resolveCardNotice,
  type CardFormArgs,
  type CardFormLocation,
  type CardFormState,
} from './cardForm';
import { DEFAULT_GRID_LOCALE_TEXT } from './localeText';
import { DEFAULT_CARD_FORM_LOCALE_TEXT, resolveCardFormLocaleText } from './localeTextCards';
import { columnOpId, type RowDraftOp } from './rowDraft';
import { ROW_DRAG_HANDLE_COLUMN_KEY } from './rowReorder';

type Row = {
  id: number;
  name: string;
  qty: number | string | null;
  price: number;
  kind: string;
  tags: string[];
  done: boolean;
  due: string;
  at: string;
  memo: string;
};
const columns: GridColumn<Row>[] = [
  { key: ROW_DRAG_HANDLE_COLUMN_KEY, title: '', width: 28 },
  { key: 'name', title: '品名', width: 80, editor: { type: 'text' }, validate: ({ value }) => (value === '' ? '品名は必須です' : true), validationMode: 'reject' },
  { key: 'qty', title: '数量', width: 80, editor: { type: 'number', min: 0, integer: true } },
  { key: 'price', title: '差額', width: 80, editor: { type: 'number', min: -100 } },
  { key: 'kind', title: '区分', width: 80, editor: { type: 'select', options: [{ value: 'a', label: 'A 品' }, { value: 'b', label: 'B 品' }] } },
  { key: 'tags', title: '印', width: 80, editor: { type: 'select', multiple: true, options: [{ value: 'x', label: '赤' }, { value: 'y', label: '青' }] } },
  { key: 'done', title: '済み', width: 80, editor: { type: 'checkbox' } },
  { key: 'due', title: '納期', width: 80, editor: { type: 'date' } },
  { key: 'at', title: '時刻', width: 80, editor: { type: 'time', step: 15 } },
  { key: 'memo', title: 'メモ', width: 80, editor: { type: 'text', multiline: true } },
  { key: 'total', title: '合計', width: 80, getValue: (row) => Number(row.qty) * row.price },
];
const row: Row = { id: 1, name: 'ねじ', qty: 3, price: 10, kind: 'b', tags: ['x'], done: true, due: '2026-12-26', at: '09:30', memo: '' };

const rowModel: RowModel<Row> = { getRow: () => row, getRowCount: () => 1, getSourceIndex: () => 0, getRowKey: () => 1 };
const makeArgs = (extra: Partial<CardFormArgs<Row>> = {}): CardFormArgs<Row> => ({
  rows: [row],
  rowModel,
  visibleColumns: columns,
  columns,
  readOnly: false,
  canEditCell: undefined,
  validateRow: undefined,
  localeTexts: DEFAULT_GRID_LOCALE_TEXT,
  titleKey: undefined,
  valueKey: undefined,
  fields: undefined,
  ...extra,
});
const shown: CardFormLocation<Row> = { status: 'shown', rowKey: 1, viewIndex: 0, sourceIndex: 0, row };
const column = (key: string) => columns.find((entry) => entry.key === key) as GridColumn<Row>;
const withOps = (values: Record<string, unknown>, extra: Partial<CardFormState<Row>> = {}): CardFormState<Row> => ({
  ...createCardFormState<Row>(1),
  ops: new Map<string, RowDraftOp<Row>>(
    Object.entries(values).map(([key, value]) => [columnOpId(key), { kind: 'column', column: column(key), value }]),
  ),
  ...extra,
});
const fieldsOf = (state: CardFormState<Row>, args = makeArgs(), location = shown) => {
  const view = resolveCardFormView(state, location, args);
  return { view, field: (key: string) => view.groups.flatMap((group) => group.fields).find((entry) => entry.key === key)! };
};

describe('欄のまとまり', () => {
  it('書かなければ見えている列を 1 つに。書いたら見出しごと(無い列・二度目の列・空のまとまりは飛ばす)', () => {
    const plain = resolveCardFieldColumns(columns, undefined);
    expect(plain).toHaveLength(1);
    expect(plain[0].columns).toHaveLength(columns.length - 1);
    const grouped = resolveCardFieldColumns(columns, [
      { title: '基本', columns: ['name', 'nope', 'qty'] },
      { columns: ['nope'] },
      { columns: ['name', 'memo'] },
    ]);
    expect(grouped.map((group) => [group.title, group.columns.map((entry) => entry.column.key)])).toEqual([
      ['基本', ['name', 'qty']],
      [undefined, ['memo']],
    ]);
    expect(grouped[0].columns[0].colIndex).toBe(1);
  });
});

describe('欄の形', () => {
  it('エディタの種類で決まる', () => {
    const { view, field } = fieldsOf(createCardFormState<Row>(1));
    expect(Object.fromEntries(view.groups[0].fields.map((entry) => [entry.key, entry.kind]))).toEqual({
      name: 'text',
      qty: 'text',
      price: 'text',
      kind: 'select',
      tags: 'picker',
      done: 'switch',
      due: 'text',
      at: 'text',
      memo: 'multiline',
      total: 'readonly',
    });
    expect(field('qty')).toMatchObject({ inputType: 'text', inputMode: 'numeric', text: '3' });
    // 負の数を打つ列は、「-」のある文字のキーボードのまま。
    expect(field('price').inputMode).toBeUndefined();
    expect(field('due')).toMatchObject({ inputType: 'date', text: '2026-12-26' });
    // 標準の欄の刻みは秒。
    expect(field('at')).toMatchObject({ inputType: 'time', step: 900 });
    expect(field('kind')).toMatchObject({ selectedIndex: 1, display: 'b' });
    expect(field('done').checked).toBe(true);
    expect(view).toMatchObject({ title: 'ねじ', changedCount: 0, canSave: true, rowErrors: [] });
  });

  it('readOnly・canEditCell・無くなった行は書けない', () => {
    expect(fieldsOf(createCardFormState<Row>(1), makeArgs({ readOnly: true })).view).toMatchObject({ canSave: false });
    expect(fieldsOf(createCardFormState<Row>(1), makeArgs({ readOnly: true })).field('name').kind).toBe('readonly');
    const seen: unknown[] = [];
    const { field } = fieldsOf(
      createCardFormState<Row>(1),
      makeArgs({
        canEditCell: (rowIndex, colIndex, target, col, ctx) => {
          seen.push([rowIndex, colIndex, target === row, col.key, ctx.rowKey]);
          return col.key !== 'name';
        },
      }),
    );
    expect(field('name').kind).toBe('readonly');
    expect(field('qty').kind).toBe('text');
    expect(seen).toContainEqual([0, 1, true, 'name', 1]);
    const gone = fieldsOf(createCardFormState<Row>(1), makeArgs(), { ...shown, status: 'gone', viewIndex: -1, sourceIndex: -1 });
    expect(gone.view.canSave).toBe(false);
    expect(gone.field('name').kind).toBe('readonly');
  });

  it('候補を選ぶ欄のボタンは、選んだ候補の名前。valueFormatter があればその文字', () => {
    const picker = (extra: Partial<GridColumn<Row>>) => {
      const search: GridColumn<Row> = { ...column('kind'), editor: { type: 'select', search: true, options: [{ value: 'b', label: 'B 品' }] }, ...extra };
      return fieldsOf(createCardFormState<Row>(1), makeArgs({ visibleColumns: [search] })).field('kind');
    };
    expect(picker({})).toMatchObject({ kind: 'picker', display: 'B 品' });
    expect(picker({ valueFormatter: ({ value }) => `区分 ${String(value)}` }).display).toBe('区分 b');
    // 候補に無い値はそのまま。
    expect(picker({ editor: { type: 'select', search: true, options: [] } }).display).toBe('b');
  });

  it('値がオブジェクトの列は、文字から戻す決まりが無ければ書けない(文字で上書きしない)', () => {
    const person = { id: 7, name: '佐藤' };
    const at = { ...shown, row: { ...row, memo: person as unknown as string } };
    const memo = (extra: Partial<GridColumn<Row>>) => [{ ...column('memo'), valueFormatter: () => '佐藤', ...extra }];
    const kindOf = (visibleColumns: GridColumn<Row>[]) =>
      fieldsOf(createCardFormState(1), makeArgs({ visibleColumns, columns: visibleColumns }), at).field('memo').kind;
    expect(kindOf(memo({}))).toBe('readonly');
    expect(kindOf(memo({ parseClipboardValue: (text) => text }))).toBe('multiline');
    expect(kindOf(memo({ setValue: (target) => target }))).toBe('multiline');
  });

  it('書けない欄の文字は、入 / 切を言葉で、空を「—」で見せる', () => {
    const texts = DEFAULT_CARD_FORM_LOCALE_TEXT;
    const { field } = fieldsOf(createCardFormState<Row>(1));
    expect(resolveCardFieldDisplay(field('done'), texts)).toBe('はい');
    expect(resolveCardFieldDisplay({ ...field('done'), checked: false }, texts)).toBe('いいえ');
    expect(resolveCardFieldDisplay(field('memo'), texts)).toBe('—');
    expect(resolveCardFieldDisplay(field('name'), texts)).toBe('ねじ');
  });
});

describe('下書きと検査', () => {
  it('直した欄を重ねた行で、計算の列と題名を見せる', () => {
    const { view, field } = fieldsOf(withOps({ name: 'ボルト', qty: 5 }));
    expect(view).toMatchObject({ title: 'ボルト', changedCount: 2 });
    expect(field('total').display).toBe('50');
    expect(field('qty').changed).toBe(true);
    expect(field('memo').changed).toBe(false);
    expect(row.name).toBe('ねじ');
  });

  it("'reject' に通らない値は下書きに重ねず、文は離れてから出す", () => {
    const typing = fieldsOf(withOps({ name: '' }, { texts: new Map([['name', '']]) }));
    expect(typing.view.draft.name).toBe('ねじ');
    expect(typing.field('name')).toMatchObject({ text: '', error: null, changed: true });
    const left = fieldsOf(withOps({ name: '' }, { touched: new Set(['name']) }));
    expect(left.field('name').error).toBe('品名は必須です');
  });

  it("'mark' の検査は印の文だけ(保存は止めない)", () => {
    const { view, field } = fieldsOf(withOps({ qty: -1 }, { touched: new Set(['qty']) }));
    expect(field('qty').error).toBeNull();
    expect(field('qty').mark).toEqual(expect.any(String));
    expect(view.draft.qty).toBe(-1);
    expect(resolveCardErrors(resolveCardDraft(row, withOps({ qty: -1 }).ops, DEFAULT_GRID_LOCALE_TEXT), undefined)).toBeNull();
  });

  it('validateRow の文は保存しようとした後に。画面に無い列の文は行の文に', () => {
    const args = makeArgs({
      validateRow: (target: Row) => ({ qty: Number(target.qty) > 10 ? '10 まで' : undefined, hidden: '隠れた列の文' }),
      fields: [{ columns: ['name', 'qty'] }],
    });
    const before = fieldsOf(withOps({ qty: 11 }), args);
    expect(before.view.rowErrors).toEqual([]);
    expect(before.field('qty').error).toBeNull();
    const after = fieldsOf(withOps({ qty: 11 }, { validated: true }), args);
    expect(after.field('qty').error).toBe('10 まで');
    expect(after.view.rowErrors).toEqual(['隠れた列の文']);
  });
});

describe('画面の案内', () => {
  const texts = { ...DEFAULT_GRID_LOCALE_TEXT, ...DEFAULT_CARD_FORM_LOCALE_TEXT };
  it('待っている・取り消した・戻した・失敗したで文と強さが違う', () => {
    expect(resolveCardNotice(null, texts)).toBeNull();
    expect(resolveCardNotice('waiting', texts)).toEqual({ text: texts.cardSaveWaiting, error: false });
    expect(resolveCardNotice('canceled', texts)).toEqual({ text: texts.editCanceledWhileLoading, error: false });
    expect(resolveCardNotice({ reverted: '数量 / 差額' }, texts)?.text).toBe('書けなくなった欄を元の値に戻しました: 数量 / 差額');
    expect(resolveCardNotice({ failed: 'ねじ' }, texts)?.error).toBe(true);
  });
});

describe('画面の下のボタン', () => {
  const texts = resolveCardFormLocaleText(DEFAULT_GRID_LOCALE_TEXT);
  const neighbor = { rowKey: 2 };
  it.each([
    [{ changedCount: 0, canSave: true, previous: null, next: neighbor }, '次へ', { to: 'next' }, false, false],
    [{ changedCount: 1, canSave: true, previous: neighbor, next: neighbor }, '保存して次へ', { to: 'next' }, true, true],
    [{ changedCount: 1, canSave: true, previous: neighbor, next: null }, '保存して一覧へ', { to: 'list' }, true, true],
    [{ changedCount: 0, canSave: true, previous: 'loading', next: null }, '一覧へ', { to: 'list' }, false, false],
    [{ changedCount: 0, canSave: true, previous: null, next: 'loading' }, '次へ', null, false, false],
    // 次の行を読み込んでいる間も、直した欄があれば押せる(読み込みを待って保存する)。
    [{ changedCount: 1, canSave: true, previous: null, next: 'loading' }, '保存して次へ', { to: 'next' }, true, false],
    // 保存できない行(無くなった・読み取り専用)では「保存して」と言わない。
    [{ changedCount: 1, canSave: false, previous: null, next: neighbor }, '次へ', { to: 'next' }, false, false],
  ])('%j → %s', (view, label, move, save, canGoPrevious) => {
    expect(resolveCardFormActions(view, null, texts)).toEqual({ main: { label, move, save }, canGoPrevious, askSave: null });
  });

  it('離れる前の確かめのボタンは行き先の言葉で。保存できない行では出さない', () => {
    const view = { changedCount: 1, canSave: true, previous: neighbor, next: neighbor };
    const ask = (to: 'previous' | 'next' | 'list') => resolveCardFormActions(view, { to }, texts).askSave;
    expect(resolveCardFormActions(view, { to: 'row', rowKey: 1 }, texts).askSave).toBe(texts.cardSaveOpen);
    expect([ask('previous'), ask('next'), ask('list')]).toEqual(['保存して前へ', '保存して次へ', '保存して一覧へ']);
    expect(resolveCardFormActions({ ...view, canSave: false }, { to: 'list' }, texts).askSave).toBeNull();
  });
});