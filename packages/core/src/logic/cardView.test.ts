// 追加(2.10.0 / カード表示 view="cards"): 一覧のカードに並べるもの・カードの間のキー(logic/cardView)のテストです。
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { GridColumn, GridGroupRow, GridRowKey, GridTreeRow, RowModel } from '../model/gridTypes.unbound';
import { DEFAULT_CARD_HEIGHT, resolveCardHeight } from './cardHeight';
import { ROW_DRAG_HANDLE_COLUMN_KEY } from './rowReorder';
import {
  countUnsavedCardCells,
  handleCardKeyDown,
  resolveCardKey,
  resolveCardLayout,
  resolveCardOptionHeight,
  resolveCardText,
  warnUnknownCardKeys,
  type CardKeyArgs,
} from './cardView';

type Row = { id: number; name: string; code: string; qty: number; memo: string };
const columns: GridColumn<Row>[] = [
  { key: ROW_DRAG_HANDLE_COLUMN_KEY, title: '', width: 28 },
  { key: 'name', title: '品名', width: 100 },
  { key: 'code', title: '品番', width: 100 },
  { key: 'qty', title: '数量', width: 100, valueFormatter: ({ value }) => `${String(value)} 個` },
  { key: 'memo', title: 'メモ', width: 100 },
];
const row: Row = { id: 1, name: 'ねじ', code: 'N-1', qty: 3, memo: '' };
const keys = (layout: ReturnType<typeof resolveCardLayout<Row>>) => ({
  title: layout.title?.column.key,
  subtitle: layout.subtitle.map((entry) => entry.column.key),
  value: layout.value?.column.key,
  details: layout.details.map((entry) => entry.column.key),
});

describe('resolveCardLayout', () => {
  it('何も書かなければ、先頭のデータ列を題名、次の 2 列をその下に(合成の列は数えない)', () => {
    const layout = resolveCardLayout(columns, {});
    expect(keys(layout)).toEqual({ title: 'name', subtitle: ['code', 'qty'], value: undefined, details: [] });
    // 列の番号は、見えている列(合成の列も含む)の番号です。
    expect(layout.title?.colIndex).toBe(1);
  });

  it('書いた列は、おまかせの題名と副題から除く', () => {
    expect(keys(resolveCardLayout(columns, { value: 'name', details: ['qty'] }))).toEqual({
      title: 'code',
      subtitle: ['memo'],
      value: 'name',
      details: ['qty'],
    });
  });

  it('無い列・見えていない列のキーは飛ばす。題名が無ければ先頭の列', () => {
    expect(keys(resolveCardLayout(columns, { title: 'nope', subtitle: ['nope', 'memo'], value: 'nope', details: ['nope'] }))).toEqual({
      title: 'name',
      subtitle: ['memo'],
      value: undefined,
      details: [],
    });
    // 1 つだけなら文字列でも書ける(実アプリの点検 CA3-9)。
    expect(keys(resolveCardLayout(columns, { subtitle: 'memo', details: 'qty' }))).toMatchObject({ subtitle: ['memo'], details: ['qty'] });
    // 空の配列は「出さない」。
    expect(keys(resolveCardLayout(columns, { subtitle: [] })).subtitle).toEqual([]);
  });

  it('列が 1 つだけ・列が無い表でも落ちない', () => {
    const one = columns.slice(1, 2);
    expect(keys(resolveCardLayout(one, { value: 'name' }))).toMatchObject({ title: 'name', value: 'name', subtitle: [] });
    expect(keys(resolveCardLayout<Row>([], {}))).toMatchObject({ title: undefined, subtitle: [] });
  });
});

describe('warnUnknownCardKeys(実アプリの点検 CA1-06)', () => {
  it('列定義に無い列だけを、開発時に列ごとに 1 回知らせる。列が届くまでは見ない', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const options = { title: 'titel', subtitle: 'code', value: 'qty', details: ['memo', 'memo2'], fields: [{ columns: ['name', 'nmae'] }] };
    warnUnknownCardKeys<Row>(options, []);
    expect(warn).not.toHaveBeenCalled();
    warnUnknownCardKeys<Row>(options, columns);
    warnUnknownCardKeys<Row>({ ...options }, columns);
    expect(warn.mock.calls.map(([text]) => /`([^`]+)` があります/.exec(String(text))?.[1])).toEqual(['titel', 'memo2', 'nmae']);
    warn.mockClear();
    vi.stubEnv('NODE_ENV', 'production');
    warnUnknownCardKeys<Row>({ title: 'other' }, columns);
    expect(warn).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
    warn.mockRestore();
  });
});

describe('カードの文字と大きさ', () => {
  it('列の文字は表のセルと同じ(valueFormatter)。ツリーの親は集計値', () => {
    const { byKey } = resolveCardLayout(columns, {});
    expect(resolveCardText(byKey.get('qty'), row, undefined, '、')).toBe('3 個');
    expect(resolveCardText(undefined, row, undefined, '、')).toBe('');
    const treeRow = { aggregates: { qty: 12 } } as unknown as GridTreeRow;
    expect(resolveCardText(byKey.get('qty'), row, treeRow, '、')).toBe('12 個');
    expect(resolveCardText(byKey.get('name'), row, treeRow, '、')).toBe('ねじ');
  });

  it('カードの高さは 44px 以上の整数、書かなければ 76px。候補の行は 48px 以上', () => {
    expect([undefined, Number.NaN, 20, 90.4].map(resolveCardHeight)).toEqual([DEFAULT_CARD_HEIGHT, DEFAULT_CARD_HEIGHT, 44, 90]);
    expect([undefined, 40, 60].map(resolveCardOptionHeight)).toEqual([48, 48, 60]);
  });

  it('保存していないセルは、見えている列だけ数える', () => {
    const { byKey } = resolveCardLayout(columns, {});
    expect(countUnsavedCardCells(row, undefined, byKey)).toBe(0);
    const saved = new Map<string, unknown>([['qty', 1], ['name', 'ねじ'], ['hidden', 9]]);
    expect(countUnsavedCardCells(row, saved, byKey)).toBe(1);
  });
});

const key = (name: string, mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', boolean>> = {}, target: EventTarget | null = null) => ({
  key: name,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
  target,
  preventDefault: vi.fn(),
});

describe('resolveCardKey', () => {
  it.each([
    ['Enter', {}, 'open'],
    ['F2', {}, 'open'],
    [' ', {}, 'check'],
    ['ArrowDown', {}, 'pass'],
    ['PageUp', {}, 'pass'],
    ['Home', {}, 'pass'],
    ['Escape', {}, 'pass'],
    ['ArrowLeft', {}, 'ignore'],
    ['Delete', {}, 'ignore'],
    ['a', {}, 'ignore'],
    ['Tab', {}, 'ignore'],
    ['ArrowDown', { shiftKey: true }, 'ignore'],
    ['ArrowDown', { altKey: true }, 'ignore'],
    ['ArrowDown', { altKey: true, shiftKey: true }, 'treeOpen'],
    ['ArrowUp', { altKey: true, shiftKey: true }, 'treeClose'],
    ['z', { ctrlKey: true }, 'pass'],
    ['Z', { metaKey: true, shiftKey: true }, 'pass'],
    ['y', { ctrlKey: true }, 'pass'],
    ['f', { metaKey: true }, 'pass'],
    ['End', { ctrlKey: true }, 'pass'],
    ['End', { ctrlKey: true, shiftKey: true }, 'ignore'],
    ['v', { ctrlKey: true }, 'ignore'],
    ['c', { ctrlKey: true }, 'ignore'],
    ['a', { ctrlKey: true }, 'ignore'],
    ['Enter', { ctrlKey: true }, 'ignore'],
  ] as const)('%j %j → %s', (name, mods, expected) => {
    expect(resolveCardKey(key(name, mods))).toBe(expected);
  });
});

describe('handleCardKeyDown', () => {
  const rows = [row, { ...row, id: 2 }, { ...row, id: 3 }];
  const model = (extra: Partial<RowModel<Row>> = {}): RowModel<Row> => ({
    getRow: (i) => rows[i] as Row,
    getRowCount: () => rows.length,
    getSourceIndex: (i) => i,
    getRowKey: (i) => rows[i]?.id ?? i,
    ...extra,
  });
  const args = (extra: Partial<Omit<CardKeyArgs<Row>, 'openCard'>> = {}) => ({
    rowModel: model(),
    openCard: vi.fn<(rowKey: GridRowKey) => void>(),
    toggleChecked: undefined as ((rowIndex: number) => void) | undefined,
    setTreeRowOpen: undefined as ((rowKey: GridRowKey, open: boolean) => void) | undefined,
    ...extra,
  });

  it('Enter / F2 / Space は開く。行選択のある表の Space はチェック', () => {
    const plain = args();
    for (const name of ['Enter', 'F2', ' ']) {
      const event = key(name);
      expect(handleCardKeyDown(event, 1, plain)).toBe(true);
      expect(event.preventDefault).toHaveBeenCalled();
    }
    expect(plain.openCard.mock.calls).toEqual([[2], [2], [2]]);
    const checks = args({ toggleChecked: vi.fn() });
    handleCardKeyDown(key(' '), 1, checks);
    expect(checks.toggleChecked).toHaveBeenCalledWith(1);
    expect(checks.openCard).not.toHaveBeenCalled();
  });

  it('移動のキーは表へ渡す。文字・貼り付けは何もせず止める(既定の動きは残す)', () => {
    const a = args();
    expect(handleCardKeyDown(key('ArrowDown'), 1, a)).toBe(false);
    const typed = key('a');
    expect(handleCardKeyDown(typed, 1, a)).toBe(true);
    expect(typed.preventDefault).not.toHaveBeenCalled();
    // アクティブなカードが無いとき。
    expect(handleCardKeyDown(key('Enter'), null, a)).toBe(true);
    expect(a.openCard).not.toHaveBeenCalled();
  });

  it('グループの見出しの Enter / Space は表(開閉)へ、F2 は何もしない', () => {
    const a = args({ rowModel: model({ getGroupRow: (i) => (i === 0 ? ({ groupKey: 'g' } as unknown as GridGroupRow) : undefined) }) });
    expect(handleCardKeyDown(key('Enter'), 0, a)).toBe(false);
    expect(handleCardKeyDown(key(' '), 0, a)).toBe(false);
    expect(handleCardKeyDown(key('F2'), 0, a)).toBe(true);
    expect(a.openCard).not.toHaveBeenCalled();
  });

  it('ラベル行・消えた行・まだ読み込んでいない行は開かない', () => {
    for (const extra of [
      { getLabelRow: (i: number) => (i === 1 ? row : undefined) },
      { getRemovedRow: (i: number) => (i === 1 ? row : undefined) },
      { getRow: () => undefined as unknown as Row },
    ]) {
      const a = args({ rowModel: model(extra as Partial<RowModel<Row>>) });
      expect(handleCardKeyDown(key('Enter'), 1, a)).toBe(true);
      expect(a.openCard).not.toHaveBeenCalled();
    }
  });

  it('Alt+Shift+↓ / ↑ は木の開閉。木の無い表では何もしない', () => {
    const tree = args({ setTreeRowOpen: vi.fn() });
    handleCardKeyDown(key('ArrowDown', { altKey: true, shiftKey: true }), 2, tree);
    handleCardKeyDown(key('ArrowUp', { altKey: true, shiftKey: true }), 2, tree);
    expect(vi.mocked(tree.setTreeRowOpen!).mock.calls).toEqual([[3, true], [3, false]]);
    expect(handleCardKeyDown(key('ArrowDown', { altKey: true, shiftKey: true }), 2, args())).toBe(true);
  });

  it('カードの中身のリンクや部品にあるキーは、中身へ渡す(移動のキーは表へ)', () => {
    document.body.innerHTML = '<div class="ssg-card-content"><a href="#x">x</a><span role="button">y</span><i>z</i></div>';
    for (const selector of ['a', 'span']) {
      const a = args();
      const event = key('Enter', {}, document.querySelector(selector));
      expect(handleCardKeyDown(event, 1, a)).toBe(true);
      expect(event.preventDefault).not.toHaveBeenCalled();
      expect(a.openCard).not.toHaveBeenCalled();
      expect(handleCardKeyDown(key('ArrowDown', {}, document.querySelector(selector)), 1, a)).toBe(false);
    }
    const a = args();
    handleCardKeyDown(key('Enter', {}, document.querySelector('i')), 1, a);
    expect(a.openCard).toHaveBeenCalledWith(2);
    document.body.innerHTML = '';
  });
});