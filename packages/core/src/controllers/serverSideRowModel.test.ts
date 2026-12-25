// 追加(非依存化 ③-12): serverSideRowModel コントローラのテストです(React 非依存で直接呼ぶ)。
//   hooks/useServerSideRowModel.test.ts(既存 30 件)が挙動の大半を固定しているため、こちらは
//   生成時の初期値・update による queryKey / refreshToken 検出・スナップショット通知・dispose を確認します。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServerSideRowModel } from './serverSideRowModel';
import type { ServerSideDataSource } from '../model/gridTypes.unbound';

type Row = { v: number };

const makeDataSource = (opts: { initialRowCount?: number; total?: number } = {}) => {
  const total = opts.total ?? 250;
  const getRows = vi.fn(
    async ({ startIndex, endIndex, signal }: { startIndex: number; endIndex: number; signal: AbortSignal }) => {
      await Promise.resolve();
      if (signal.aborted) {
        throw new Error('aborted');
      }
      const rows: Row[] = [];
      for (let i = startIndex; i < Math.min(endIndex, total); i += 1) rows.push({ v: i });
      return { rows, totalRowCount: total };
    },
  );
  const dataSource: ServerSideDataSource<Row> = {
    getRows,
    initialRowCount: opts.initialRowCount,
    blockSize: 100,
  };
  return { dataSource, getRows };
};

const flush = async () => {
  for (let i = 0; i < 4; i += 1) await Promise.resolve();
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('serverSideRowModel', () => {
  it('生成時は initialRowCount を反映し、初回 update(queryKey 初回)で件数未知なら block 0 を取得する', async () => {
    const { dataSource, getRows } = makeDataSource();
    const controller = createServerSideRowModel<Row>({
      dataSource,
      rowKeyGetter: (row) => row.v,
      query: { sort: [], filters: null, globalText: '' } as never,
      queryKey: 'q1',
    });
    expect(controller.getSnapshot().rowCount).toBe(0);
    expect(getRows).not.toHaveBeenCalled();
    const listener = vi.fn();
    controller.subscribe(listener);
    controller.update({ dataSource, rowKeyGetter: (row) => row.v, query: {} as never, queryKey: 'q1' });
    expect(getRows).toHaveBeenCalledTimes(1);
    await flush();
    const snapshot = controller.getSnapshot();
    expect(snapshot.rowCount).toBe(250);
    expect(snapshot.rowModel.getRow(3)).toEqual({ v: 3 });
    expect(controller.isRowLoaded(150)).toBe(false);
    expect(listener).toHaveBeenCalled();

    const known = createServerSideRowModel<Row>({
      dataSource: makeDataSource({ initialRowCount: 250 }).dataSource,
      rowKeyGetter: (row) => row.v,
      query: {} as never,
      queryKey: 'q1',
    });
    expect(known.getSnapshot().rowCount).toBe(250);
  });

  // 追加(audit C-1): StrictMode(生成 → update → dispose → 同じインスタンスへ再 update)で、
  //   initialRowCount 未指定でも abort された初回取得を取り直してグリッドが空のままにならない。
  it('dispose 後の再 update(StrictMode 相当)で abort された block 0 を取り直す', async () => {
    const { dataSource, getRows } = makeDataSource();
    const common = { dataSource, rowKeyGetter: (row: Row) => row.v, query: {} as never, queryKey: 'q1' };
    const controller = createServerSideRowModel<Row>(common);
    controller.update(common);
    expect(getRows).toHaveBeenCalledTimes(1);
    controller.dispose(); // 1 回目の取得は abort される
    controller.update(common); // 再接続(同じ queryKey)
    expect(getRows).toHaveBeenCalledTimes(2);
    await flush();
    expect(controller.getSnapshot().rowCount).toBe(250);
    expect(controller.getSnapshot().rowModel.getRow(0)).toEqual({ v: 0 });
    // 取得済み(件数既知・block 0 あり)なら再 update で取り直さない。
    controller.dispose();
    controller.update(common);
    expect(getRows).toHaveBeenCalledTimes(2);
  });

  // 追加(2.8.1 / 総点検 V1-06): 開いたメニューは前の行モデルから行のキーを読むので、取り直しの後も中身を変えない。
  it.each([undefined, 'keep' as const])('取り直しの前の行モデルは、前の行を読み続ける(refetch=%s)', async (refetch) => {
    let shift = 0;
    const dataSource: ServerSideDataSource<Row> = {
      blockSize: 100,
      getRows: async ({ startIndex, endIndex }) => ({
        rows: Array.from({ length: Math.min(endIndex, 50) - startIndex }, (_, index) => ({ v: startIndex + index + shift })),
        totalRowCount: 50,
      }),
    };
    const args = { dataSource, rowKeyGetter: (row: Row) => row.v, query: {} as never, queryKey: 'q', refetch };
    const controller = createServerSideRowModel<Row>(args);
    controller.update(args);
    await flush();
    const before = controller.getSnapshot().rowModel;
    expect(before.getRowKey(4)).toBe(4);
    shift = 1000;
    controller.refresh();
    controller.requestRange(0, 20);
    await vi.advanceTimersByTimeAsync(500);
    expect(controller.getSnapshot().rowModel.getRowKey(4)).toBe(1004);
    expect(before.getRowKey(4)).toBe(4);
    expect(before.getRow(4)).toEqual({ v: 4 });
    controller.dispose();
  });

  // 追加(2.7.1 / R3-04): 見えている範囲の外を、範囲を動かさずに読む口。
  it('isLoading.loadMore は見えていないブロックを読み、見えているブロックを残し、範囲が動いても止まらない', async () => {
    const { dataSource, getRows } = makeDataSource({ initialRowCount: 1000, total: 1000 });
    const args = { dataSource: { ...dataSource, maxCachedBlocks: 3 }, rowKeyGetter: (row: Row) => row.v, query: {} as never, queryKey: 'q' };
    const controller = createServerSideRowModel<Row>(args);
    controller.update(args);
    controller.requestRange(0, 20);
    await vi.advanceTimersByTimeAsync(500);
    expect(controller.isRowLoaded(0)).toBe(true);
    for (const from of [100, 300, 500, 700, 900]) {
      const done = controller.isLoading.loadMore?.(from);
      controller.requestRange(0, 21);
      await vi.advanceTimersByTimeAsync(500);
      expect(await done).toBe(true);
      expect(controller.isRowLoaded(from)).toBe(true);
      expect(controller.isRowLoaded(0)).toBe(true);
    }
    expect(getRows.mock.calls.every(([params]) => !params.signal.aborted)).toBe(true);
    // 取り直し・片付けでも、待っている人は解放される。
    const waiting = controller.isLoading.loadMore?.(100);
    controller.dispose();
    expect(await waiting).toBe(true);
    controller.update(args);
    controller.requestRange(0, 1000);
    await vi.advanceTimersByTimeAsync(500);
    expect(await controller.isLoading.loadMore?.(500)).toBe(false);
  });

  // 追加(監査 C-7): 失敗ブロックはスクロール(可視窓の変化)では再要求せず、retryFailedBlocks で取り直す。
  it('失敗ブロックはスクロールでは再要求せず onLoadError も 1 回だけ。retryFailedBlocks で取り直す', async () => {
    let fail = true;
    const getRows = vi.fn(async ({ startIndex, endIndex }: { startIndex: number; endIndex: number }) => {
      await Promise.resolve();
      if (fail) {
        throw new Error('boom');
      }
      const rows: Row[] = [];
      for (let i = startIndex; i < Math.min(endIndex, 250); i += 1) rows.push({ v: i });
      return { rows, totalRowCount: 250 };
    });
    const onLoadError = vi.fn();
    const dataSource: ServerSideDataSource<Row> = { getRows, initialRowCount: 250, blockSize: 100 };
    const common = { dataSource, rowKeyGetter: (row: Row) => row.v, query: {} as never, queryKey: 'q1', onLoadError };
    const controller = createServerSideRowModel<Row>(common);
    controller.update(common);
    controller.requestRange(0, 50);
    vi.runAllTimers();
    await flush();
    expect(getRows).toHaveBeenCalledTimes(1);
    expect(onLoadError).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().loadError).toEqual({ failedBlockCount: 1 });

    // 1 行ずつスクロールしても失敗ブロックは取り直さない
    controller.requestRange(1, 51);
    vi.runAllTimers();
    controller.requestRange(2, 52);
    vi.runAllTimers();
    await flush();
    expect(getRows).toHaveBeenCalledTimes(1);
    expect(onLoadError).toHaveBeenCalledTimes(1);

    // 明示再試行で取り直す
    fail = false;
    controller.retryFailedBlocks();
    await flush();
    expect(getRows).toHaveBeenCalledTimes(2);
    expect(controller.getSnapshot().loadError).toBeNull();
    expect(controller.isRowLoaded(10)).toBe(true);
  });

  // 追加(audit B-03): 末端の部分ブロックがキャッシュ済みのまま件数が増えても、伸びた後半の行を取り直す。
  it('件数が増えたら、旧件数の末端だった部分ブロックを次の可視窓の要求で取り直す', async () => {
    let total = 150;
    const getRows = vi.fn(async ({ startIndex, endIndex }: { startIndex: number; endIndex: number }) => {
      await Promise.resolve();
      const rows: Row[] = [];
      for (let i = startIndex; i < Math.min(endIndex, total); i += 1) rows.push({ v: i });
      return { rows, totalRowCount: total };
    });
    const dataSource: ServerSideDataSource<Row> = { getRows, initialRowCount: 150, blockSize: 100 };
    const common = { dataSource, rowKeyGetter: (row: Row) => row.v, query: {} as never, queryKey: 'q1' };
    const controller = createServerSideRowModel<Row>(common);
    controller.update(common);
    controller.requestRange(100, 150);
    vi.runAllTimers();
    await flush();
    expect(controller.isRowLoaded(149)).toBe(true);
    // サーバー側で件数が 200 に増え、block 0 の結果で件数が更新される。
    total = 200;
    controller.requestRange(0, 50);
    vi.runAllTimers();
    await flush();
    expect(controller.getSnapshot().rowCount).toBe(200);
    // 伸びた 150〜199 を見に行くと block 1 を取り直す(取り直すまでは 100〜149 は表示したまま)。
    controller.requestRange(150, 200);
    expect(controller.isRowLoaded(120)).toBe(true);
    vi.runAllTimers();
    await flush();
    expect(controller.isRowLoaded(160)).toBe(true);
    expect(controller.getSnapshot().rowModel.getRow(199)).toEqual({ v: 199 });
    const block1Calls = getRows.mock.calls.filter(([params]) => params.startIndex === 100).length;
    expect(block1Calls).toBe(2);
    // 取り直した後は、同じブロックをもう一度要求しない。
    controller.requestRange(150, 200);
    vi.runAllTimers();
    await flush();
    expect(getRows.mock.calls.filter(([params]) => params.startIndex === 100).length).toBe(2);
    controller.dispose();
  });

  // 追加(audit B-03): 件数が変わらない / 減るときは、部分ブロックを取り直さない(無限の再取得にならない)。
  it('サーバーが件数どおりの行を返さなくても、件数が増えない限り同じブロックを取り直さない', async () => {
    const getRows = vi.fn(async ({ startIndex }: { startIndex: number }) => {
      await Promise.resolve();
      // 件数 200 と言いつつ、block 1 は 30 行しか返さない(不整合なサーバー)。
      const count = startIndex === 100 ? 30 : 100;
      const rows: Row[] = Array.from({ length: count }, (_, i) => ({ v: startIndex + i }));
      return { rows, totalRowCount: 200 };
    });
    const dataSource: ServerSideDataSource<Row> = { getRows, initialRowCount: 200, blockSize: 100 };
    const common = { dataSource, rowKeyGetter: (row: Row) => row.v, query: {} as never, queryKey: 'q1' };
    const controller = createServerSideRowModel<Row>(common);
    controller.update(common);
    for (let i = 0; i < 3; i += 1) {
      controller.requestRange(100, 200);
      vi.runAllTimers();
      await flush();
    }
    expect(getRows.mock.calls.filter(([params]) => params.startIndex === 100).length).toBe(1);
    controller.dispose();
  });

  it('dispose 後の再 update は確立済みの可視レンジも取り直す', async () => {
    const { dataSource, getRows } = makeDataSource({ initialRowCount: 250 });
    const common = { dataSource, rowKeyGetter: (row: Row) => row.v, query: {} as never, queryKey: 'q1' };
    const controller = createServerSideRowModel<Row>(common);
    controller.update(common);
    controller.requestRange(120, 160); // block 1
    vi.runAllTimers();
    expect(getRows).toHaveBeenCalledTimes(1);
    controller.dispose(); // in-flight が abort される
    controller.update(common);
    expect(getRows).toHaveBeenCalledTimes(2);
    await flush();
    expect(controller.isRowLoaded(150)).toBe(true);
  });

  it('同じ queryKey の update では再取得せず、queryKey 変化と refreshToken 変化で取り直す。dispose で abort', async () => {
    const { dataSource, getRows } = makeDataSource({ initialRowCount: 250 });
    const base = { dataSource, rowKeyGetter: (row: Row) => row.v, query: {} as never, queryKey: 'q1', refreshToken: 1 };
    const controller = createServerSideRowModel<Row>(base);
    controller.update(base);
    controller.update(base);
    expect(getRows).not.toHaveBeenCalled();
    controller.update({ ...base, queryKey: 'q2' });
    expect(getRows).toHaveBeenCalledTimes(1);
    await flush();
    const before = controller.getSnapshot().rowModel;
    controller.update({ ...base, queryKey: 'q2', refreshToken: 2 });
    expect(getRows).toHaveBeenCalledTimes(2);
    expect(controller.getSnapshot().rowModel).not.toBe(before);

    controller.requestRange(150, 180);
    vi.advanceTimersByTime(200);
    expect(getRows).toHaveBeenCalledTimes(3);
    const lastSignal = getRows.mock.calls[2][0].signal as AbortSignal;
    controller.dispose();
    expect(lastSignal.aborted).toBe(true);
  });

  // 追加(motion-7 / M-9): 書き戻しのセル単位の状態通知(pending → ok / failed、refresh で cleared)。
  // 変更(dogfood DF-07): refresh の後に決着した書き込みも ok / failed を知らせます(取り直しは決着を待つ)。cleared は unmount のときだけ。
  it('applyCellEdits は onWriteStateChange に pending → ok / failed を rowKey × 変更列で通知し、refresh 後の決着も知らせ、dispose 後は cleared', async () => {
    const flush = async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    };
    const column = { key: 'v', title: 'v', width: 80 } as const;
    const makeWritable = (outcome: 'ok' | 'fail') => {
      const base = makeDataSource({ initialRowCount: 250 });
      const dataSource: ServerSideDataSource<Row> = {
        ...base.dataSource,
        updateRows: () => (outcome === 'ok' ? Promise.resolve() : Promise.reject(new Error('x'))),
      };
      return dataSource;
    };
    const events: Array<{ state: string; cells: unknown }> = [];
    const onWriteStateChange = (event: { state: string; cells: unknown }) => events.push(event);
    const okController = createServerSideRowModel<Row>({
      dataSource: makeWritable('ok'),
      rowKeyGetter: (row) => row.v,
      query: {} as never,
      queryKey: 'q1',
      onWriteStateChange,
    });
    okController.update({ dataSource: makeWritable('ok'), rowKeyGetter: (row) => row.v, query: {} as never, queryKey: 'q1', onWriteStateChange });
    okController.requestRange(0, 50);
    vi.runAllTimers();
    await flush();
    okController.applyCellEdits([{ viewIndex: 3, column, value: 99 }]);
    expect(events.map((e) => e.state)).toEqual(['pending']);
    expect(events[0].cells).toEqual([{ rowKey: 3, columnKeys: ['v'] }]);
    await flush();
    expect(events.map((e) => e.state)).toEqual(['pending', 'ok']);

    events.length = 0;
    const failController = createServerSideRowModel<Row>({
      dataSource: makeWritable('fail'),
      rowKeyGetter: (row) => row.v,
      query: {} as never,
      queryKey: 'q1',
      onWriteStateChange,
      onWriteError: () => {},
    });
    failController.update({ dataSource: makeWritable('fail'), rowKeyGetter: (row) => row.v, query: {} as never, queryKey: 'q1', onWriteStateChange, onWriteError: () => {} });
    failController.requestRange(0, 50);
    vi.runAllTimers();
    await flush();
    failController.applyCellEdits([{ viewIndex: 1, column, value: 5 }]);
    await flush();
    expect(events.map((e) => e.state)).toEqual(['pending', 'failed']);

    events.length = 0;
    failController.applyCellEdits([{ viewIndex: 2, column, value: 6 }]);
    failController.refresh();
    vi.runAllTimers();
    await flush();
    expect(events.map((e) => e.state)).toEqual(['pending', 'failed']);

    events.length = 0;
    failController.applyCellEdits([{ viewIndex: 2, column, value: 7 }]);
    failController.dispose();
    await flush();
    expect(events.map((e) => e.state)).toEqual(['pending', 'cleared']);
    okController.dispose();
  });

  it('件数が増えていく表では、読んだ行はそのままなので「行が替わった」と数えない(減ったときは数える)', async () => {
    let total = 250;
    const dataSource: ServerSideDataSource<Row> = {
      blockSize: 100,
      getRows: async ({ startIndex, endIndex }) => ({
        rows: Array.from({ length: Math.min(endIndex, total) - startIndex }, (_, index) => ({ v: startIndex + index })),
        totalRowCount: total,
      }),
    };
    const common = { dataSource, rowKeyGetter: (row: Row) => row.v, query: {} as never, queryKey: 'q1' };
    const controller = createServerSideRowModel<Row>(common);
    controller.update(common);
    await flush();
    const version = controller.isLoading.revision?.();
    total = 260;
    controller.requestRange(100, 150);
    vi.advanceTimersByTime(500);
    await flush();
    expect(controller.getSnapshot().rowCount).toBe(260);
    expect(controller.isLoading.revision?.()).toBe(version);
    total = 240;
    controller.requestRange(200, 210);
    vi.advanceTimersByTime(500);
    await flush();
    expect(controller.getSnapshot().rowCount).toBe(240);
    expect(controller.isLoading.revision?.()).not.toBe(version);
  });
});