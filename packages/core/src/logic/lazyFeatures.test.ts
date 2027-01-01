import { describe, expect, it, vi } from 'vitest';
import { createGridApi } from '../engine/gridApi';
import { featureSwap } from '../engine/featureSwap';
import {
  createLazyFeatureLoader,
  createLazyFeatureRequests,
  LAZY_FEATURE_METHODS,
  LAZY_FEATURE_NAMES,
  resolveLazyFeatureWait,
  resolveLazyPlaceholderRowCount,
  resolveNeededLazyFeatures,
  type LazyFeatureName,
  type LazyFeatureNeedProps,
} from './lazyFeatures';

const base: LazyFeatureNeedProps = { columns: [{}] };
// 書かなくても効く 9 つの機能と基本の部品 2 つ(下の「切った props があるときだけ読まない」で確かめる)は除いて比べる。
const DEFAULT_ON: readonly LazyFeatureName[] = [
  'excelShortcuts', 'multiRangeSelection', 'motionExtras', 'filtering', 'columnMenu', 'columnAutosize',
  'columnReorder', 'selectionAggregates', 'toolPanel', 'clipboard', 'cellEditor',
];
const needs = (props: Partial<LazyFeatureNeedProps>) =>
  resolveNeededLazyFeatures({ ...base, ...props }).filter((name) => !DEFAULT_ON.includes(name));

describe('resolveNeededLazyFeatures', () => {
  it('何も書かない表は後から読む機能を使わない', () => {
    expect(needs({})).toEqual([]);
    // false / null / 空の配列も使わない。
    expect(
      needs({
        find: false,
        scrollHint: false,
        totalRow: false,
        pinnedTopRows: [],
        pinnedBottomRows: null,
        columnGroups: [],
        rangeDecorations: [],
        newRow: false,
        pagination: false,
        trackChanges: false,
        enableContextMenu: false,
        autoHeight: false,
        imeDirectInput: false,
      }),
    ).toEqual([]);
  });

  it('props ごとに使う機能(LAZY_FEATURE_NAMES の順)', () => {
    expect(needs({ find: true })).toEqual(['find']);
    expect(needs({ find: { replace: true } })).toEqual(['find', 'findReplace']);
    expect(needs({ copyFormat: 'rich' })).toEqual(['richCopy']);
    expect(needs({ totalRow: { label: '計' }, pinnedBottomRows: [{}] })).toEqual(['totalRow', 'pinnedRows']);
    expect(needs({ columnGroups: [{}] })).toEqual(['columnGroups']);
    expect(needs({ headerFilters: true })).toEqual(['headerFilters']);
    // 列フィルターを止めた表でも読む(欄は出さないが、開発時の注意は機能の部品が出す)。
    expect(needs({ headerFilters: true, enableColumnFilter: false })).toEqual(['headerFilters']);
    expect(needs({ trackChanges: true })).toEqual(['changeTracking']);
    expect(needs({ trackChanges: { baseline: [] } })).toEqual(['changeTracking', 'diffView']);
    expect(needs({ onChangesChange: () => {} })).toEqual(['changeTracking']);
    expect(needs({ pagination: { pageSize: 20 }, newRow: true })).toEqual(['newRow', 'pagination']);
    expect(needs({ validateRow: () => null })).toEqual(['rowEdit']);
    expect(needs({ editMode: 'row' })).toEqual(['rowEdit']);
    expect(needs({ enableAdvancedFilter: true })).toEqual(['advancedFilter']);
    expect(needs({ printShortcut: true })).toEqual(['print']);
    // 標準の項目もメニューの窓は contextMenu。
    expect(needs({ enableContextMenu: 'standard' })).toEqual(['standardContextMenu', 'contextMenu']);
    // 自分の項目の表は、getContextMenuItems が標準の項目の名前を返せるので読む。
    expect(needs({ enableContextMenu: true })).toEqual(['contextMenu']);
    expect(needs({ enableContextMenu: true, getContextMenuItems: () => [] })).toEqual(['standardContextMenu', 'contextMenu']);
    // タッチ操作: 長押しのメニューの開閉は contextMenu、切り取り・コピー・貼り付け・消すの中身は標準の項目。
    expect(needs({ touch: true })).toEqual(['standardContextMenu', 'touch', 'contextMenu']);
    expect(needs({ touch: false })).toEqual([]);
    expect(needs({ onCellNotesChange: () => {} })).toEqual(['cellNotes']);
    expect(needs({ autoHeight: true, getRowHeight: () => 40 })).toEqual(['autoHeight', 'rowHeights']);
    expect(needs({ labelRow: {} })).toEqual(['labelRow']);
    expect(needs({ treeData: {} })).toEqual(['treeData']);
    // 段 4: フックの 4 つの機能。
    expect(needs({ fillHandle: true })).toEqual(['fillHandle']);
    expect(needs({ fillHandle: { direction: 'y' } })).toEqual(['fillHandle']);
    expect(needs({ enableRowDrag: true })).toEqual(['rowDrag']);
    expect(needs({ enableRowDrag: false, fillHandle: false })).toEqual([]);
    expect(needs({ dataSource: {} })).toEqual(['serverSide']);
    expect(needs({ dataSource: null })).toEqual([]);
  });

  it('列の指定で使う機能', () => {
    expect(needs({ columns: [{ spanRows: true }] })).toEqual(['cellSpan']);
    expect(needs({ columns: [{ colSpan: () => 2 }] })).toEqual(['cellSpan']);
    expect(needs({ columns: [{ conditionalFormat: { dataBar: {} } }] })).toEqual(['conditionalFormat']);
    expect(needs({ columns: [{ editor: { type: 'select', options: [], search: true } }] })).toEqual(['selectSearch']);
    expect(needs({ columns: [{ editor: { type: 'select', options: [], multiple: true } }] })).toEqual(['multiSelect']);
    // date の既定はカレンダー(picker: 'native' だけブラウザの入力欄)。
    expect(needs({ columns: [{ editor: { type: 'date' } }] })).toEqual(['dateTimeEditors']);
    expect(needs({ columns: [{ editor: { type: 'date', picker: 'native' } }] })).toEqual([]);
    expect(needs({ columns: [{ editor: { type: 'time' } }] })).toEqual(['dateTimeEditors']);
    // 行ごとのエディタの列はどのエディタにもなりうる。
    expect(needs({ columns: [{ editorForRow: () => undefined }] })).toEqual(['selectSearch', 'dateTimeEditors', 'multiSelect']);
    // rowGroup を書いた列(false を含む)があれば列メニューのグループ化を使う。serverSide では効かない。
    expect(needs({ columns: [{ rowGroup: false }] })).toEqual(['grouping']);
    expect(needs({ columns: [{ rowGroup: true }], dataSource: {} })).toEqual(['serverSide']);
  });

  it('名前の表に重なりが無い', () => {
    expect(new Set(LAZY_FEATURE_NAMES).size).toBe(LAZY_FEATURE_NAMES.length);
  });
});

describe('createLazyFeatureLoader', () => {
  it('読み込んだ機能をスナップショットに入れて知らせ、重ねて読まない', async () => {
    const loadA = vi.fn(() => Promise.resolve('A'));
    const loadB = vi.fn(() => Promise.resolve('B'));
    const loader = createLazyFeatureLoader<'a' | 'b', string>({ a: loadA, b: loadB });
    const listener = vi.fn();
    loader.subscribe(listener);
    const empty = loader.getSnapshot();
    expect(empty).toEqual({});
    await Promise.all([loader.load(['a']), loader.load(['a', 'b'])]);
    expect(loadA).toHaveBeenCalledTimes(1);
    expect(loadB).toHaveBeenCalledTimes(1);
    expect(loader.getSnapshot()).toEqual({ a: 'A', b: 'B' });
    expect(loader.getSnapshot()).not.toBe(empty);
    expect(listener).toHaveBeenCalledTimes(2);
    const snapshot = loader.getSnapshot();
    await loader.load(['a', 'b']);
    expect(loader.getSnapshot()).toBe(snapshot);
    expect(loadA).toHaveBeenCalledTimes(1);
  });

  it('失敗したら reject し、読めたものは入る。次の load で読み直す', async () => {
    let fail = true;
    const loader = createLazyFeatureLoader<'a' | 'b', string>({
      a: () => (fail ? Promise.reject(new Error('チャンク')) : Promise.resolve('A')),
      b: () => Promise.resolve('B'),
    }, 0);
    await expect(loader.load(['a', 'b'])).rejects.toThrow('チャンク');
    expect(loader.getSnapshot()).toEqual({ b: 'B' });
    fail = false;
    await loader.load(['a']);
    expect(loader.getSnapshot()).toEqual({ a: 'A', b: 'B' });
  });
});

// 追加(2.8.0 / 2.1〜2.7 の総点検 L1-02・L1-06・L2-04): 待ち方・自動の読み直し・骨組みの行の数。
describe('待ち方と読み直し', () => {
  it('失敗した機能は少し待って 1 回だけ読み直す', async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('切れた')).mockResolvedValue('A');
    const loader = createLazyFeatureLoader<'a', string>({ a: load }, 0);
    await loader.load(['a']);
    expect(loader.getSnapshot()).toEqual({ a: 'A' });
    expect(load).toHaveBeenCalledTimes(2);
    const failing = vi.fn(() => Promise.reject(new Error('無い')));
    await expect(createLazyFeatureLoader<'a', string>({ a: failing }, 0).load(['a'])).rejects.toThrow('無い');
    expect(failing).toHaveBeenCalledTimes(2);
  });

  it('最初の描画に関係しない機能だけなら待たず、エディタの機能の間だけ編集を始めさせない', () => {
    const wait = (names: LazyFeatureName[], props: Partial<LazyFeatureNeedProps> = {}) =>
      Object.entries(resolveLazyFeatureWait(names, { columns: [], ...props }))
        .filter(([, value]) => value)
        .map(([key]) => key);
    expect(wait([])).toEqual([]);
    expect(wait(['find', 'fillHandle', 'contextMenu', 'standardContextMenu', 'touch', 'print'])).toEqual(['findPending']);
    expect(wait(['find', 'dateTimeEditors'])).toEqual(['findPending']);
    expect(wait(['findReplace'])).toEqual(['findPending']);
    expect(wait(['selectSearch', 'totalRow'])).toEqual(['blocked']);
    expect(wait(['multiSelect'])).toEqual(['blocked']);
    // 追加(2026-12-28): 書かなくても効く 9 つの機能は待たない。最初の描画に出る使い方のときだけ待つ。
    expect(
      wait(['excelShortcuts', 'motionExtras', 'columnMenu', 'columnReorder', 'selectionAggregates', 'toolPanel', 'columnAutosize']),
    ).toEqual([]);
    expect(wait(['multiRangeSelection'])).toEqual(['rangesPending']);
    // 追加(2027-01-01): 基本の部品も待たない。届く前の編集の開始は止めずに控える。
    expect(wait(['clipboard', 'cellEditor'])).toEqual([]);
    expect(wait(['columnAutosize'], { autoSizeColumns: 'onDataLoaded' })).toEqual(['blocked']);
    const empty = { filters: { globalText: '', columnFilters: {}, advancedFilter: null } };
    expect(wait(['filtering'], { initialState: empty })).toEqual(['filterPending']);
    for (const props of [
      { initialState: { filters: { globalText: 'a' } } },
      { initialState: { filters: { columnFilters: { name: { kind: 'text' } } } } },
      { initialState: { filters: { advancedFilter: { join: 'and', items: [] } } } },
      { headerFilters: true },
      { showFilterChipBar: true },
    ]) {
      expect(wait(['filtering'], props)).toEqual(['blocked', 'filterPending']);
    }
  });

  it('書かなくても効く 9 つの機能と基本の部品は、切った props があるときだけ読まない', () => {
    const dropped = (props: Partial<LazyFeatureNeedProps>) => {
      const needed = resolveNeededLazyFeatures({ columns: [], onColumnsChange: () => {}, ...props });
      return DEFAULT_ON.filter((name) => !needed.includes(name));
    };
    expect(dropped({})).toEqual([]);
    expect(dropped({ readOnly: true })).toEqual(['cellEditor']);
    expect(dropped({ readOnly: false })).toEqual([]);
    expect(dropped({ onColumnsChange: undefined })).toEqual(['columnReorder']);
    expect(dropped({ excelShortcuts: false })).toEqual(['excelShortcuts']);
    expect(dropped({ multiRangeSelection: false })).toEqual(['multiRangeSelection']);
    expect(dropped({ enableRangeSelection: false })).toEqual(['multiRangeSelection']);
    expect(dropped({ enableColumnFilter: false })).toEqual([]);
    expect(dropped({ enableColumnFilter: false, enableGlobalFilter: false })).toEqual(['filtering']);
    expect(dropped({ enableColumnMenu: false })).toEqual(['columnMenu']);
    expect(dropped({ enableColumnMenu: false, enableColumnResize: false })).toEqual(['columnMenu', 'columnAutosize']);
    expect(dropped({ enableColumnMenu: false, enableColumnResize: false, columns: [{ resizable: true }] })).toEqual(['columnMenu']);
    expect(dropped({ enableColumnMenu: false, enableColumnFilter: false, enableSorting: false })).toEqual(['columnMenu', 'toolPanel']);
    expect(dropped({ showSelectionAggregates: false })).toEqual(['selectionAggregates']);
    expect(dropped({ showBottomBar: false })).toEqual(['selectionAggregates']);
    expect(dropped({ showBottomBar: false, renderTopBar: () => null })).toEqual([]);
    expect(dropped({ showCopyRange: false })).toEqual(['motionExtras']);
    expect(dropped({ showCopyRange: false, hoverHighlight: 'cross' })).toEqual([]);
    expect(dropped({ showCopyRange: false, highlightChanges: true })).toEqual([]);
  });

  it('骨組みの行の数は、出す行の数(ページ送りならページの大きさまで)。分からないときは undefined', () => {
    const rows = Array.from({ length: 120 }, (_, id) => ({ id }));
    expect(resolveLazyPlaceholderRowCount({ rows })).toBe(120);
    expect(resolveLazyPlaceholderRowCount({ rows, pagination: true })).toBe(50);
    expect(resolveLazyPlaceholderRowCount({ rows, pagination: { pageSize: 20 } })).toBe(20);
    expect(resolveLazyPlaceholderRowCount({ rows: rows.slice(0, 3), pagination: true })).toBe(3);
    expect(resolveLazyPlaceholderRowCount({ rows: [] })).toBeUndefined();
    expect(resolveLazyPlaceholderRowCount({ rows, dataSource: {} })).toBeUndefined();
  });
});

// 追加(段 9 / D3-02): 読む前に呼ばれたメソッドを知らせる表と、それを使うハンドル(engine/featureSwap の guardHandle)。
describe('LAZY_FEATURE_METHODS と guardHandle', () => {
  it('表のメソッドはどれもハンドルにあり、機能は後から読む機能の名前', () => {
    const handle = createGridApi<object>().handle as unknown as Record<string, unknown>;
    for (const [feature, methods] of Object.entries(LAZY_FEATURE_METHODS)) {
      expect(LAZY_FEATURE_NAMES).toContain(feature);
      for (const method of methods ?? []) {
        expect(typeof handle[method], method).toBe('function');
      }
    }
  });

  it('機能を読む前に呼んだら 1 つのメソッドにつき 1 回知らせ、読んだ後は知らせない。結果はそのまま返す', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const parts: Record<string, unknown> = {};
    const openFind = vi.fn();
    const getPageInfo = vi.fn(() => null);
    const scrollToTop = vi.fn();
    const handle = { openFind, getPageInfo, scrollToTop };
    const guarded = featureSwap.guardHandle(handle, parts, () => undefined).handle;
    guarded.openFind();
    guarded.openFind();
    expect(guarded.getPageInfo()).toBeNull();
    guarded.scrollToTop();
    expect(guarded.scrollToTop).toBe(scrollToTop);
    expect(openFind).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(String(warn.mock.calls[0]?.[0])).toContain("preloadGridFeatures(['find'])");
    warn.mockClear();
    parts.find = {};
    guarded.openFind();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  // 追加(2.8.0): 検索は待たずに表を描くので、読んでいる間の openFind() が黙って消えないようにする。
  it('検索を読んでいる間の openFind() は最後の 1 回を控え、使えるようになったら開く。closeFind() で取り消す', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const parts: Record<string, unknown> = {};
    const find = { enabled: false, pending: true };
    const openFind = vi.fn();
    const closeFind = vi.fn();
    const { handle, flush } = featureSwap.guardHandle({ openFind, closeFind }, parts, () => find);
    const settle = async () => {
      flush();
      await Promise.resolve();
    };
    handle.openFind('a');
    handle.openFind({ query: 'b', replace: true });
    await settle();
    expect(openFind).not.toHaveBeenCalled();
    // 検索だけが先に届いても、置換が届くまで待つ。
    parts.find = {};
    find.enabled = true;
    await settle();
    expect(openFind).not.toHaveBeenCalled();
    find.pending = false;
    await settle();
    await settle();
    expect(openFind.mock.calls).toEqual([[{ query: 'b', replace: true }]]);
    // 取り消し。
    find.pending = true;
    handle.openFind('c');
    handle.closeFind();
    find.pending = false;
    await settle();
    expect(openFind).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  // 追加(2026-12-28): 複数の範囲を読んでいる間の selectRanges は、最後の範囲を選んでおき、届いたら全部を選び直す。
  it('届く前の selectRanges は届いた後に全部を選ぶ。その間に選択が変わっていたら何もしない', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    let selected: readonly unknown[] = [];
    let pending = true;
    const selectRanges = vi.fn<(ranges: readonly unknown[], options?: unknown) => void>((ranges) => {
      selected = ranges;
    });
    const target = { selectRanges, getSelectionRanges: () => selected };
    const { handle, flush } = featureSwap.guardHandle(target, {}, () => undefined, () => ({ rangesPending: pending }));
    const settle = async () => {
      flush();
      await Promise.resolve();
    };
    handle.selectRanges(['a', 'b'], { scroll: true });
    expect(selected).toEqual(['b']);
    await settle();
    expect(selected).toEqual(['b']);
    pending = false;
    await settle();
    expect(selected).toEqual(['a', 'b']);
    expect(selectRanges).toHaveBeenLastCalledWith(['a', 'b'], { scroll: true });
    pending = true;
    handle.selectRanges(['a', 'b']);
    selected = ['c'];
    pending = false;
    await settle();
    expect(selected).toEqual(['c']);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  // 追加(2.2.0 の実アプリの点検 D4-04): メモを使わない表では getCellNotes / setCellNotes の [] / 何もしないが正しい答え。
  it('getCellNotes / setCellNotes はメモの機能を読む前でも知らせない(openCellNote は知らせる)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const handle = { getCellNotes: vi.fn(() => []), setCellNotes: vi.fn(), openCellNote: vi.fn() };
    const guarded = featureSwap.guardHandle(handle, {}, () => undefined).handle;
    expect(guarded.getCellNotes()).toEqual([]);
    guarded.setCellNotes();
    expect(warn).not.toHaveBeenCalled();
    guarded.openCellNote();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("preloadGridFeatures(['cellNotes'])");
    warn.mockRestore();
  });
});

describe('createLazyFeatureRequests(総点検 V1-04)', () => {
  it('ほかの機能が届くたびに頼み直しても、失敗した機能は 1 回だけ読み、知らせも 1 回', async () => {
    const failing = vi.fn(() => Promise.reject(new Error('無い')));
    let resolveB: (part: string) => void = () => {};
    const loader = createLazyFeatureLoader<'a' | 'b' | 'c', string>(
      { a: failing, b: () => new Promise((resolve) => { resolveB = resolve; }), c: () => Promise.resolve('C') },
      0,
    );
    const requests = createLazyFeatureRequests(loader);
    const disconnect = requests.connect();
    const onLost = vi.fn();
    requests.request(['a', 'b', 'c'], onLost);
    // 届くたびに、残りの足りない機能で頼み直す(描き直し)。
    loader.subscribe(() => requests.request(['a', 'b'].filter((name) => !(name in loader.getSnapshot())) as ('a' | 'b')[], onLost));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(onLost).not.toHaveBeenCalled();
    resolveB('B');
    await vi.waitFor(() => expect(onLost).toHaveBeenCalledTimes(1));
    expect(onLost.mock.calls[0]?.[0]).toEqual(['a']);
    expect(failing).toHaveBeenCalledTimes(2);

    // 結果が出た後なら読み直せる。外した後は知らせない。
    requests.request(['a'], onLost);
    disconnect();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(failing).toHaveBeenCalledTimes(4);
    expect(onLost).toHaveBeenCalledTimes(1);
  });
});