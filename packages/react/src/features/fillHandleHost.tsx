// 追加(後から読む入口 2026-12-17 段 4): フィルハンドル(fillHandle prop)の機能のうち、シェルが決まった位置で呼ぶ hook です
//   (features/fillHandle.tsx から移した。中の hook の順番は前と同じ)。コントローラ・範囲の計算・描画の部品は機能の中身(impl)
//   から受けます。全部入りと /lite は features/fillHandle.tsx の部品が中身を渡して呼び、入口 /lazy は中身なしの部品
//   (fillHandleHostFeature)で始めて、fillHandle を使う表になったら中身つきの部品へ差し替えます。どちらも同じ hook を同じ
//   順番で呼ぶので、表を作り直さずに差し替えられます(中身が無い間は何も描かない)。このモジュールは中身(core の
//   コントローラと logic/fillHandle・描画の部品・文言)を値として import しません(/lazy の最初の JS に入れないため)。
import { useCallback, useMemo, type PointerEvent } from 'react';
import type {
  FillHandle,
  FillOptionsChip,
  FillOptionsMenu,
  FillPreviewOverlay,
  FillTooltip,
} from '../view/FillHandleLayer';
import { useFillHandleController, type CreateFillHandleController } from '../hooks/useFillHandleController';
import type {
  hasFillableSource,
  resolveFillCornerPlacement,
  resolveFillOptionsChipPosition,
  resolveFillSource,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/fillHandle';
import {
  resolveSelectionBand,
  resolveSelectionBandSegments,
  resolveSelectionExtents,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/selectionOverlayGeometry';
import type { ColumnPane } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/geometry';
import { physicalToLogicalScrollTop } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/verticalGeometry';
import type { SelectionOverlayRect } from '../SelectionOverlay';
import type { GridSelection } from '../model/gridTypes';
import type { FillHandleFeatureArgs, FillHandleFeatureResult, GridShellFeatures } from './types';

// 機能の中身(features/fillHandle.tsx の fillHandleImpl)。
export type FillHandleImpl = {
  createFillHandleController: CreateFillHandleController;
  resolveFillSource: typeof resolveFillSource;
  hasFillableSource: typeof hasFillableSource;
  resolveFillCornerPlacement: typeof resolveFillCornerPlacement;
  resolveFillOptionsChipPosition: typeof resolveFillOptionsChipPosition;
  FillHandle: typeof FillHandle;
  FillOptionsChip: typeof FillOptionsChip;
  FillOptionsMenu: typeof FillOptionsMenu;
  FillPreviewOverlay: typeof FillPreviewOverlay;
  FillTooltip: typeof FillTooltip;
};

const INERT_FILL_HANDLE_RESULT: FillHandleFeatureResult = {
  filling: false,
  renderLayer: () => null,
  renderPortals: () => null,
  startFill: null,
  selectionFill: null,
  fillTarget: null,
};

export const useFillHandleHost = <T extends object,>(
  {
    fillHandle,
    readOnly,
    isServerSide,
    rows,
    rowModel,
    orderedColumns,
    uiState,
    serverSideQueryKey,
    serverSideRefreshToken,
    canEditCell,
    dispatch,
    getCellCoordFromClientPoint,
    scrollContainerRef,
    gridRootRef,
    footerHeight,
    stickyTopHeight,
    handleRowsChange,
    amendRowsChange,
    applyServerSideCellEdits,
    viewRowCount,
    paneLayout,
    rowMetrics,
    windowFirstRow,
    windowLastRow,
    detailActive,
    detailExtras,
    viewportHeight,
    scrollTop,
    verticalScaleFactor,
    headerHeight,
    overlayBaseOffset,
    portalClassName,
  }: FillHandleFeatureArgs<T>,
  impl: FillHandleImpl | undefined,
): FillHandleFeatureResult => {
  // 追加(フィルハンドル 1A): 選択範囲(無ければアクティブセル)の右下の四角を引いて、連続データ / セルのコピーで
  //   埋めます。書き込みは貼り付けと同じ規則(編集可否 / reject / ラベル行・グループ行を飛ばす)で、clientSide は
  //   履歴付きの handleRowsChange、serverSide は書き戻し口(updateRows)へ流します。readOnly・書き込み先なしでは休眠。
  const fillHandleOptions = typeof fillHandle === 'object' ? fillHandle : undefined;
  // 変更(後から読む入口 2026-12-17 段 4): 機能の中身(impl)が届くまでは休眠(入口 /lazy。全部入り・/lite は最初からある)。
  const fillHandleEnabled =
    impl !== undefined &&
    Boolean(fillHandle) &&
    !readOnly &&
    (isServerSide ? applyServerSideCellEdits !== undefined : handleRowsChange !== undefined);
  const { fillController, fillSnapshot } = useFillHandleController<T>({
    enabled: fillHandleEnabled,
    isServerSide,
    rows,
    rowModel,
    columns: orderedColumns,
    selection: uiState.selection,
    activeCell: uiState.activeCell,
    editing: uiState.editingCell !== null,
    // 変更(見直し): 表示の条件が変わったら埋めたあとのボタンを消します(並びが変わった行へ選び直さない)。
    viewKey: [
      uiState.sort,
      uiState.filters,
      uiState.collapsedGroupKeys,
      serverSideQueryKey,
      serverSideRefreshToken,
    ],
    readOnly,
    canEditCell,
    getFillValue: fillHandleOptions?.getFillValue,
    dispatch,
    hitTest: getCellCoordFromClientPoint,
    scrollContainerRef,
    gridRootRef,
    footerHeight,
    stickyTopHeight,
    applyRowsChange: handleRowsChange,
    amendRowsChange,
    applyServerSideCellEdits,
  }, impl?.createFillHandleController);
  // ハンドルを出す角(範囲選択中のドラッグ・編集中・行 / 列選択では出さない)。
  const fillHandleCorner = useMemo(() => {
    if (!fillHandleEnabled || impl === undefined || uiState.editingCell || uiState.dragState?.type === 'selection') {
      return null;
    }
    const source = impl.resolveFillSource(uiState.selection, uiState.activeCell, viewRowCount, orderedColumns.length);
    // 変更(見直し): 合成列だけ / ラベル行・グループ行だけの範囲には出しません(埋める値が無い)。
    if (!source || !impl.hasFillableSource(source, rowModel, orderedColumns)) {
      return null;
    }
    return impl.resolveFillCornerPlacement(source, paneLayout, rowMetrics, windowFirstRow, windowLastRow);
  }, [
    impl,
    fillHandleEnabled,
    uiState.editingCell,
    uiState.dragState,
    uiState.selection,
    uiState.activeCell,
    viewRowCount,
    orderedColumns,
    rowModel,
    paneLayout,
    rowMetrics,
    windowFirstRow,
    windowLastRow,
  ]);
  // ドラッグ中の点線(元の範囲 + 埋める範囲)。ペイン別の矩形(展開行の帯は避ける)。
  const fillPreviewSelection = useMemo<GridSelection>(() => {
    if (fillSnapshot.status !== 'dragging' || fillSnapshot.target === null) {
      return null;
    }
    const { source, target } = fillSnapshot;
    return {
      type: 'cell',
      range: {
        start: {
          row: Math.min(source.startRow, target.range.startRow),
          col: Math.min(source.startCol, target.range.startCol),
        },
        end: {
          row: Math.max(source.endRow, target.range.endRow),
          col: Math.max(source.endCol, target.range.endCol),
        },
      },
    };
  }, [fillSnapshot]);
  const fillPreviewRectsForPane = useMemo(() => {
    const extents = resolveSelectionExtents(fillPreviewSelection, paneLayout, viewRowCount);
    const segments = resolveSelectionBandSegments(
      detailActive,
      extents,
      windowFirstRow,
      windowLastRow,
      rowMetrics,
      detailExtras,
    );
    const band = segments ? null : resolveSelectionBand(extents, windowFirstRow, windowLastRow, rowMetrics);
    return (pane: ColumnPane): SelectionOverlayRect[] => {
      const extent = extents?.extents[pane];
      if (!extent) {
        return [];
      }
      if (segments) {
        return segments.map((segment) => ({
          left: extent.start,
          top: segment.top,
          width: extent.width,
          height: segment.height,
        }));
      }
      return band ? [{ left: extent.start, top: band.top, width: extent.width, height: band.height }] : [];
    };
  }, [fillPreviewSelection, paneLayout, viewRowCount, detailActive, windowFirstRow, windowLastRow, rowMetrics, detailExtras]);
  // 埋めたあとのボタンの位置(埋めた範囲の右下)。
  const fillChipPlacement = useMemo(() => {
    if (fillSnapshot.status !== 'filled' || impl === undefined) {
      return null;
    }
    const corner = impl.resolveFillCornerPlacement(fillSnapshot.range, paneLayout, rowMetrics, windowFirstRow, windowLastRow);
    // 変更(見直し): 本体の行が見えている下端(合計行があればその上端)を超えるなら角の上へ出します。未計測なら使いません。
    // 変更(1.0 前の最終チェック FC-23): 角(corner.y)は行の論理座標なので、見えている下端も論理座標で求めます(= 論理
    //   scrollTop + 見える高さ − 見出しの高さ。overlay の層は translateY で論理スクロールの位置へ引き込まれるため、
    //   baseOffset は打ち消し合う)。旧実装は物理 scrollTop + baseOffset で、縦の縮尺モード(約 41 万行以上)では
    //   ボタンを角の上へ出す判定がずれていた。縮尺が無いとき(縮尺 1・baseOffset 0)は同じ値です。
    const visibleBottom =
      viewportHeight > 0
        ? physicalToLogicalScrollTop(scrollTop, verticalScaleFactor) + viewportHeight - headerHeight
        : Number.POSITIVE_INFINITY;
    return corner
      ? {
          pane: corner.pane,
          position: impl.resolveFillOptionsChipPosition(corner, rowMetrics.totalBodyHeight, visibleBottom),
        }
      : null;
  }, [
    impl,
    fillSnapshot,
    paneLayout,
    rowMetrics,
    windowFirstRow,
    windowLastRow,
    viewportHeight,
    scrollTop,
    verticalScaleFactor,
    headerHeight,
  ]);
  const handleFillHandlePointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => fillController?.handlePointerDown(event),
    [fillController],
  );
  // 追加(後から読む入口 2026-12-17 段 4): 機能の中身が届くまでは何も描きません(hook はすべて呼んだ後)。
  if (impl === undefined || fillController === null) {
    return INERT_FILL_HANDLE_RESULT;
  }
  const { FillHandle, FillOptionsChip, FillOptionsMenu, FillPreviewOverlay, FillTooltip } = impl;
  const fillChipRef = fillController.chipElement;
  const fillMenuRef = fillController.menuPanel;
  // 3 ペイン共通: ハンドル / 点線 / ボタン(各ペインの overlay 層の中、アクティブセル枠の上)。
  const renderFillHandleLayer = (pane: ColumnPane, leadingWidth: number) => (
    <>
      {fillPreviewRectsForPane(pane).map((rect, segmentIndex) => (
        <FillPreviewOverlay
          key={segmentIndex}
          rect={rect}
          headerHeight={headerHeight}
          baseOffset={overlayBaseOffset}
          leadingWidth={leadingWidth}
        />
      ))}
      <FillHandle
        corner={fillHandleCorner?.pane === pane ? fillHandleCorner : null}
        headerHeight={headerHeight}
        baseOffset={overlayBaseOffset}
        leadingWidth={leadingWidth}
        onPointerDown={handleFillHandlePointerDown}
      />
      {fillSnapshot.status === 'filled' && (
        <FillOptionsChip
          position={fillChipPlacement?.pane === pane ? fillChipPlacement.position : null}
          headerHeight={headerHeight}
          baseOffset={overlayBaseOffset}
          leadingWidth={leadingWidth}
          kind={fillSnapshot.kind}
          menuOpen={fillSnapshot.menu !== null}
          chipRef={fillChipRef}
          controller={fillController}
        />
      )}
    </>
  );

  return {
    filling: fillSnapshot.status === 'dragging',
    selectionFill: fillHandleEnabled ? fillController : null,
    startFill: fillHandleCorner === null ? null : fillController.handlePointerDown,
    fillTarget: fillSnapshot.status === 'dragging' ? fillSnapshot.target : null,
    renderLayer: renderFillHandleLayer,
    // 埋めたあとのメニュー / ドラッグ中の値のツールチップ(ポータル)。
    renderPortals: () => (
      <>
        {fillSnapshot.status === 'filled' && fillSnapshot.menu !== null && (
          <FillOptionsMenu
            layout={fillSnapshot.menu}
            kind={fillSnapshot.kind}
            seriesAvailable={fillSnapshot.seriesAvailable}
            themeClassName={portalClassName}
            panelRef={fillMenuRef}
            controller={fillController}
          />
        )}
        {fillSnapshot.status === 'dragging' && fillSnapshot.previewText !== null && (
          <FillTooltip
            text={fillSnapshot.previewText}
            themeClassName={portalClassName}
            controller={fillController}
          />
        )}
      </>
    ),
  };
};

// 入口 /lazy の最初の部品(中身なし = 何も描かない)。fillHandle を使う表になったら features/fillHandle の部品へ差し替えます。
export const fillHandleHostFeature: GridShellFeatures['fillHandle'] = {
  useFillHandle: <T extends object,>(args: FillHandleFeatureArgs<T>) => useFillHandleHost(args, undefined),
};