// 追加(非依存化 ③-14): 列メニュー(ヘッダーの ⋮ / 右クリック)の開閉と配置のコントローラです
//   (React 非依存。旧 hooks/useColumnMenuController の本体を移設)。
//   - アンカーは「ボタン要素」(⋮ から開く。配置はボタン矩形基準、消えたら閉じる)または「座標」
//     (右クリック。スクロールで閉じる)。
//   - 開いている間: resize / scroll で再配置(座標アンカーの scroll は閉じる)、外側 pointerdown / Escape で
//     閉じる。パネルの実高は panelRef の scrollHeight から取り、開いた直後の rAF で再測定します。
//   - タッチは pointerdown では開かず、同じボタンの click で開きます(タッチの pointerdown → click の
//     順序で二重に開かないため)。
//   - イベントは構造的型で受けます(React 合成イベント / ネイティブどちらも可)。
import type { GridColumn } from '../model/gridTypes.unbound';
import { createValueStore } from '../logic/valueStore';
import {
  blurForPopover,
  createPopoverWindowBindings,
  focusPanelIfIdle,
  handleMenuKeyNavigation,
  findMenuItems,
  isCustomMenuPanel,
  createPanelResizeWatch,
  MENU_ITEM_SELECTOR,
  isInsideGridRoot,
  isFocusInPopupOpenedFromMenu,
  restoreGridFocus,
  type ReadonlyElementRef,
} from './popoverSupport';
import { resolveFocusWrapTarget } from '../logic/focusCycle';
import { getActiveElement } from '../utils/shadowDom';

export type ColumnMenuLayout = {
  top: number;
  left: number;
  width: number;
  maxHeight?: number;
};

export type ColumnMenuSnapshot = {
  columnKey: string | null;
  layout: ColumnMenuLayout | null;
  // 追加(2.12.0 / アクセシビリティ): 「列の幅…」を選んだ後の、幅を打つ欄を出しているか(項目の代わりに出す)。
  widthOpen?: boolean | undefined;
};

export type ColumnMenuControllerArgs<T extends object> = {
  visibleColumns: GridColumn<T>[];
  enableColumnMenu: boolean;
  gridRootRef: ReadonlyElementRef;
};

export type MenuButtonPointerEvent = {
  button: number;
  pointerType: string;
  currentTarget: HTMLButtonElement;
  preventDefault: () => void;
  stopPropagation: () => void;
};
export type MenuButtonClickEvent = {
  currentTarget: HTMLButtonElement;
  // 追加(別視点のレビュー): 0 ならキーボード / 支援技術からの click(ポインタの押下を伴わない)。
  detail: number;
  preventDefault: () => void;
  stopPropagation: () => void;
};
export type MenuContextEvent = {
  clientX: number;
  clientY: number;
  preventDefault: () => void;
  stopPropagation: () => void;
};

export type ColumnMenuController<T extends object> = {
  update: (args: ColumnMenuControllerArgs<T>) => void;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => ColumnMenuSnapshot;
  panelRef: { current: HTMLDivElement | null };
  openFromButton: (column: GridColumn<T>, event: MenuButtonPointerEvent) => void;
  openFromButtonClick: (column: GridColumn<T>, event: MenuButtonClickEvent) => void;
  openFromContextMenu: (column: GridColumn<T>, event: MenuContextEvent) => void;
  // 追加(別視点のレビュー): キーボード(アクティブセルの Alt+↓)で開きます。anchor は列の見出しのセル(その下に出す)。
  //   開いた後に先頭の項目へフォーカスを移します。
  openFromKeyboard: (column: GridColumn<T>, anchor: HTMLElement) => void;
  // 追加(2.12.0 / アクセシビリティ): 開いているメニューの中身を、幅を打つ欄に替えます(その間は表がスクロールしても閉じも
  //   動きもしない = 幅を変えるたびに ⋮ ボタンについて動くと、続けて押せないため)。Escape は onCancel を呼んでから閉じます。
  openWidth: (onCancel: () => void) => void;
  close: () => void;
  dispose: () => void;
};

// 変更(1.0.2 / 2026-11-09 実アプリの総点検 H-10): 200 → 220px。日本語の「すべての列の幅を自動調整」(12 字)が 2 行に
//   折り返し、その項目だけ高さが 44px になっていました(右クリックメニューと同じ幅)。
const MENU_WIDTH = 220;
// 追加(別視点のレビュー): キーボードで移る項目(列メニューの項目は role を持たないのでクラスで探す)。
const COLUMN_MENU_ITEM = '.ssg-menu-item';
// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): renderMenu で中身を描いたパネルでは項目を role で探します(描いた中身には
//   グリッドのクラスが付かない)。内製の中身は今までどおりクラスで探す(閉じるボタン .ssg-menu-close-btn は ↑ ↓ で通らない)。
const resolveItemSelector = (panel: HTMLElement): string =>
  isCustomMenuPanel(panel) ? MENU_ITEM_SELECTOR : COLUMN_MENU_ITEM;
const VIEWPORT_MARGIN = 8;
const OFFSET_Y = 6;
// パネル実測前の見積もり高さ(全項目表示時)。
const ESTIMATED_MENU_HEIGHT = 289;

export const createColumnMenuController = <T extends object,>(): ColumnMenuController<T> => {
  let args: ColumnMenuControllerArgs<T> | null = null;
  const store = createValueStore<ColumnMenuSnapshot>({ columnKey: null, layout: null });
  const panelRef: { current: HTMLDivElement | null } = { current: null };
  let anchorButton: HTMLElement | null = null;
  // 追加(別視点のレビュー): キーボードで開いたとき、開いた後(実高を測る rAF)に先頭の項目へフォーカスを移す印。
  let focusFirstItem = false;
  let anchorPoint: { x: number; y: number } | null = null;
  // ⋮ ボタンの押下(pointerdown)の控え。開くのは続く click で、この押下で閉じたときはその click で開き直しません。
  let pressed: { button: HTMLButtonElement; closed: boolean } | null = null;
  let measureFrame: number | null = null;
  // 幅を打つ欄を出している間だけ持つ、Escape で幅を戻す関数。
  let cancelWidth: (() => void) | null = null;

  const setLayout = (next: ColumnMenuLayout | null) => {
    const current = store.getSnapshot();
    const prev = current.layout;
    if (
      prev === next ||
      (prev !== null &&
        next !== null &&
        prev.top === next.top &&
        prev.left === next.left &&
        prev.width === next.width &&
        prev.maxHeight === next.maxHeight)
    ) {
      return;
    }
    store.setSnapshot({ ...current, layout: next });
  };

  // 状態を消してリスナーを外します(フォーカス復帰なし。アンカー消失時と dispose で使用)。
  const clearOpenState = () => {
    if (measureFrame !== null) {
      cancelAnimationFrame(measureFrame);
      measureFrame = null;
    }
    resizeWatch.disconnect();
    bindings.detach();
    cancelWidth = null;
    store.setSnapshot({ columnKey: null, layout: null });
  };

  const resizeWatch = createPanelResizeWatch(() => updateLayout());
  const updateLayout = () => {
    if (store.getSnapshot().columnKey === null) {
      setLayout(null);
      return;
    }
    let top: number;
    let left: number;
    let flipTop: number;
    const panel = panelRef.current;
    const menuHeight = panel
      ? panel.scrollHeight + (panel.offsetHeight - panel.clientHeight)
      : ESTIMATED_MENU_HEIGHT;
    // 追加(2.4.0): renderMenu で描いた中身の枠は中身の幅なので、描いた後は実際の幅で置きます(右端をボタンにそろえる・画面に収める)。
    const customPanel = panel !== null && isCustomMenuPanel(panel) ? panel : null;
    const panelWidth = customPanel !== null ? customPanel.offsetWidth : MENU_WIDTH;
    // 描いた中身の大きさが後から変わったら置き直します(閉じるときに外す)。
    resizeWatch.observe(customPanel);

    if (anchorButton) {
      if (!anchorButton.isConnected) {
        // アンカーのボタンが消えた(列の非表示 / 仮想化のアンマウント等)→ 閉じる(フォーカス復帰なし)。
        anchorButton = null;
        clearOpenState();
        return;
      }
      const anchorRect = anchorButton.getBoundingClientRect();
      left = anchorRect.right - panelWidth;
      top = anchorRect.bottom + OFFSET_Y;
      flipTop = anchorRect.top - menuHeight - OFFSET_Y;
    } else if (anchorPoint) {
      left = anchorPoint.x;
      top = anchorPoint.y;
      flipTop = anchorPoint.y - menuHeight;
    } else {
      setLayout(null);
      return;
    }

    left = Math.max(VIEWPORT_MARGIN, left);
    left = Math.min(left, window.innerWidth - panelWidth - VIEWPORT_MARGIN);
    const viewportBottom = window.innerHeight - VIEWPORT_MARGIN;
    if (top + menuHeight > viewportBottom && flipTop >= VIEWPORT_MARGIN) {
      top = flipTop;
    }
    top = Math.max(VIEWPORT_MARGIN, top);
    const availableHeight = viewportBottom - top;
    const maxHeight =
      menuHeight > availableHeight ? Math.max(availableHeight, 0) : undefined;
    setLayout({ top, left, width: MENU_WIDTH, maxHeight });
  };

  const closeWith = (restoreFocus: boolean) => {
    // 開いていないときはフォーカスも動かしません(カード表示への切り替えなど、開いているかを見ずに呼ばれる)。
    if (store.getSnapshot().columnKey === null) {
      return;
    }
    clearOpenState();
    anchorButton = null;
    anchorPoint = null;
    // 変更(1.3.0 の確かめ直し): 項目が開いたツールパネル / 列フィルターにあるフォーカスは動かしません。
    if (args !== null && restoreFocus && !isFocusInPopupOpenedFromMenu(args.gridRootRef)) {
      restoreGridFocus(args.gridRootRef);
    }
  };
  const close = () => closeWith(true);

  const bindings = createPopoverWindowBindings({
    onResize: updateLayout,
    onScroll: (event) => {
      // 変更(1.1.0 の確かめ直しの見直し): メニュー自身のスクロール(画面に収まらないときのホイール / ↓ / 項目の下に開いた
      //   「列の固定」の小メニューを見せるスクロール)では閉じも動きもしません(右クリックで開いたメニューが閉じていた)。
      if (cancelWidth !== null || (event.target instanceof Node && panelRef.current?.contains(event.target))) {
        return;
      }
      if (anchorPoint) {
        close();
        return;
      }
      updateLayout();
    },
    isInside: (target) =>
      panelRef.current?.contains(target) === true ||
      anchorButton?.contains(target) === true,
    // グリッド外を押して閉じたときは押下先にフォーカスを残します(監査 C-3)。
    onOutsidePointerDown: (target) =>
      closeWith(args !== null && isInsideGridRoot(args.gridRootRef, target)),
    // 追加(段階 2 DF-23): グリッドが隠れたら閉じます(隠れたグリッドへフォーカスは戻さない)。
    getGridRoot: () => args?.gridRootRef.current ?? null,
    onGridHidden: () => closeWith(false),
    // 追加(1.3.0 / S6-21): 別のグリッドのポップアップが開いたら閉じます(押した先にフォーカスを残す)。
    onOtherGridPopupOpen: () => closeWith(false),
    onKeyDown: (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelWidth?.();
        close();
        return;
      }
      if (cancelWidth !== null) {
        // 幅を打つ欄の間は項目の移動をせず、Tab を欄とボタンの中で回します。
        const box = panelRef.current;
        const target =
          event.key === 'Tab' && box !== null ? resolveFocusWrapTarget(box, getActiveElement(box), event.shiftKey) : null;
        if (target !== null) {
          event.preventDefault();
          target.focus();
        }
        return;
      }
      // 追加(別視点のレビュー): ↓ / ↑ / Home / End で項目を移る(Enter / Space で実行。右クリックメニューと同じ)。
      //   項目にフォーカスがあるときの Tab はメニューを閉じてグリッドへ戻ります。
      const panel = panelRef.current;
      if (!panel || handleMenuKeyNavigation(panel, event, resolveItemSelector(panel))) {
        return;
      }
      const active = getActiveElement(panel);
      if (
        event.key === 'Tab' &&
        active instanceof HTMLElement &&
        (active === panel || (active.matches(resolveItemSelector(panel)) && panel.contains(active)))
      ) {
        event.preventDefault();
        close();
      }
    },
  });

  // 状態を立てて配置し、rAF で実高を再測定、リスナーを付けます(旧 open 系 + effect に相当)。
  const openInternal = (columnKey: string) => {
    cancelWidth = null;
    store.setSnapshot({ ...store.getSnapshot(), columnKey, widthOpen: false });
    updateLayout();
    if (measureFrame !== null) {
      cancelAnimationFrame(measureFrame);
    }
    measureFrame = requestAnimationFrame(() => {
      measureFrame = null;
      updateLayout();
      if (focusFirstItem) {
        focusFirstItem = false;
        const panel = panelRef.current;
        // 変更(2.4.0): 描いた中身では role で探し、使えない項目は飛ばす(内製の中身は今までどおり先頭の項目)。
        if (panel !== null) {
          (isCustomMenuPanel(panel)
            ? findMenuItems(panel)[0]
            : (panel.querySelector<HTMLElement>(COLUMN_MENU_ITEM) ?? undefined)
          )?.focus();
        }
      } else {
        // 追加(1.1.0 / 2026-11-09 実アプリの総点検 AP-33): マウスで開いたときはパネル(role="menu")にフォーカスを置きます
        //   (これまでは body のままで、支援技術にメニューが開いたことが伝わらなかった)。↓ で先頭、↑ で末尾の項目へ移るのは同じ。
        focusPanelIfIdle(panelRef.current, args?.gridRootRef.current ?? null);
      }
    });
    bindings.attach();
  };

  const openAtButton = (column: GridColumn<T>, button: HTMLElement, fromKeyboard = false) => {
    blurForPopover(args?.gridRootRef.current ?? null);
    anchorButton = button;
    anchorPoint = null;
    focusFirstItem = fromKeyboard;
    openInternal(column.key);
  };

  const openFromButton = (column: GridColumn<T>, event: MenuButtonPointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (!args?.enableColumnMenu || event.button !== 0) {
      return;
    }
    const button = event.currentTarget;
    const isOpenHere = store.getSnapshot().columnKey === column.key && anchorButton === button;
    // 変更(2.12.0 / アクセシビリティ、WCAG 2.5.2): マウスでも押した瞬間には開かず、離したとき(click)に開きます(タッチは前から)。
    //   押したまま外へずらして離せば、開かずにやめられます。
    pressed = { button, closed: isOpenHere };
    if (isOpenHere) {
      close();
    }
  };

  const openFromButtonClick = (column: GridColumn<T>, event: MenuButtonClickEvent) => {
    // detail が 0 の click(支援技術・キーボード)は、押した控えを使いません(閉じるために押し、ボタンの外で離した控えが残っていると、
    //   次の 1 回を無視していた)。
    const press = pressed?.button === event.currentTarget && event.detail !== 0 ? pressed : null;
    pressed = null;
    if (!args?.enableColumnMenu || press?.closed) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    // 変更(別視点のレビュー): ポインタの押下を伴わない click(支援技術の仮想カーソル・キーボードなど。detail が 0)では、開いた後に
    //   先頭の項目へフォーカスを移します。
    openAtButton(column, event.currentTarget, press === null && event.detail === 0);
  };

  const openFromContextMenu = (column: GridColumn<T>, event: MenuContextEvent) => {
    if (!args?.enableColumnMenu) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    blurForPopover(args.gridRootRef.current);
    anchorButton = null;
    anchorPoint = { x: event.clientX, y: event.clientY };
    focusFirstItem = false;
    openInternal(column.key);
  };

  const openFromKeyboard = (column: GridColumn<T>, anchor: HTMLElement) => {
    if (args?.enableColumnMenu) {
      openAtButton(column, anchor, true);
    }
  };

  const openWidth = (onCancel: () => void) => {
    const snapshot = store.getSnapshot();
    if (snapshot.columnKey === null) {
      return;
    }
    cancelWidth = onCancel;
    store.setSnapshot({ ...snapshot, widthOpen: true });
    // 描き替わった後(次のフレーム)に高さを測り直し、欄にフォーカスを移します。
    requestAnimationFrame(() => {
      if (cancelWidth !== onCancel) {
        return;
      }
      updateLayout();
      const input = panelRef.current?.querySelector('input');
      input?.focus({ preventScroll: true });
      input?.select();
    });
  };

  return {
    update: (next) => {
      args = next;
      // 追加(2.8.1 / V4-01): <Activity> で隠す前に開いていたら、見せたときに閉じます(suspend の説明を参照)。
      if (bindings.takeSuspended()) {
        clearOpenState();
      }
    },
    subscribe: store.subscribe,
    getSnapshot: store.getSnapshot,
    panelRef,
    openFromButton,
    openFromButtonClick,
    openFromContextMenu,
    openFromKeyboard,
    openWidth,
    close,
    dispose: () => {
      if (measureFrame !== null) {
        cancelAnimationFrame(measureFrame);
        measureFrame = null;
      }
      bindings.suspend();
    },
  };
};