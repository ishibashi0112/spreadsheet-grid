// 追加(2.10.0 / タッチ操作 touch): 指で触れる端末だけが後から読むかたまりです(view/TouchHost が読む。React 版の
//   view/TouchLayer.tsx と同じ DOM と class)。
//   - つまみ(範囲の左上と右下・フィル)と長押しは core controllers/touchController が受け持ちます(つまみの要素も
//     core が表の中に足す)。
//   - 長押しで開くメニューは、選択のすぐ上の小さなバー(押せる操作 + 「›」)と、「›」で開く下からのシートです。
//     開閉と外側を押して閉じるのは右クリックのメニューと同じ core controllers/contextMenuController、置き場所と
//     シートを下へ引いて閉じるのは core controllers/touchMenuPanels です。
//   - 見た目のクラス(ssg-touch-*)のうち、公開しているのはバー .ssg-touch-bar とシート .ssg-touch-sheet だけです。
import { For, Match, Show, Switch, createMemo, createRenderEffect, createSignal, untrack, type Element as SolidElement } from 'solid-js';
import { Portal } from '@solidjs/web';
import type { ContextMenuSnapshot } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/contextMenuController';
import type { SelectionHandleDrag } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/pointerInteractionsController';
import {
  createTouchController,
  type TouchControllerArgs,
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
import {
  toContextMenuSlotAction,
  toContextMenuSlotItems,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/contextMenuSlot';
import type { DEFAULT_CONTEXT_MENU_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { resolveTouchLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextTouch';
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
import { useFeatureLocaleText } from '../context/localeText';
import { useGridPortal } from '../context/portal';
import { MENU_CONTEXT_KEYS, usePopupSlots } from '../context/popupSlots';
import type {
  CellCoord,
  GridColumn,
  GridContextMenuActionItem,
  GridContextMenuItem,
  GridContextMenuParams,
  GridMenuContext,
  GridResolvedSlots,
  GridSelection,
  RowModel,
} from '../model/gridTypes';
import { connectController } from '../primitives/controller';
import { createLiveObject } from '../primitives/liveObject';
import { createPortalTokens } from '../primitives/portalTokens';
import { callInOwnFrame } from '../primitives/userCallback';

// 文言: グリッドの文言に、この部品だけが使う文言を既定で埋めます(後から読むので機能の localeText には入れていない)。
const createTouchTexts = () => {
  const gridTexts = useFeatureLocaleText<typeof DEFAULT_CONTEXT_MENU_LOCALE_TEXT>();
  return createMemo(() => resolveTouchLocaleText(gridTexts()));
};

// 利用者の onSelect は自分のフレームで呼ぶ(右クリックのメニューと同じ)。
const invokeInOwnFrame = (fn: () => void) => {
  callInOwnFrame(fn);
};

export type TouchLayerProps<T extends object> = {
  // 最後に押したのが指か(view/TouchHost)。
  isTouching: () => boolean;
  gridRootRef: { readonly current: HTMLDivElement | null };
  scrollContainerRef: { readonly current: HTMLDivElement | null };
  geometry: TouchGeometry<T>;
  rowModel: RowModel<T>;
  orderedColumns: readonly GridColumn<T>[];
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
  // 長押ししたときに、その時点の値で作ります(読んだ所が値の変化を追わないように関数で渡す)。
  getMenuArgs: () => Omit<TouchMenuArgs<T>, 'texts'>;
  // 右クリックのメニューの状態(長押しで開いたときは state.touch がある)と、開いているパネル。
  menuState: ContextMenuSnapshot<T>['state'];
  menuRef: { current: HTMLDivElement | null };
  onCloseMenu: () => void;
  themeClassName: string | undefined;
  slots: GridResolvedSlots;
};

export function TouchLayer<T extends object>(props: TouchLayerProps<T>) {
  const texts = createTouchTexts();
  const geometry = createMemo(() => props.geometry);
  const range = createMemo(() =>
    resolveTouchHandleRange(props.handleSelection, geometry().rowCount, props.orderedColumns.length),
  );
  connectController(
    createTouchController<T>(),
    (): TouchControllerArgs<T> => ({
      gridRootRef: props.gridRootRef,
      scrollContainerRef: props.scrollContainerRef,
      isTouching: props.isTouching,
      geometry: geometry(),
      range: range(),
      startFill: props.startFill,
      fillTarget: props.fillTarget,
      startHandleDrag: props.startHandleDrag,
      cancelPendingTouchTap: props.cancelPendingTouchTap,
      noteFollowMove: props.noteFollowMove,
      isEditing: props.isEditing,
      finishEditing: props.finishEditing,
      menuRef: props.menuRef,
      closeMenu: props.onCloseMenu,
      onLongPress: (press) => untrack(() => openTouchMenu(press, { ...props.getMenuArgs(), texts: texts() })),
    }),
    'render',
    'touch',
  );
  // 開くたびにメニューを作り直します(指す範囲を控えて、バーから始める)。右クリックで開いたメニューはここでは描きません。
  const opened = createMemo(() => (props.menuState?.touch === undefined ? null : props.menuState));
  return (
    <Show when={opened()} keyed>
      {(state) => (
        <TouchMenu<T>
          content={state.touch as TouchMenuContent}
          params={state.params}
          geometry={geometry()}
          rowModel={props.rowModel}
          orderedColumns={props.orderedColumns}
          selection={props.selection}
          activeCell={props.activeCell}
          getMenuArgs={props.getMenuArgs}
          gridRootRef={props.gridRootRef}
          scrollContainerRef={props.scrollContainerRef}
          menuRef={props.menuRef}
          onClose={props.onCloseMenu}
          themeClassName={props.themeClassName}
          slots={props.slots}
        />
      )}
    </Show>
  );
}

type TouchMenuProps<T extends object> = {
  // 開いた時点の中身と対象(開いている間は変わらない)。
  content: TouchMenuContent;
  params: GridContextMenuParams<T>;
  onClose: () => void;
} & Pick<
  TouchLayerProps<T>,
  | 'geometry'
  | 'rowModel'
  | 'orderedColumns'
  | 'selection'
  | 'activeCell'
  | 'getMenuArgs'
  | 'gridRootRef'
  | 'scrollContainerRef'
  | 'menuRef'
  | 'themeClassName'
  | 'slots'
>;

function TouchMenu<T extends object>(props: TouchMenuProps<T>) {
  const texts = createTouchTexts();
  const readTable = () => ({
    rowModel: props.rowModel,
    orderedColumns: props.orderedColumns,
    selection: props.selection,
    activeCell: props.activeCell,
  });
  const { content, params, anchor } = untrack(() => ({
    content: props.content,
    params: props.params,
    anchor: createTouchMenuAnchor(props.params, readTable()),
  }));
  // メニューが指す所(開いている間に行や列が動いたら付いていく)。指す行や列が無くなった・選択と別の所を指すことになったら null(置く
  //   ときに閉じる)。
  const target = createMemo(() => anchor(readTable()));
  const title = createMemo(() => {
    const moved = target()?.moved ?? null;
    return moved === null
      ? content
      : describeMovedTouchTarget(params, moved, content.heading, { ...props.getMenuArgs(), texts: texts() });
  });
  const barActions = getTouchBarActions(content);
  // バーから始めます(押せる操作が無ければ最初からシート)。
  const [expanded, setExpanded] = createSignal(barActions.length === 0);
  const ariaLabel = () => (params.target.type === 'rowHeader' ? texts().contextMenuRow : texts().contextMenuCell);
  const handleSelect = (item: GridContextMenuItem) => {
    callInOwnFrame((item as GridContextMenuActionItem).onSelect);
    props.onClose();
  };
  // 指す範囲の今の位置(読んだ値が変わるたびに、パネルを置き直す)。
  const getAnchor = createMemo(() => {
    const geometry = props.geometry;
    const range = target()?.range ?? null;
    const scrollContainerRef = props.scrollContainerRef;
    return () => readTouchAnchorRect(range, geometry, scrollContainerRef.current);
  });
  return (
    <Show
      when={expanded()}
      fallback={
        <TouchPanel
          kind="bar"
          role="menu"
          ariaLabel={ariaLabel()}
          panelRef={props.menuRef}
          getAnchor={getAnchor()}
          gridRootRef={props.gridRootRef}
          onClose={props.onClose}
          themeClassName={props.themeClassName}
          slots={props.slots}
        >
          <For each={barActions}>
            {({ item }) => (
              <button type="button" role="menuitem" class="ssg-touch-bar-item" onClick={() => handleSelect(item)}>
                {item.label}
              </button>
            )}
          </For>
          <Show when={hasMoreTouchActions(content)}>
            <button
              type="button"
              role="menuitem"
              aria-haspopup="dialog"
              aria-label={texts().touchMore}
              class="ssg-touch-bar-item ssg-touch-bar-more"
              onClick={() => setExpanded(true)}
            >
              <TouchIcon name="more" />
            </button>
          </Show>
        </TouchPanel>
      }
    >
      <TouchPanel
        kind="sheet"
        role="dialog"
        ariaLabel={ariaLabel()}
        panelRef={props.menuRef}
        getAnchor={getAnchor()}
        gridRootRef={props.gridRootRef}
        onClose={props.onClose}
        themeClassName={props.themeClassName}
        slots={props.slots}
      >
        <div class="ssg-touch-sheet-head" {...{ [TOUCH_SHEET_GRIP_ATTRIBUTE]: '' }}>
          <div class="ssg-touch-sheet-title">
            <div class="ssg-touch-sheet-heading">{title().heading}</div>
            <div class="ssg-touch-sheet-detail">{title().detail}</div>
          </div>
          <button type="button" class="ssg-touch-sheet-close" aria-label={texts().touchClose} onClick={() => props.onClose()}>
            <TouchIcon name="close" />
          </button>
        </div>
        <TouchSheetBody
          content={content}
          params={params as unknown as GridContextMenuParams<object>}
          ariaLabel={ariaLabel()}
          closeText={texts().touchClose}
          onSelect={handleSelect}
          onClose={props.onClose}
          slots={props.slots}
        />
      </TouchPanel>
    </Show>
  );
}

const TouchIcon = (props: { name: TouchIconName }) => (
  <svg class="ssg-touch-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={TOUCH_ICON_PATHS[props.name]} />
  </svg>
);

type TouchPanelProps = {
  kind: 'bar' | 'sheet';
  // role="menu" はバーではパネル自身、シートでは中身(見出しと閉じるボタンはメニューの項目ではないので)。
  role: 'menu' | 'dialog';
  ariaLabel: string;
  panelRef: { current: HTMLDivElement | null };
  getAnchor: () => TouchRect | null;
  gridRootRef: { readonly current: HTMLElement | null };
  onClose: () => void;
  themeClassName: string | undefined;
  slots: GridResolvedSlots;
  children: SolidElement;
};

// バーとシートの共通の外側(置き場所は core が style へ書く)。
function TouchPanel(props: TouchPanelProps) {
  // 描く場所は開いたときに 1 回決めます(右クリックのメニューと同じ)。
  const container = useGridPortal().container();
  const [panel, setPanel] = createSignal<HTMLDivElement>();
  // メニューの controller の参照(panelRef)は、右クリックの機能が後から届く表(/lazy)では入れ替わるので、追って渡します。
  createRenderEffect(
    () => [props.panelRef, panel() ?? null] as const,
    ([panelRef, node]) => {
      panelRef.current = node;
      return () => {
        if (panelRef.current === node) {
          panelRef.current = null;
        }
      };
    },
    { name: 'touchPanelRef' },
  );
  const element = (
    <Show when={container}>
      {(mount) => (
        <Portal mount={mount()}>
          <div
            ref={setPanel}
            role={props.role}
            aria-label={props.ariaLabel}
            aria-orientation={props.role === 'menu' ? 'horizontal' : undefined}
            tabindex={-1}
            class={['ssg-touch-panel', `ssg-touch-${props.kind}`, props.themeClassName, props.slots.popover?.className]}
            style={props.slots.popover?.style}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            onContextMenu={(event) => event.preventDefault()}
          >
            {props.children}
          </div>
        </Portal>
      )}
    </Show>
  );
  createPortalTokens(panel, () => props.themeClassName, () => null, { origin: false });
  connectController(
    createTouchPanelController(),
    () => {
      const gridRootRef = props.gridRootRef;
      return {
        panel: panel() ?? null,
        kind: props.kind,
        getAnchor: props.getAnchor,
        getShell: () => gridRootRef.current,
        onClose: props.onClose,
      };
    },
    'render',
    'touchPanel',
  );
  return element;
}

const HISTORY_ICONS: Partial<Record<string, TouchIconName>> = { 'ssg-touch-undo': 'undo', 'ssg-touch-redo': 'redo' };

type TouchSheetBodyProps = {
  content: TouchMenuContent;
  params: GridContextMenuParams<object>;
  ariaLabel: string;
  closeText: string;
  onSelect: (item: GridContextMenuItem) => void;
  onClose: () => void;
  slots: GridResolvedSlots;
};

// シートの中身: 切り取り・コピー・貼り付け・消す / 元に戻す・やり直す / 右クリックのメニューの残りの項目。
function TouchSheetBody(props: TouchSheetBodyProps) {
  const popupSlots = usePopupSlots();
  const { quick, history, items, params } = untrack(() => ({
    quick: props.content.quick,
    history: props.content.history as readonly GridContextMenuItem[],
    items: props.content.items as readonly GridContextMenuItem[],
    params: props.params,
  }));
  const columnKey = params.target.type === 'cell' ? params.target.column.key : null;
  // renderMenu を書いた表では、残りの項目の所を利用側の中身にします(項目が無いときは呼ばない)。
  const menuContext = createMemo(
    (): GridMenuContext<object> => ({
      menu: 'cell',
      title: props.ariaLabel,
      columnKey,
      items: toContextMenuSlotItems([...items], props.onClose, invokeInOwnFrame),
      params,
      close: props.onClose,
      texts: { close: props.closeText },
    }),
    { lazy: true },
  );
  const renderMenuFn = createMemo(() => (items.length > 0 ? popupSlots.renderMenu : undefined));
  const liveMenu = createMemo(() =>
    renderMenuFn() ? createLiveObject(MENU_CONTEXT_KEYS, menuContext, { eager: true }) : null,
  );
  const drawn = createMemo(() => {
    const render = renderMenuFn();
    const live = liveMenu();
    return render && live ? render(live) : undefined;
  });
  return (
    <div class="ssg-touch-sheet-body" role="menu" aria-label={props.ariaLabel}>
      <Show when={quick.length > 0}>
        <div class="ssg-touch-sheet-quick" role="group">
          <For each={quick}>
            {({ name, item }) => (
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                class="ssg-touch-sheet-quick-item"
                onClick={() => props.onSelect(item)}
              >
                <TouchIcon name={name} />
                <span>{item.label}</span>
              </button>
            )}
          </For>
        </div>
      </Show>
      <Show when={history.length > 0}>
        <div class="ssg-touch-sheet-history" role="group">
          <For each={history as readonly GridContextMenuActionItem[]}>
            {(item) => (
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                class="ssg-touch-sheet-history-item"
                onClick={() => props.onSelect(item)}
              >
                <TouchIcon name={HISTORY_ICONS[item.id ?? ''] ?? 'undo'} />
                <span>{item.label}</span>
              </button>
            )}
          </For>
        </div>
      </Show>
      <Show
        when={drawn() !== undefined}
        fallback={
          <For each={groupTouchMenuItems(items)}>
            {(group) => (
              <div class="ssg-touch-sheet-group" role="group">
                <For each={group}>
                  {(item, index) => (
                    <TouchSheetItem
                      item={item}
                      index={index()}
                      columnKey={columnKey}
                      onSelect={props.onSelect}
                      onClose={props.onClose}
                      slots={props.slots}
                    />
                  )}
                </For>
              </div>
            )}
          </For>
        }
      >
        {drawn()}
      </Show>
    </div>
  );
}

type TouchSheetItemProps = {
  item: GridContextMenuItem;
  index: number;
  columnKey: string | null;
} & Pick<TouchSheetBodyProps, 'onSelect' | 'onClose' | 'slots'>;

function TouchSheetItem(props: TouchSheetItemProps) {
  const popupSlots = usePopupSlots();
  // 項目は開いている間変わりません(開くたびに作り直す)。
  const item = untrack(() => props.item);
  // renderMenuItem が中身を返したら、ボタンはそのままで中身だけ差し替えます(undefined なら内製の中身)。
  const itemContent = createMemo(() => {
    const render = popupSlots.renderMenuItem;
    return render && (item.kind === undefined || item.kind === 'action')
      ? render(toContextMenuSlotAction(item, props.index, props.onClose, invokeInOwnFrame), {
          menu: 'cell',
          columnKey: props.columnKey,
        })
      : undefined;
  });
  return (
    <Switch
      fallback={
        <button
          type="button"
          role="menuitem"
          disabled={(item as GridContextMenuActionItem).disabled}
          class={[
            'ssg-touch-sheet-item',
            { 'ssg-touch-sheet-item--danger': (item as GridContextMenuActionItem).danger ?? false },
            props.slots.menuItem?.className,
          ]}
          style={props.slots.menuItem?.style}
          onClick={() => props.onSelect(item)}
        >
          <Show
            when={itemContent() !== undefined}
            fallback={
              <>
                <Show when={(item as GridContextMenuActionItem).icon !== undefined}>
                  <span class="ssg-touch-sheet-item-icon">{(item as GridContextMenuActionItem).icon}</span>
                </Show>
                <span class="ssg-touch-sheet-item-label">{(item as GridContextMenuActionItem).label}</span>
              </>
            }
          >
            {itemContent()}
          </Show>
        </button>
      }
    >
      {/* 区切り線は group の切れ目で表すので描きません。 */}
      <Match when={item.kind === 'separator'}>{null}</Match>
      <Match when={item.kind === 'label' ? item : undefined}>
        {(label) => (
          <div class="ssg-touch-sheet-label" role="presentation">
            {label().label}
          </div>
        )}
      </Match>
      <Match when={item.kind === 'custom' ? item : undefined}>
        {(custom) => <div role="none">{custom().render({ close: props.onClose })}</div>}
      </Match>
    </Switch>
  );
}