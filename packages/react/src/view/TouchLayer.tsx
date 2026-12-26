// 追加(2.10.0 / タッチ操作 touch): 指で触れる端末だけが後から読むかたまりです(view/TouchHost が読む)。
//   - つまみ(範囲の左上と右下・フィル)と長押しは core controllers/touchController が受け持ちます(つまみの要素も
//     core が表の中に足す)。
//   - 長押しで開くメニューは、選択のすぐ上の小さなバー(押せる操作 + 「›」)と、「›」で開く下からのシートです。
//     開閉と外側を押して閉じるのは右クリックのメニューと同じ core controllers/contextMenuController、置き場所と
//     シートを下へ引いて閉じるのは core controllers/touchMenuPanels です。
//   - 見た目のクラス(ssg-touch-*)のうち、公開しているのはバー .ssg-touch-bar とシート .ssg-touch-sheet だけです。
import { useCallback, useEffect, useMemo, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { ContextMenuSnapshot } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/contextMenuController';
import type { SelectionHandleDrag } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/pointerInteractionsController';
import {
  createTouchController,
  type TouchController,
  type TouchControllerArgs,
  type TouchPress,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/touchController';
import {
  createTouchPanelController,
  TOUCH_SHEET_GRIP_ATTRIBUTE,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/touchMenuPanels';
import {
  createTouchMenuAnchor,
  describeMovedTouchTarget,
  openTouchMenu,
  readTouchAnchorRect,
  type TouchMenuArgs,
} from '@ishibashi0112/spreadsheet-grid-core/internal/engine/touchMenuCommands';
import { toContextMenuSlotAction, toContextMenuSlotItems } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/contextMenuSlot';
import { cx } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cx';
import type { DEFAULT_CONTEXT_MENU_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { resolveTouchLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextTouch';
import type { RangeRect } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/multiRangeSelection';
import { resolveTouchHandleRange, type TouchGeometry } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/touchHandles';
import {
  getTouchBarActions,
  groupTouchMenuItems,
  hasMoreTouchActions,
  TOUCH_ICON_PATHS,
  type TouchIconName,
  type TouchMenuContent,
  type TouchRect,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/touchMenu';
import { useController, useIsomorphicLayoutEffect } from '../hooks/useController';
import { useFeatureLocaleText } from '../hooks/useGridLocaleText';
import { usePopupContainer, usePortalTokens } from '../hooks/usePortalTokens';
import { usePopupSlots } from '../hooks/usePopupSlots';
import type {
  CellCoord,
  GridContextMenuActionItem,
  GridContextMenuItem,
  GridContextMenuParams,
  GridMenuContext,
  GridResolvedSlots,
  GridSelection,
  RowModel,
} from '../model/gridTypes';

export type TouchLayerProps<T extends object> = {
  // 最後に押したのが指か(view/TouchHost)。
  isTouching: () => boolean;
  gridRootRef: RefObject<HTMLDivElement | null>;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  geometry: TouchGeometry<T>;
  rowModel: RowModel<T>;
  // つまみを出す選択(編集中・範囲を選べない表などでは null)。
  handleSelection: GridSelection;
  // 画面に見えている選択とアクティブセル(開いているメニューが同じ所を指しているかを確かめる)。
  selection: GridSelection;
  activeCell: CellCoord | null;
  // フィルを始める関数(埋められない範囲・fillHandle の無い表では null)。
  startFill: TouchControllerArgs<T>['startFill'];
  // フィルを引いている間の、今の指の位置で埋まる範囲(つまみを引いた先の端へ置く)。
  fillTarget: TouchControllerArgs<T>['fillTarget'];
  startHandleDrag: (drag: SelectionHandleDrag) => void;
  cancelPendingTouchTap: () => void;
  noteFollowMove: TouchControllerArgs<T>['noteFollowMove'];
  // 編集中か / 編集を終える(編集中に長押ししたとき、メニューを開く前に終えます)。
  isEditing: () => boolean;
  finishEditing: () => void;
  menuArgs: Omit<TouchMenuArgs<T>, 'texts'>;
  // 右クリックのメニューの状態(長押しで開いたときは state.touch がある)と、開いているパネル。
  menuState: ContextMenuSnapshot<T>['state'];
  menuRef: { current: HTMLDivElement | null };
  onCloseMenu: () => void;
  themeClassName: string | undefined;
  slots: GridResolvedSlots;
};

const TouchIcon = ({ name }: { name: TouchIconName }) => (
  <svg className="ssg-touch-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={TOUCH_ICON_PATHS[name]} />
  </svg>
);

const HISTORY_ICONS: Partial<Record<string, TouchIconName>> = { 'ssg-touch-undo': 'undo', 'ssg-touch-redo': 'redo' };

type TouchPanelProps = {
  kind: 'bar' | 'sheet';
  // role="menu" はバーではパネル自身、シートでは中身(見出しと閉じるボタンはメニューの項目ではないので)。
  role: 'menu' | 'dialog';
  ariaLabel: string;
  panelRef: { current: HTMLDivElement | null };
  getAnchor: () => TouchRect | null;
  getShell: () => HTMLElement | null;
  onClose: () => void;
  themeClassName: string | undefined;
  slots: GridResolvedSlots;
  children: ReactNode;
};

// バーとシートの共通の外側(置き場所は core が style へ書く)。
const TouchPanel = ({
  kind,
  role,
  ariaLabel,
  panelRef,
  getAnchor,
  getShell,
  onClose,
  themeClassName,
  slots,
  children,
}: TouchPanelProps) => {
  const [controller] = useState(createTouchPanelController);
  usePortalTokens(panelRef, true, themeClassName, { origin: false });
  useIsomorphicLayoutEffect(() => {
    controller.update({ panel: panelRef.current, kind, getAnchor, getShell, onClose });
  });
  useEffect(() => controller.dispose, [controller]);
  const container = usePopupContainer(true);
  if (container === null) {
    return null;
  }
  return createPortal(
    <div
      ref={panelRef}
      role={role}
      aria-label={ariaLabel}
      aria-orientation={role === 'menu' ? 'horizontal' : undefined}
      tabIndex={-1}
      className={cx('ssg-touch-panel', `ssg-touch-${kind}`, themeClassName, slots.popover?.className)}
      style={slots.popover?.style}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </div>,
    container,
  );
};

type TouchMenuBodyProps = {
  content: TouchMenuContent;
  params: GridContextMenuParams<object>;
  ariaLabel: string;
  texts: { close: string };
  onSelect: (item: GridContextMenuActionItem) => void;
  onClose: () => void;
  slots: GridResolvedSlots;
};

// シートの中身: 切り取り・コピー・貼り付け・消す / 元に戻す・やり直す / 右クリックのメニューの残りの項目。
const TouchSheetBody = ({ content, params, ariaLabel, texts, onSelect, onClose, slots }: TouchMenuBodyProps) => {
  const { renderMenu, renderMenuItem } = usePopupSlots();
  const { quick, history } = content;
  const items = content.items as readonly GridContextMenuItem[];
  const columnKey = params.target.type === 'cell' ? params.target.column.key : null;
  // renderMenu を書いた表では、残りの項目の所を利用側の中身にします(無いときは呼ばない)。
  const drawn =
    renderMenu !== undefined && items.length > 0
      ? renderMenu({
          menu: 'cell',
          title: ariaLabel,
          columnKey,
          items: toContextMenuSlotItems([...items], onClose),
          params,
          close: onClose,
          texts,
        } satisfies GridMenuContext<object>)
      : undefined;

  const renderItem = (item: GridContextMenuItem, index: number) => {
    if (item.kind === 'separator') {
      return null;
    }
    if (item.kind === 'label') {
      return (
        <div key={item.id ?? `label-${index}`} className="ssg-touch-sheet-label" role="presentation">
          {item.label}
        </div>
      );
    }
    if (item.kind === 'custom') {
      return (
        <div key={item.id ?? `custom-${index}`} role="none">
          {item.render({ close: onClose })}
        </div>
      );
    }
    const itemContent = renderMenuItem?.(toContextMenuSlotAction(item, index, onClose), { menu: 'cell', columnKey });
    return (
      <button
        key={item.id ?? `action-${index}`}
        type="button"
        role="menuitem"
        disabled={item.disabled}
        className={cx('ssg-touch-sheet-item', item.danger && 'ssg-touch-sheet-item--danger', slots.menuItem?.className)}
        style={slots.menuItem?.style}
        onClick={() => onSelect(item)}
      >
        {itemContent !== undefined ? (
          itemContent
        ) : (
          <>
            {item.icon !== undefined ? <span className="ssg-touch-sheet-item-icon">{item.icon}</span> : null}
            <span className="ssg-touch-sheet-item-label">{item.label}</span>
          </>
        )}
      </button>
    );
  };

  return (
    <div className="ssg-touch-sheet-body" role="menu" aria-label={ariaLabel}>
      {quick.length > 0 ? (
        <div className="ssg-touch-sheet-quick" role="group">
          {quick.map(({ name, item }) => (
            <button
              key={name}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              className="ssg-touch-sheet-quick-item"
              onClick={() => onSelect(item as GridContextMenuActionItem)}
            >
              <TouchIcon name={name} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
      {history.length > 0 ? (
        <div className="ssg-touch-sheet-history" role="group">
          {history.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              className="ssg-touch-sheet-history-item"
              onClick={() => onSelect(item as GridContextMenuActionItem)}
            >
              <TouchIcon name={HISTORY_ICONS[item.id ?? ''] ?? 'undo'} />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
      {drawn !== undefined
        ? drawn
        : groupTouchMenuItems(items).map((group, groupIndex) => (
            <div key={groupIndex} className="ssg-touch-sheet-group" role="group">
              {group.map(renderItem)}
            </div>
          ))}
    </div>
  );
};

type OpenedMenu<T extends object> = {
  params: GridContextMenuParams<T>;
  // メニューが指す範囲(開いている間に行や列が動いたら付いていく)。
  anchor: ReturnType<typeof createTouchMenuAnchor<T>>;
  expanded: boolean;
};

export function TouchLayer<T extends object>({
  isTouching,
  gridRootRef,
  scrollContainerRef,
  geometry,
  rowModel,
  handleSelection,
  selection,
  activeCell,
  startFill,
  fillTarget,
  startHandleDrag,
  cancelPendingTouchTap,
  noteFollowMove,
  isEditing,
  finishEditing,
  menuArgs,
  menuState,
  menuRef,
  onCloseMenu,
  themeClassName,
  slots,
}: TouchLayerProps<T>) {
  const gridTexts = useFeatureLocaleText<typeof DEFAULT_CONTEXT_MENU_LOCALE_TEXT>();
  const texts = useMemo(() => resolveTouchLocaleText(gridTexts), [gridTexts]);
  const { orderedColumns } = menuArgs;
  const range = useMemo<RangeRect | null>(
    () => resolveTouchHandleRange(handleSelection, geometry.rowCount, orderedColumns.length),
    [handleSelection, geometry.rowCount, orderedColumns.length],
  );
  useController<TouchControllerArgs<T>, TouchController<T>>(createTouchController, {
    gridRootRef,
    scrollContainerRef,
    isTouching,
    geometry,
    range,
    startFill,
    fillTarget,
    startHandleDrag,
    cancelPendingTouchTap,
    noteFollowMove,
    isEditing,
    finishEditing,
    menuRef,
    closeMenu: onCloseMenu,
    onLongPress: (press: TouchPress) => openTouchMenu(press, { ...menuArgs, texts }),
  });

  // 開くたびに、指す範囲を控えてバーから始めます(押せる操作が無ければ最初からシート)。
  const [opened, setOpened] = useState<OpenedMenu<T> | null>(null);
  let current = opened;
  if (menuState?.touch !== undefined && opened?.params !== menuState.params) {
    const params = menuState.params as GridContextMenuParams<T>;
    current = { params, anchor: createTouchMenuAnchor(params, { rowModel, orderedColumns, selection, activeCell }), expanded: false };
    setOpened(current);
  } else if (menuState === null && opened !== null) {
    current = null;
    setOpened(null);
  }
  const getShell = useCallback(() => gridRootRef.current, [gridRootRef]);

  const content = menuState?.touch;
  if (content === undefined || current === null) {
    return null;
  }
  const { params, anchor } = current;
  // 指す行や列が無くなった・選択と別の所を指すことになったら null(置くときに閉じる)。
  const target = anchor({ rowModel, orderedColumns, selection, activeCell });
  const expand = () => setOpened((state) => (state === null ? null : { ...state, expanded: true }));
  const handleSelect = (item: GridContextMenuActionItem) => {
    item.onSelect();
    onCloseMenu();
  };
  const barActions = getTouchBarActions(content);
  const kind = current.expanded || barActions.length === 0 ? 'sheet' : 'bar';
  const ariaLabel = params.target.type === 'rowHeader' ? texts.contextMenuRow : texts.contextMenuCell;
  const panelProps = {
    ariaLabel,
    panelRef: menuRef,
    getAnchor: () => readTouchAnchorRect(target?.range ?? null, geometry, scrollContainerRef.current),
    getShell,
    onClose: onCloseMenu,
    themeClassName,
    slots,
  };
  if (kind === 'bar') {
    return (
      <TouchPanel key="bar" kind="bar" role="menu" {...panelProps}>
        {barActions.map(({ name, item }) => (
          <button
            key={name}
            type="button"
            role="menuitem"
            className="ssg-touch-bar-item"
            onClick={() => handleSelect(item as GridContextMenuActionItem)}
          >
            {item.label}
          </button>
        ))}
        {hasMoreTouchActions(content) ? (
          <button
            type="button"
            role="menuitem"
            aria-haspopup="dialog"
            aria-label={texts.touchMore}
            className="ssg-touch-bar-item ssg-touch-bar-more"
            onClick={expand}
          >
            <TouchIcon name="more" />
          </button>
        ) : null}
      </TouchPanel>
    );
  }
  const moved = target?.moved ?? null;
  const { heading, detail } =
    moved === null ? content : describeMovedTouchTarget(params, moved, content.heading, { ...menuArgs, texts });
  return (
    <TouchPanel key="sheet" kind="sheet" role="dialog" {...panelProps}>
      <div className="ssg-touch-sheet-head" {...{ [TOUCH_SHEET_GRIP_ATTRIBUTE]: '' }}>
        <div className="ssg-touch-sheet-title">
          <div className="ssg-touch-sheet-heading">{heading}</div>
          <div className="ssg-touch-sheet-detail">{detail}</div>
        </div>
        <button type="button" className="ssg-touch-sheet-close" aria-label={texts.touchClose} onClick={onCloseMenu}>
          <TouchIcon name="close" />
        </button>
      </div>
      <TouchSheetBody
        content={content}
        params={params as unknown as GridContextMenuParams<object>}
        ariaLabel={ariaLabel}
        texts={{ close: texts.touchClose }}
        onSelect={handleSelect}
        onClose={onCloseMenu}
        slots={slots}
      />
    </TouchPanel>
  );
}