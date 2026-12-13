// 追加(本体分解 E-3): 縦レイアウトのリゾルバの単体テストです(uniform 経路 / auto-height gate / 展開行の帯 /
//   no-op 入力での参照安定)。
import { describe, it, expect } from 'vitest';
import { createVerticalLayoutResolver, type VerticalLayoutInputs } from './verticalLayout';
import { fullCoreFeatures } from './fullFeatures';
import type { GridColumn, RowModel } from '../model/gridTypes.unbound';
import { createDetailIndexCache } from '../logic/detailRow';
import type { LabelDisplay } from '../logic/labelRows';

type Row = { id: number; text: string };

const rows: Row[] = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, text: `r${i}` }));
const rowModel: RowModel<Row> = {
  getRowCount: () => rows.length,
  getRow: (i) => rows[i],
  getSourceIndex: (i) => i,
  getRowKey: (i) => rows[i]?.id ?? i,
};
const columns: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 80 },
  { key: 'text', title: '本文', width: 200, autoHeight: true },
];

const baseInputs = (): VerticalLayoutInputs<Row> => ({
  isServerSide: false,
  autoHeight: false,
  visibleColumns: columns,
  viewRowCount: rows.length,
  estimateRowHeight: 32,
  rowHeight: 32,
  headerHeight: 36,
  viewportHeight: 320,
  scrollTop: 0,
  rowModel,
  measuredHeights: new Map(),
  autoHeightVersion: 0,
  detailRowEnabled: false,
  expandedDetailRowKeys: new Set(),
  detailHeight: 200,
  detailIsExpandable: undefined,
  detailIndexCacheRef: { current: createDetailIndexCache() },
});

describe('createVerticalLayoutResolver', () => {
  it('uniform 経路: 駆動列があっても autoHeight=false なら行高ストアなし、描画窓は overscan 込み', () => {
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight);
    const first = resolve(baseInputs());
    expect(first.hasAutoHeightColumn).toBe(true);
    expect(first.autoHeightActive).toBe(false);
    expect(first.rowHeightStore).toBeNull();
    expect(first.detailActive).toBe(false);
    expect(first.rowMetrics).toBe(first.baseRowMetrics);
    expect(first.windowFirstRow).toBe(0);
    // 可視 10 行(320px / 32px)+ 端の部分行 + overscan 20。
    expect(first.windowLastRow).toBe(30);
    expect(first.physicalBodyHeight).toBe(32 * 100);
    expect(first.verticalScaleFactor).toBe(1);
    expect(first.bodyLayerTransform).toBeUndefined();
    expect(first.detailEntries).toHaveLength(0);
    // 同じ入力なら参照不変。
    const second = resolve(baseInputs());
    expect(second.rowMetrics).toBe(first.rowMetrics);
    expect(second.virtualRows).toBe(first.virtualRows);
    expect(second.detailEntries).toBe(first.detailEntries);
  });

  // 追加(1.5.0 の後): 物理ボディ高さの上限(maxBodyPx。Firefox だけ下げる)。
  // 変更(1.20.0): 帯込みで上限を超える展開行も描く(metrics 経路も縮めて写す)。
  it('maxBodyPx を下げると、その高さから縮めたスクロールになる(展開行も縮めて描く)', () => {
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight);
    // 100 行 × 32px = 3,200px。既定の上限では縮めない。
    expect(resolve(baseInputs()).verticalScaleFactor).toBe(1);
    const capped = resolve({ ...baseInputs(), maxBodyPx: 1_600 });
    expect(capped.physicalBodyHeight).toBe(1_600);
    expect(capped.verticalScaleFactor).toBeGreaterThan(1);
    const detail = resolve({
      ...baseInputs(),
      maxBodyPx: 1_600,
      detailRowEnabled: true,
      expandedDetailRowKeys: new Set([1]),
    });
    expect(detail.detailExtras.length).toBe(1);
    expect(detail.detailActive).toBe(true);
    expect(detail.physicalBodyHeight).toBe(1_600);
    expect(detail.rowMetrics.totalBodyHeight).toBe(3_200 + 200);
    // 可動域の比: (36 + 3,400 - 320) / (36 + 1,600 - 320)。
    expect(detail.verticalScaleFactor).toBeCloseTo((36 + 3_400 - 320) / (36 + 1_600 - 320), 10);
    expect(detail.detailEntries.map((entry) => entry.rowKey)).toEqual([1]);
    expect(resolve({ ...baseInputs(), detailRowEnabled: true, expandedDetailRowKeys: new Set([1]) }).detailActive).toBe(true);
  });

  it('auto-height 経路: 行高ストアを estimate で構築し、serverSide では常に無効', () => {
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight);
    const measured = new Map<number, number>([[1, 80]]);
    const active = resolve({ ...baseInputs(), autoHeight: true, measuredHeights: measured });
    expect(active.autoHeightActive).toBe(true);
    expect(active.rowHeightStore).not.toBeNull();
    // 行 0(rowKey 1)は実測 80、他は estimate 32。
    expect(active.rowMetrics.rowTop(1)).toBe(80);
    expect(active.rowMetrics.rowTop(2)).toBe(112);
    // version が変わればメトリクスは作り直される(ストアは同一)。
    const bumped = resolve({ ...baseInputs(), autoHeight: true, measuredHeights: measured, autoHeightVersion: 1 });
    expect(bumped.rowHeightStore).toBe(active.rowHeightStore);
    expect(bumped.rowMetrics).not.toBe(active.rowMetrics);
    const server = resolve({ ...baseInputs(), autoHeight: true, isServerSide: true });
    expect(server.autoHeightActive).toBe(false);
  });

  it('機能セットに autoHeight が無ければ autoHeight=true でも無効(行高ストアなし、uniform 経路)', () => {
    const resolve = createVerticalLayoutResolver<Row>(undefined);
    const result = resolve({ ...baseInputs(), autoHeight: true, measuredHeights: new Map([[1, 80]]) });
    expect(result.autoHeightActive).toBe(false);
    expect(result.rowHeightStore).toBeNull();
    expect(result.rowMetrics.rowTop(1)).toBe(32);
    expect(result.windowLastRow).toBe(30);
  });

  it('展開行: 展開中キーの帯を rowMetrics に足し、描画窓内のマスター行を detailEntries に出す', () => {
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight);
    const result = resolve({
      ...baseInputs(),
      detailRowEnabled: true,
      expandedDetailRowKeys: new Set([3]),
    });
    expect(result.detailActive).toBe(true);
    expect(result.detailExtras).toEqual([{ index: 2, height: 200 }]);
    // 行 3(index 3)の top は帯 200px ぶん下がる。
    expect(result.rowMetrics.rowTop(3)).toBe(32 * 3 + 200);
    expect(result.detailEntries.map((entry) => entry.rowKey)).toEqual([3]);
  });
});

// 追加(label-row ②): ラベル行の行高上書き。
describe('createVerticalLayoutResolver × ラベル行の行高', () => {
  const labelDisplay: LabelDisplay<Row> = {
    displayOrder: Int32Array.from(rows.map((_, i) => i)),
    labels: [
      { kind: 'label', row: rows[0], sourceIndex: 0, label: 'A', sectionRowCount: 9 },
      { kind: 'label', row: rows[10], sourceIndex: 10, label: 'B', sectionRowCount: 89 },
    ],
    labelViewIndexes: Int32Array.from([0, 10]),
  };

  it('labelRowHeight 指定でラベル行だけ高さが変わり、metrics 経路(size 付き)へ切り替わる', () => {
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight);
    const result = resolve({ ...baseInputs(), labelDisplay, labelRowHeight: 48 });
    expect(result.labelHeightActive).toBe(true);
    expect(result.rowMetrics.cellHeight(0)).toBe(48);
    expect(result.rowMetrics.cellHeight(1)).toBe(32);
    expect(result.rowMetrics.rowTop(1)).toBe(48);
    expect(result.rowMetrics.rowTop(11)).toBe(48 + 32 * 9 + 48);
    expect(result.virtualRows[0]).toMatchObject({ index: 0, start: 36, size: 48 });
    expect(result.virtualRows[1]).toMatchObject({ index: 1, start: 36 + 48, size: 32 });
    expect(result.physicalBodyHeight).toBe(32 * 100 + 16 * 2);
    // 関数指定。
    const fn = resolve({
      ...baseInputs(),
      labelDisplay,
      labelRowHeight: (row) => (row.id === 1 ? 40 : 60),
    });
    expect(fn.rowMetrics.cellHeight(0)).toBe(40);
    expect(fn.rowMetrics.cellHeight(10)).toBe(60);
  });

  it('labelRowHeight 未指定 / ラベル行なし / serverSide では従来経路(参照同一)', () => {
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight);
    const plain = resolve(baseInputs());
    const noHeight = resolve({ ...baseInputs(), labelDisplay });
    expect(noHeight.labelHeightActive).toBe(false);
    expect(noHeight.rowMetrics).toBe(plain.rowMetrics);
    expect(noHeight.virtualRows).toBe(plain.virtualRows);
    const server = resolve({ ...baseInputs(), isServerSide: true, labelDisplay, labelRowHeight: 48 });
    expect(server.labelHeightActive).toBe(false);
    expect(server.rowMetrics.cellHeight(0)).toBe(32);
    const noLabels = resolve({ ...baseInputs(), labelDisplay: null, labelRowHeight: 48 });
    expect(noLabels.labelHeightActive).toBe(false);
  });

  it('展開行と合成できる(ラベル行高 → 展開行の帯)', () => {
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight);
    const result = resolve({
      ...baseInputs(),
      labelDisplay,
      labelRowHeight: 48,
      detailRowEnabled: true,
      expandedDetailRowKeys: new Set([2]),
    });
    expect(result.labelHeightActive).toBe(true);
    expect(result.detailActive).toBe(true);
    // 行 1(rowKey 2)の直下に帯 200。
    expect(result.rowMetrics.detailHeight(1)).toBe(200);
    expect(result.rowMetrics.rowTop(2)).toBe(48 + 32 + 200);
    expect(result.detailEntries.map((entry) => entry.rowKey)).toEqual([2]);
  });
});


// 追加(1.20.0 / 行ごとの高さ getRowHeight)。
describe('createVerticalLayoutResolver × getRowHeight', () => {
  const byId = (row: Row) => (row.id % 2 === 0 ? 64 : undefined);

  it('関数の高さの表で metrics 経路(行ごとの size)になる。undefined の行は rowHeight', () => {
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight, fullCoreFeatures.rowHeights);
    const result = resolve({ ...baseInputs(), getRowHeight: byId });
    expect(result.rowHeightsTable).not.toBeNull();
    expect(result.variableRowHeights).toBe(true);
    expect(result.autoHeightActive).toBe(false);
    expect(result.rowMetrics.cellHeight(0)).toBe(32);
    expect(result.rowMetrics.cellHeight(1)).toBe(64);
    expect(result.rowMetrics.totalBodyHeight).toBe(50 * 32 + 50 * 64);
    expect(result.virtualRows[1]).toMatchObject({ index: 1, start: 36 + 32, size: 64 });
    expect(result.physicalBodyHeight).toBe(4_800);
    // 同じ入力なら参照不変(関数も呼び直さない)。
    const again = resolve({ ...baseInputs(), getRowHeight: byId });
    expect(again.rowMetrics).toBe(result.rowMetrics);
    expect(again.virtualRows).toBe(result.virtualRows);
  });

  it('機能セットに rowHeights が無ければ関数は効かない(従来の一様な経路)', () => {
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight);
    const plain = resolve(baseInputs());
    const result = resolve({ ...baseInputs(), getRowHeight: byId });
    expect(result.rowHeightsTable).toBeNull();
    expect(result.variableRowHeights).toBe(false);
    expect(result.rowMetrics).toBe(plain.rowMetrics);
  });

  it('関数を外すと一様な経路へ戻る', () => {
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight, fullCoreFeatures.rowHeights);
    resolve({ ...baseInputs(), getRowHeight: byId });
    const back = resolve(baseInputs());
    expect(back.rowHeightsTable).toBeNull();
    expect(back.variableRowHeights).toBe(false);
    expect(back.rowMetrics.totalBodyHeight).toBe(3_200);
  });

  it('auto-height と一緒なら関数の値を行の下限にする(測る前の推定も下限まで)', () => {
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight, fullCoreFeatures.rowHeights);
    const result = resolve({ ...baseInputs(), autoHeight: true, getRowHeight: byId });
    expect(result.autoHeightActive).toBe(true);
    expect(result.rowHeightStore?.heights[0]).toBe(32);
    expect(result.rowHeightStore?.heights[1]).toBe(64);
    expect(result.rowMetrics.totalBodyHeight).toBe(4_800);
  });

  it('ラベル行の高さは labelRow.height が上書きし、関数は呼ばない', () => {
    const labelDisplay = {
      displayOrder: Int32Array.from([-1]),
      labels: [{ row: rows[0], sourceIndex: 0 }],
      labelViewIndexes: Int32Array.from([0]),
    } as unknown as LabelDisplay<Row>;
    // ビュー行 0 はラベル行(getRow が undefined)。
    const labelModel: RowModel<Row> = { ...rowModel, getRow: (i) => (i === 0 ? (undefined as unknown as Row) : rows[i]) };
    const calls: number[] = [];
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight, fullCoreFeatures.rowHeights);
    const result = resolve({
      ...baseInputs(),
      rowModel: labelModel,
      labelDisplay,
      labelRowHeight: 48,
      getRowHeight: (row) => {
        calls.push(row.id);
        return 40;
      },
    });
    expect(calls).not.toContain(1);
    expect(result.rowMetrics.cellHeight(0)).toBe(48);
    expect(result.rowMetrics.cellHeight(1)).toBe(40);
  });

  it('論理全高が上限を超えても行ごとの高さのまま縮めて写す(行の数の上限なし)', () => {
    const big: Row[] = Array.from({ length: 600_000 }, (_, i) => ({ id: i + 1, text: '' }));
    const bigModel: RowModel<Row> = {
      getRowCount: () => big.length,
      getRow: (i) => big[i],
      getSourceIndex: (i) => i,
      getRowKey: (i) => big[i]?.id ?? i,
    };
    const resolve = createVerticalLayoutResolver<Row>(fullCoreFeatures.autoHeight, fullCoreFeatures.rowHeights);
    const result = resolve({
      ...baseInputs(),
      rowModel: bigModel,
      viewRowCount: big.length,
      getRowHeight: (row) => (row.id % 10 === 0 ? 120 : 30),
    });
    // 論理全高 = 540,000 × 30 + 60,000 × 120 = 23.4M px(上限 15M を超える)。
    expect(result.rowMetrics.totalBodyHeight).toBe(23_400_000);
    expect(result.physicalBodyHeight).toBe(15_000_000);
    expect(result.verticalScaleFactor).toBeGreaterThan(1);
    // 末尾までスクロールすると最後の行が窓に入る。
    const bottom = resolve({
      ...baseInputs(),
      rowModel: bigModel,
      viewRowCount: big.length,
      getRowHeight: (row) => (row.id % 10 === 0 ? 120 : 30),
      scrollTop: 15_000_000,
    });
    expect(bottom.windowLastRow).toBe(big.length - 1);
    expect(bottom.virtualRows[bottom.virtualRows.length - 1].size).toBe(120);
  });
});