// 追加(非依存化 ③-13): セル / 行のコンテキストメニュー(完全カスタム項目)の開閉と配置のコントローラです
//   (React 非依存。旧 hooks/useCellContextMenuController の本体を移設)。
//   - open(params, items): フォーカスを外し、右クリック位置をアンカーに配置を決め、window リスナーを付ける。
//   - close(): 状態を消し、リスナーを外し、rAF でグリッド root へフォーカスを戻す。
//   - 開いている間: resize で再配置、scroll(capture)/ 外側 pointerdown / Escape で閉じる。
//   - パネル要素は panelRef({ current })で受け取り、外側判定に使います(view が ref に渡します)。
import type { GridContextMenuItem, GridContextMenuParams } from '../model/gridTypes.unbound';
import { createValueStore } from '../logic/valueStore';
import type { TouchMenuContent } from '../logic/touchMenu';
import {
  blurForPopover,
  focusPanelIfIdle,
  handleMenuKeyNavigation,
  findMenuItems,
  isCustomMenuPanel,
  createPanelResizeWatch,
  MENU_ITEM_SELECTOR,
  createPopoverWindowBindings,
  isInsideGridRoot,
  isFocusInPopupOpenedFromMenu,
  restoreGridFocus,
  type ReadonlyElementRef,
} from './popoverSupport';
import { getActiveElement } from '../utils/shadowDom';

export type CellContextMenuLayout = {
  top: number;
  left: number;
  width: number;
  // 追加(1.2.0 の見直し QH-2): 上にも下にも収まらないときの高さの上限(view が overflow: auto で付ける)。収まるときは undefined。
  maxHeight?: number | undefined;
};

export type CellContextMenuState<T extends object> = {
  params: GridContextMenuParams<T>;
  items: GridContextMenuItem[];
  // 追加(2.10.0 / タッチ操作): セルの長押しで開いたときの中身(小さなバーと下からのシート)。あるとき、メニューの枠と位置は
  //   タッチの部品(view/TouchLayer)が決め、右クリックのメニュー(CellContextMenuPopover)は描きません。layout は null のまま。
  touch?: TouchMenuContent | undefined;
};

export type ContextMenuSnapshot<T extends object> = {
  state: CellContextMenuState<T> | null;
  layout: CellContextMenuLayout | null;
};

export type ContextMenuOpenOptions = {
  focus?: 'panel' | 'firstItem';
  // 追加(2.4.0 の点検 PR-H2): 右クリックで選択(アクティブセル)を移してから開くとき true。端で切れた行 / 列のセルだと、移した
  //   セルを見える所へ出すスクロールが開いた直後に起きるので、そのスクロールでは閉じません(下の revealFrame)。
  selectionMoved?: boolean;
  // 追加(2.10.0 / タッチ操作): 長押しで開くとき、バーとシートの中身。
  touch?: TouchMenuContent | undefined;
};

export type ContextMenuControllerArgs = {
  gridRootRef: ReadonlyElementRef;
};

export type ContextMenuController<T extends object> = {
  update: (args: ContextMenuControllerArgs) => void;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => ContextMenuSnapshot<T>;
  panelRef: { current: HTMLDivElement | null };
  // 変更(1.1.0 / 2026-11-09 実アプリの総点検 AP-33): focus = 開いた後のフォーカスの置き場所。'panel'(既定。右クリック)はパネル
  //   (↓ で先頭、↑ で末尾の項目へ)、'firstItem'(キーボードの Shift+F10 / メニューキー)は先頭の使える項目。
  open: (params: GridContextMenuParams<T>, items: GridContextMenuItem[], options?: ContextMenuOpenOptions) => void;
  close: () => void;
  dispose: () => void;
};

const MENU_WIDTH = 220;
// 追加(1.18.0 の点検 MN6-07 / MN3-02): キーの表示(項目の shortcut)のあるメニューの幅(名前とキーの表示を 1 行に並べる。
//   標準の項目のメニュー。shortcut の無いメニューは 1.17 までと同じ 220px)。
const MENU_WIDTH_WITH_SHORTCUTS = 260;
const VIEWPORT_MARGIN = 8;
// 実測前の見積もり(項目高さ × 件数 + パネルの上下 padding)。
// 変更(1.2.0 の見直し QH-2): 開いた後(次のフレーム)にパネルの実高で置き直します(タッチが主の端末は項目が 44px になり、
//   34px の見積もりのままだと下の項目が画面の外へ出ていた。項目の custom / 区切り / 見出しも高さが違う)。
const ESTIMATED_ITEM_HEIGHT = 34;
const PANEL_VPAD = 16;
// 追加(2.10.0 / タッチ操作): 長押しで開いた直後にスクロールで閉じない時間。編集中のセルから開くと画面のキーボードが閉じ、
//   ブラウザがページを少しずつ戻すスクロールを出します(指は止まっているので、利用者のスクロールではない)。
const TOUCH_OPEN_GRACE_MS = 400;

// 追加(2.4.0 の見直し): 項目の探し方。内製の中身は今までどおり menuitem だけ(getContextMenuItems の custom の項目の中の
//   menuitemradio などは回らない = 2.3.0 と同じ)、renderMenu で描いた中身は選ぶ項目(menuitemradio / menuitemcheckbox)も回ります。
const DEFAULT_CONTEXT_MENU_ITEM = '[role="menuitem"]';
const resolveContextMenuItemSelector = (panel: Element): string =>
  isCustomMenuPanel(panel) ? MENU_ITEM_SELECTOR : DEFAULT_CONTEXT_MENU_ITEM;

export const createContextMenuController = <T extends object,>(): ContextMenuController<T> => {
  let args: ContextMenuControllerArgs | null = null;
  const store = createValueStore<ContextMenuSnapshot<T>>({ state: null, layout: null });
  const panelRef: { current: HTMLDivElement | null } = { current: null };
  let anchorPoint: { x: number; y: number } | null = null;
  let itemCount = 0;
  let menuWidth = MENU_WIDTH;
  let focusFrame: number | null = null;
  const cancelFocusFrame = () => {
    if (focusFrame !== null) {
      cancelAnimationFrame(focusFrame);
      focusFrame = null;
    }
  };

  // 追加(2.4.0 の点検 PR-H2): 選択を移して開いた直後の 2 フレームだけ、スクロールで閉じません。移したアクティブセルを見える所へ
  //   出すスクロール(viewportSyncController)の通知は次のフレームの頭に届きます。それまでは、下の端で切れた行や右の端で
  //   切れた列を右クリックすると、開いたメニューがその通知ですぐ閉じていました(2.0.0 で選択を移すようにしてから)。
  let revealFrame: number | null = null;
  const endReveal = () => {
    if (revealFrame !== null) {
      cancelAnimationFrame(revealFrame);
      revealFrame = null;
    }
  };
  const startReveal = () => {
    endReveal();
    revealFrame = requestAnimationFrame(() => {
      revealFrame = requestAnimationFrame(() => {
        revealFrame = null;
      });
    });
  };

  // 追加(2.10.0 / タッチ操作): 長押しで開いた時刻(開いていない・右クリックで開いたときは null)。
  let touchOpenedAt: number | null = null;

  const setLayout = (next: CellContextMenuLayout | null) => {
    const current = store.getSnapshot();
    if (
      current.layout === next ||
      (current.layout !== null &&
        next !== null &&
        current.layout.top === next.top &&
        current.layout.left === next.left &&
        current.layout.width === next.width &&
        current.layout.maxHeight === next.maxHeight)
    ) {
      return;
    }
    store.setSnapshot({ ...current, layout: next });
  };

  const resizeWatch = createPanelResizeWatch(() => updateLayout());
  const updateLayout = () => {
    if (touchOpenedAt !== null) {
      return;
    }
    if (!anchorPoint) {
      setLayout(null);
      return;
    }
    const panel = panelRef.current;
    const menuHeight = panel
      ? panel.scrollHeight + (panel.offsetHeight - panel.clientHeight)
      : itemCount * ESTIMATED_ITEM_HEIGHT + PANEL_VPAD;
    let left = anchorPoint.x;
    let top = anchorPoint.y;
    const flipTop = anchorPoint.y - menuHeight;
    // 変更(2.4.0): renderMenu で描いた中身の枠は中身の幅なので、描いた後は実際の幅で画面に収めます。
    const customPanel = panel !== null && isCustomMenuPanel(panel) ? panel : null;
    const panelWidth = customPanel !== null ? customPanel.offsetWidth : menuWidth;
    // 描いた中身の大きさが後から変わったら置き直します(閉じるときに外す)。
    resizeWatch.observe(customPanel);
    left = Math.max(VIEWPORT_MARGIN, left);
    left = Math.min(left, window.innerWidth - panelWidth - VIEWPORT_MARGIN);
    const viewportBottom = window.innerHeight - VIEWPORT_MARGIN;
    // 下にはみ出すなら上へ反転。上にも収まらないときは、広い方(下から始めて上端へ寄せる)に置いて高さを抑えます。
    if (top + menuHeight > viewportBottom) {
      top = flipTop;
    }
    top = Math.max(VIEWPORT_MARGIN, top);
    const availableHeight = viewportBottom - top;
    const maxHeight = menuHeight > availableHeight ? Math.max(availableHeight, 0) : undefined;
    setLayout({ top, left, width: menuWidth, maxHeight });
  };

  const closeWith = (restoreFocus: boolean) => {
    cancelFocusFrame();
    endReveal();
    resizeWatch.disconnect();
    store.setSnapshot({ state: null, layout: null });
    anchorPoint = null;
    itemCount = 0;
    touchOpenedAt = null;
    bindings.detach();
    // 変更(1.3.0 の確かめ直し): 項目が開いたツールパネル / 列フィルターにあるフォーカスは動かしません。
    if (args !== null && restoreFocus && !isFocusInPopupOpenedFromMenu(args.gridRootRef)) {
      restoreGridFocus(args.gridRootRef);
    }
  };
  const close = () => closeWith(true);

  const bindings = createPopoverWindowBindings({
    onResize: updateLayout,
    onScroll: (event) => {
      // 追加(2.10.0 / タッチ操作): シートの中のスクロールと、開いた直後のスクロールでは閉じない(TOUCH_OPEN_GRACE_MS)。
      if (touchOpenedAt !== null) {
        const inPanel = event.target instanceof Node && panelRef.current?.contains(event.target) === true;
        if (inPanel || performance.now() - touchOpenedAt < TOUCH_OPEN_GRACE_MS) {
          return;
        }
      }
      if (revealFrame === null) {
        close();
      }
    },
    isInside: (target) => panelRef.current?.contains(target) === true,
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
        close();
        return;
      }
      // 追加(dogfood DF-17): ↓ / ↑ / Home / End で項目を移る(Enter / Space で実行)。Tab はメニューを閉じてグリッドへ戻る。
      const panel = panelRef.current;
      if (!panel || handleMenuKeyNavigation(panel, event, resolveContextMenuItemSelector(panel))) {
        return;
      }
      if (event.key === 'Tab') {
        const active = getActiveElement(panel);
        if (
          !(active instanceof HTMLElement && panel.contains(active)) ||
          active === panel ||
          // 変更(2.4.0): renderMenu で描いた選ぶ項目(menuitemradio など)の上の Tab も閉じる。
          active.matches(resolveContextMenuItemSelector(panel))
        ) {
          event.preventDefault();
          close();
        }
      }
    },
  });

  const open = (params: GridContextMenuParams<T>, items: GridContextMenuItem[], options?: ContextMenuOpenOptions) => {
    blurForPopover(args?.gridRootRef.current ?? null);
    anchorPoint = { x: params.clientX, y: params.clientY };
    itemCount = items.length;
    menuWidth = items.some((item) => item.kind === 'action' && item.shortcut !== undefined)
      ? MENU_WIDTH_WITH_SHORTCUTS
      : MENU_WIDTH;
    const touch = options?.touch;
    touchOpenedAt = touch === undefined ? null : performance.now();
    store.setSnapshot({
      layout: touch === undefined ? store.getSnapshot().layout : null,
      state: touch === undefined ? { params, items } : { params, items, touch },
    });
    updateLayout();
    bindings.attach();
    endReveal();
    if (options?.selectionMoved === true) {
      startReveal();
    }
    // 追加(1.1.0 / AP-33): 描かれた後(次のフレーム)にフォーカスを移します。それまでに ↓ などで項目へ移っていれば何もしません。
    cancelFocusFrame();
    const focusMode = options?.focus ?? 'panel';
    focusFrame = requestAnimationFrame(() => {
      focusFrame = null;
      // 追加(1.2.0 の見直し QH-2): 描かれたパネルの実高で置き直します。
      updateLayout();
      const panel = panelRef.current;
      if (panel === null || panel.contains(getActiveElement(panel))) {
        return;
      }
      if (focusMode === 'firstItem') {
        const first = findMenuItems(panel, resolveContextMenuItemSelector(panel))[0];
        if (first !== undefined) {
          first.focus({ preventScroll: true });
          return;
        }
      }
      focusPanelIfIdle(panel, args?.gridRootRef.current ?? null);
    });
  };

  return {
    update: (next) => {
      args = next;
      // 追加(2.8.1 / V4-01): <Activity> で隠す前に開いていたら、見せたときに閉じます(suspend の説明を参照)。
      if (bindings.takeSuspended()) {
        closeWith(false);
      }
    },
    subscribe: store.subscribe,
    getSnapshot: store.getSnapshot,
    panelRef,
    open,
    close,
    dispose: () => {
      cancelFocusFrame();
      endReveal();
      bindings.suspend();
    },
  };
};