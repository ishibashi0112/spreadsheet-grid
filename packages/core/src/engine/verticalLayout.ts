// 追加(本体分解 E-3): 縦レイアウトの派生値計算です(React 非依存。旧 SpreadsheetGrid.tsx の
//   「auto-height gate / 行高ストア(C1)」「縦ジオメトリ」「展開行の帯」セクションを移設)。
//   - auto-height の gate(props 有効 + 駆動列あり + 行数上限内 + clientSide)→ 行高ストア(prefix-sum)
//   - 行メトリクス(uniform / auto-height)→ 展開行の帯(detailExtras)を疎に足した rowMetrics
//   - 縦ジオメトリ(uniform は算術窓出し + pixel scaling、metrics 駆動は prefix-sum 版)→ 描画窓の行 /
//     窓端 index / 物理ボディ高さ / 倍率 / overlay 基準オフセット、描画窓内の展開中マスター行(detailEntries)
//   メモ単位は旧 useMemo と同一です。autoHeightVersion は測定 flush(行高ストアの in-place prefix 更新)後に
//   メトリクスを作り直させる意図的なトリガー入力です。
//   追加(1.20.0 / 行ごとの高さ getRowHeight): 関数で決める行ごとの高さの表(logic/rowHeights)を base の行メトリクスにします
//   (auto-height と一緒なら関数の値を測る高さの下限にする)。行の数の上限はありません。行の高さが行ごとに違う経路
//   (auto-height・行ごとの高さ・ラベル行の高さ・展開行)の縦ジオメトリも、論理全高が上限(maxBodyPx)を超えたら縮めて写すので、
//   1.19.0 まであったラベル行の高さの上書きと展開行の「論理全高が上限以内」の gate は外しました。
import type { GridColumn, GridRowKey, RowModel } from '../model/gridTypes.unbound';
import {
  AUTO_HEIGHT_MAX_ROWS,
  MAX_BODY_PX,
  computeAutoHeightVerticalGeometry,
  computeVerticalGeometry,
  createDetailRowMetrics,
  createRowHeightOverrideMetrics,
  createUniformRowMetrics,
  shouldUseAutoHeight,
  type DetailRowExtra,
  type RowHeightOverride,
  type RowMetrics,
  type VerticalGeometry,
  type VerticalRow,
} from '../logic/verticalGeometry';
import type { RowHeightStore } from '../logic/rowHeightStore';
import type { RowHeightFn, RowHeightsTable } from '../logic/rowHeights';
import type { RowHeightsResolver } from '../logic/rowHeightsResolver';
import { resolveDetailRowExtras, type DetailIndexCache } from '../logic/detailRow';
import type { LabelDisplay } from '../logic/labelRows';
import { createMemo } from './memo';
import type { AutoHeightFeature, RowHeightsFeature } from './features';

type ReadonlyRef<V> = { readonly current: V };

const EMPTY_DETAIL_EXTRAS: readonly DetailRowExtra[] = [];
const EMPTY_HEIGHT_OVERRIDES: readonly RowHeightOverride[] = [];
const EMPTY_DETAIL_ENTRIES: readonly DetailLayerEntry[] = [];
// 旧 rowVirtualizer の overscan=20 を踏襲します。
const ROW_OVERSCAN = 20;

// 描画窓内の展開中マスター行(帯レイヤーの入力)。view/GridDetailLayer の GridDetailLayerEntry と同形です。
export type DetailLayerEntry = {
  rowKey: GridRowKey;
  virtualRow: VerticalRow;
};

type DetailIsExpandable<T extends object> = Parameters<typeof resolveDetailRowExtras<T>>[0]['isExpandable'];

export type VerticalLayoutInputs<T extends object> = {
  isServerSide: boolean;
  // props.autoHeight(有効化フラグ)。
  autoHeight: boolean;
  visibleColumns: GridColumn<T>[];
  viewRowCount: number;
  // 未測定行の推定高さ(props.estimateRowHeight ?? rowHeight)。
  estimateRowHeight: number;
  rowHeight: number;
  headerHeight: number;
  viewportHeight: number;
  scrollTop: number;
  rowModel: RowModel<T>;
  // 実測高さの永続キャッシュ(rowKey 単位。store を作り直しても引き継ぐ)。
  measuredHeights: Map<GridRowKey, number>;
  // 測定 flush で store の prefix が更新されたことを伝える version。
  autoHeightVersion: number;
  detailRowEnabled: boolean;
  expandedDetailRowKeys: ReadonlySet<GridRowKey>;
  detailHeight: number;
  detailIsExpandable: DetailIsExpandable<T>;
  // rowKey → view index のキャッシュ(SSRM の query 変化で差し替わるため ref で受け、計算時に読む。メモ依存には
  //   含めない = 旧 useMemo と同じ)。
  detailIndexCacheRef: ReadonlyRef<DetailIndexCache>;
  // 追加(label-row ②): ラベル行の表示順(clientSide のみ。null = ラベル行なし)と行高指定。
  //   labelRowHeight 未指定ならラベル行はデータ行と同じ rowHeight(上書きなし = 既存経路と同一)。
  labelDisplay?: LabelDisplay<T> | null;
  labelRowHeight?: number | ((row: T) => number);
  // 追加(1.5.0 の後): 物理ボディ高さの上限(view スライスの maxBodyPx。未指定 = MAX_BODY_PX。Firefox だけ下げる)。
  //   縮めたスクロールの起動に効きます(1.20.0 から行の高さが行ごとに違う経路も縮めて写す)。
  maxBodyPx?: number | undefined;
  // 追加(1.20.0 / 行ごとの高さ): props.getRowHeight(機能 rowHeights が無ければ効かない)。
  getRowHeight?: RowHeightFn<T> | undefined;
};

export type VerticalLayoutResolution = {
  hasAutoHeightColumn: boolean;
  autoHeightActive: boolean;
  // autoHeight 無効時は null(uniform 経路)。
  rowHeightStore: RowHeightStore | null;
  baseRowMetrics: RowMetrics;
  // 追加(label-row ②): ラベル行高の上書きが有効か(上書きあり。1.20.0 から論理全高の gate は無い)。
  labelHeightActive: boolean;
  // 追加(1.20.0 / 行ごとの高さ): 関数で決める行ごとの高さの表(getRowHeight が無い / 機能が無いときは null)。
  rowHeightsTable: RowHeightsTable | null;
  // 追加(1.20.0): 行の高さが行ごとに違う経路(auto-height・行ごとの高さ・ラベル行の高さ・展開行)か。背の高い行の縦の揃え
  //   (verticalAlign の 'top')を効かせるかに使います。
  variableRowHeights: boolean;
  detailExtras: readonly DetailRowExtra[];
  detailActive: boolean;
  rowMetrics: RowMetrics;
  verticalGeometry: VerticalGeometry;
  virtualRows: VerticalGeometry['rows'];
  virtualRowIndexes: VerticalGeometry['rowIndexSet'];
  detailEntries: readonly DetailLayerEntry[];
  // 描画窓の先頭 / 末尾行 index(空窓では末尾 < 先頭)。
  windowFirstRow: number;
  windowLastRow: number;
  physicalBodyHeight: number;
  // overlay+body wrapper の transform。scaleFactor=1 のとき undefined(= 従来と同一 DOM)。
  bodyLayerTransform: string | undefined;
  // 追加(1.16.0 の別視点のレビュー): wrapper の translateY(px。縮めていなければ 0)。結合の中身の sticky の top から引きます
  //   (sticky は transform の前の位置で留まるので、縮めた表では見た目が translateY ぶんずれる)。
  bodyLayerTranslateY: number;
  verticalScaleFactor: number;
  overlayBaseOffset: number;
};

// 変更(差し込み式 段階 4): 行高ストアの部品は機能セットの autoHeight から受けます(createGridEngine が渡す)。無ければ
//   auto-height は常に無効(uniform / 展開行 / ラベル行の経路だけ)で、行高ストアのモジュールを持ち込みません。
// 変更(1.20.0): 行ごとの高さの部品も機能セットの rowHeights から受けます(無ければ getRowHeight は効かない)。
export const createVerticalLayoutResolver = <T extends object,>(
  autoHeightFeature: AutoHeightFeature | undefined,
  rowHeightsFeature?: RowHeightsFeature | undefined,
) => {
  const rowHeightsResolver: RowHeightsResolver<T> | undefined = rowHeightsFeature?.createRowHeightsResolver<T>();
  // 追加(1.20.0): 関数で決める行ごとの高さの表。rows(rowModel)・行数・rowHeight・関数が変わったときだけ作り直します
  //   (作り直しでも、前と同じ行のオブジェクトは控えた値を使い関数を呼ばない = logic/rowHeights)。
  const memoRowHeightsTable = createMemo(
    (
      rowModel: RowModel<T>,
      viewRowCount: number,
      rowHeight: number,
      getRowHeight: RowHeightFn<T> | undefined,
    ): RowHeightsTable | null =>
      rowHeightsResolver && getRowHeight
        ? rowHeightsResolver({ rowModel, rowCount: viewRowCount, rowHeight, getRowHeight })
        : null,
  );
  const memoHasAutoHeightColumn = createMemo((visibleColumns: GridColumn<T>[]) =>
    visibleColumns.some((column) => column.autoHeight === true),
  );
  // 行高ストア。order(view 順)/ 行数 / estimate が変わったときだけ作り直します(rowModel は order 変化で
  //   identity が変わるため、これを依存に持てば reorder で再構築されます)。
  //   変更(1.20.0): getRowHeight があれば、その高さを行ごとの下限にします(lowerBounds)。
  const memoRowHeightStore = createMemo(
    (
      autoHeightActive: boolean,
      viewRowCount: number,
      estimate: number,
      rowModel: RowModel<T>,
      measuredHeights: Map<GridRowKey, number>,
      lowerBounds: Float64Array | null,
    ): RowHeightStore | null =>
      autoHeightActive && autoHeightFeature
        ? autoHeightFeature.buildRowHeightStore(viewRowCount, estimate, rowModel.getRowKey, measuredHeights, lowerBounds)
        : null,
  );
  // 行メトリクス(スクロール非依存)。auto-height では prefix-sum 版、行ごとの高さ(1.20.0)ではその表の prefix-sum 版、
  //   uniform では従来版。autoHeightVersion は測定 flush 後に作り直させるトリガー(本体では参照しない)。
  const memoBaseRowMetrics = createMemo(
    (
      autoHeightActive: boolean,
      rowHeightStore: RowHeightStore | null,
      _autoHeightVersion: number,
      viewRowCount: number,
      rowHeight: number,
      rowHeightsTable: RowHeightsTable | null,
    ): RowMetrics =>
      autoHeightActive && rowHeightStore && autoHeightFeature
        ? autoHeightFeature.createAutoHeightRowMetrics(rowHeightStore)
        : rowHeightsTable
          ? rowHeightsTable.metrics
          : createUniformRowMetrics(viewRowCount, rowHeight),
  );
  // 展開中キー集合 → view index 昇順の帯リスト(表示行リストは不変)。走査は clientSide のみ。
  const memoDetailExtras = createMemo(
    (
      detailRowEnabled: boolean,
      expandedKeys: ReadonlySet<GridRowKey>,
      rowModel: RowModel<T>,
      height: number,
      isExpandable: DetailIsExpandable<T>,
      cacheRef: ReadonlyRef<DetailIndexCache>,
      isServerSide: boolean,
    ): readonly DetailRowExtra[] =>
      detailRowEnabled
        ? resolveDetailRowExtras({
            expandedKeys,
            rowModel,
            height,
            isExpandable,
            cache: cacheRef.current,
            allowScan: !isServerSide,
          })
        : EMPTY_DETAIL_EXTRAS,
  );
  // 追加(label-row ②): ラベル行の行高上書き(view index → 高さ)。labelRowHeight 未指定 / ラベル行なしでは空。
  const memoLabelHeightOverrides = createMemo(
    (
      labelDisplay: LabelDisplay<T> | null | undefined,
      labelRowHeight: number | ((row: T) => number) | undefined,
    ): readonly RowHeightOverride[] => {
      if (!labelDisplay || labelRowHeight === undefined || labelDisplay.labels.length === 0) {
        return EMPTY_HEIGHT_OVERRIDES;
      }
      const overrides: RowHeightOverride[] = [];
      for (let k = 0; k < labelDisplay.labels.length; k += 1) {
        const label = labelDisplay.labels[k];
        overrides.push({
          index: labelDisplay.labelViewIndexes[k],
          height: typeof labelRowHeight === 'function' ? labelRowHeight(label.row) : labelRowHeight,
        });
      }
      return overrides;
    },
  );
  const memoLabelMetrics = createMemo((baseRowMetrics: RowMetrics, overrides: readonly RowHeightOverride[]) =>
    overrides.length > 0 ? createRowHeightOverrideMetrics(baseRowMetrics, overrides) : baseRowMetrics,
  );
  // 展開行なしでは baseRowMetrics そのもの(参照同一)を使い、既存経路の再計算を誘発しません。
  const memoRowMetrics = createMemo(
    (detailActive: boolean, baseRowMetrics: RowMetrics, detailExtras: readonly DetailRowExtra[]): RowMetrics =>
      detailActive ? createDetailRowMetrics(baseRowMetrics, detailExtras) : baseRowMetrics,
  );
  // 縦ジオメトリ。metrics 駆動(auto-height・行ごとの高さ・ラベル行の高さ・展開行)は prefix-sum 版、uniform は従来版
  //   (rowMetrics 非依存で従来と数値一致)。変更(1.20.0): prefix-sum 版にも maxBodyPx を渡し、論理全高が上限を超えたら縮めて写す。
  const memoGeometry = createMemo(
    (
      metricsGeometryActive: boolean,
      rowMetrics: RowMetrics,
      viewRowCount: number,
      rowHeight: number,
      headerHeight: number,
      viewportHeight: number,
      scrollTop: number,
      maxBodyPx: number,
    ): VerticalGeometry =>
      metricsGeometryActive
        ? computeAutoHeightVerticalGeometry(
            { headerHeight, viewportHeight, scrollTop, overscan: ROW_OVERSCAN, maxBodyPx },
            rowMetrics,
          )
        : computeVerticalGeometry({
            rowCount: viewRowCount,
            rowHeight,
            headerHeight,
            viewportHeight,
            scrollTop,
            overscan: ROW_OVERSCAN,
            maxBodyPx,
          }),
  );
  const memoDetailEntries = createMemo(
    (detailActive: boolean, virtualRows: VerticalGeometry['rows'], rowModel: RowModel<T>): readonly DetailLayerEntry[] => {
      if (!detailActive) {
        return EMPTY_DETAIL_ENTRIES;
      }
      const entries: DetailLayerEntry[] = [];
      for (const virtualRow of virtualRows) {
        if (virtualRow.detailSize !== undefined && virtualRow.detailSize > 0) {
          entries.push({
            rowKey: rowModel.getRowKey(virtualRow.index) ?? virtualRow.index,
            virtualRow,
          });
        }
      }
      return entries;
    },
  );

  return (inputs: VerticalLayoutInputs<T>): VerticalLayoutResolution => {
    const {
      isServerSide,
      autoHeight,
      visibleColumns,
      viewRowCount,
      estimateRowHeight,
      rowHeight,
      headerHeight,
      viewportHeight,
      scrollTop,
      rowModel,
      measuredHeights,
      autoHeightVersion,
      detailRowEnabled,
      expandedDetailRowKeys,
      detailHeight,
      detailIsExpandable,
      detailIndexCacheRef,
      labelDisplay,
      labelRowHeight,
      getRowHeight,
    } = inputs;
    const maxBodyPx = inputs.maxBodyPx ?? MAX_BODY_PX;
    const hasAutoHeightColumn = memoHasAutoHeightColumn(visibleColumns);
    // gate: props 有効 + 駆動列あり + 行数が上限内。serverSide では未ロード行の高さが不明なため常に無効。
    //   変更(差し込み式 段階 4): 機能セットに autoHeight が無ければ常に無効。
    const autoHeightActive =
      autoHeightFeature !== undefined &&
      !isServerSide &&
      shouldUseAutoHeight(autoHeight, hasAutoHeightColumn, viewRowCount, AUTO_HEIGHT_MAX_ROWS);
    const rowHeightsTable = memoRowHeightsTable(rowModel, viewRowCount, rowHeight, getRowHeight);
    const rowHeightStore = memoRowHeightStore(
      autoHeightActive,
      viewRowCount,
      estimateRowHeight,
      rowModel,
      measuredHeights,
      rowHeightsTable?.heights ?? null,
    );
    const baseRowMetrics = memoBaseRowMetrics(
      autoHeightActive,
      rowHeightStore,
      autoHeightVersion,
      viewRowCount,
      rowHeight,
      rowHeightsTable,
    );
    const detailExtras = memoDetailExtras(
      detailRowEnabled,
      expandedDetailRowKeys,
      rowModel,
      detailHeight,
      detailIsExpandable,
      detailIndexCacheRef,
      isServerSide,
    );
    // 追加(label-row ②): ラベル行高の上書き(clientSide のみ)。
    //   変更(1.20.0): 上書き後の論理全高が上限(maxBodyPx)を超えても上書きします(metrics 経路が縮めて写す。1.19.0 までは
    //   上書きを諦めて base に戻していた)。
    const labelHeightOverrides = memoLabelHeightOverrides(isServerSide ? null : labelDisplay, labelRowHeight);
    const labelMetrics = memoLabelMetrics(baseRowMetrics, labelHeightOverrides);
    const labelHeightActive = labelMetrics !== baseRowMetrics;
    // 展開行モード: 帯が 1 つ以上あるとき。変更(1.20.0): 帯込みの論理全高が上限を超えても描きます(1.19.0 までは上限以内だけ)。
    const detailActive = detailExtras.length > 0;
    const rowMetrics = memoRowMetrics(detailActive, labelMetrics, detailExtras);
    const metricsGeometryActive = autoHeightActive || detailActive || labelHeightActive || rowHeightsTable !== null;
    const verticalGeometry = memoGeometry(
      metricsGeometryActive,
      rowMetrics,
      viewRowCount,
      rowHeight,
      headerHeight,
      viewportHeight,
      scrollTop,
      maxBodyPx,
    );
    const virtualRows = verticalGeometry.rows;
    const detailEntries = memoDetailEntries(detailActive, virtualRows, rowModel);
    return {
      hasAutoHeightColumn,
      autoHeightActive,
      rowHeightStore,
      baseRowMetrics,
      labelHeightActive,
      rowHeightsTable,
      variableRowHeights: metricsGeometryActive,
      detailExtras,
      detailActive,
      rowMetrics,
      verticalGeometry,
      virtualRows,
      virtualRowIndexes: verticalGeometry.rowIndexSet,
      detailEntries,
      windowFirstRow: virtualRows.length > 0 ? virtualRows[0].index : 0,
      windowLastRow: virtualRows.length > 0 ? virtualRows[virtualRows.length - 1].index : -1,
      physicalBodyHeight: verticalGeometry.physicalBodyHeight,
      bodyLayerTransform:
        verticalGeometry.translateY !== 0 ? `translateY(${verticalGeometry.translateY}px)` : undefined,
      bodyLayerTranslateY: verticalGeometry.translateY,
      verticalScaleFactor: verticalGeometry.scaleFactor,
      overlayBaseOffset: verticalGeometry.windowBaseOffsetPx,
    };
  };
};