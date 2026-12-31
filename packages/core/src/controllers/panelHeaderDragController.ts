// 追加(非依存化 ③-4): 独立パネル(ツールパネル等)のヘッダーを掴んで移動するドラッグのコントローラです
//   (React 非依存。旧 hooks/usePanelHeaderDrag の本体を移設)。pointerdown で開始判定を行い、
//   window の pointermove / pointerup / pointercancel を pointerId でフィルタして追従します
//   (仮想化 DOM 上のドラッグは window リスナ + pointerId が作法。CLAUDE.md 参照)。
//   位置の clamp・保持はコントローラの外(useToolPanelController の onPanelMove)の責務です。
export type PanelHeaderDragPointerDown = {
  button: number;
  pointerId: number;
  clientX: number;
  clientY: number;
  target: EventTarget | null;
  preventDefault: () => void;
};

export type PanelHeaderDragStartArgs = {
  // 現在のパネル位置(null = 未配置 → 開始しない)。
  layout: { top: number; left: number } | null;
  onMove: (top: number, left: number) => void;
};

export type PanelHeaderDragController = {
  // pointerdown から開始します(主ボタン以外 / フォーム部品上 / 未配置 / ドラッグ中は無視して false)。
  startFromPointerDown: (
    event: PanelHeaderDragPointerDown,
    args: PanelHeaderDragStartArgs,
  ) => boolean;
  isActive: () => boolean;
  // 進行中のドラッグを中断し window リスナを外します(アンマウント時)。
  dispose: () => void;
};

// 追加(2.12.0 / WCAG 2.1.1・2.5.7): ヘッダーを引かずにパネルを動かします(見出しのボタン)。押すと画面の反対側へ、
//   ボタンの上の矢印キーで少しずつ。位置は onMove の先(toolPanelController の move)が画面の中へ収めます。
type PanelBox = { top: number; left: number; width: number };
const PANEL_KEY_STEP = 40;
const PANEL_MOVE_MIN_ROOM = 64;
const PANEL_MOVE_KEYS: Readonly<Record<string, readonly [top: number, left: number]>> = {
  ArrowUp: [-PANEL_KEY_STEP, 0],
  ArrowDown: [PANEL_KEY_STEP, 0],
  ArrowLeft: [0, -PANEL_KEY_STEP],
  ArrowRight: [0, PANEL_KEY_STEP],
};

// スマートフォンのように左右の余りが無い画面では、ボタンを出しません。
export const canMovePanelAside = (layout: PanelBox): boolean => window.innerWidth - layout.width >= PANEL_MOVE_MIN_ROOM;

export const movePanelAside = (layout: PanelBox, onMove: PanelHeaderDragStartArgs['onMove']): void => {
  onMove(layout.top, layout.left + layout.width / 2 > window.innerWidth / 2 ? 0 : window.innerWidth);
};

export const movePanelByKey = (
  event: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'preventDefault'>,
  layout: PanelBox,
  onMove: PanelHeaderDragStartArgs['onMove'],
): void => {
  const step = PANEL_MOVE_KEYS[event.key];
  if (step === undefined || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return;
  }
  event.preventDefault();
  onMove(layout.top + step[0], layout.left + step[1]);
};

// ドラッグ開始を抑止する要素(ヘッダー内の操作部品)。
const INTERACTIVE_SELECTOR = 'button, input, select, textarea';

export const createPanelHeaderDragController = (): PanelHeaderDragController => {
  let cleanup: (() => void) | null = null;

  const startFromPointerDown = (
    event: PanelHeaderDragPointerDown,
    { layout, onMove }: PanelHeaderDragStartArgs,
  ): boolean => {
    if (event.button !== 0 || layout === null || cleanup !== null) {
      return false;
    }
    const target = event.target;
    if (target instanceof Element && target.closest(INTERACTIVE_SELECTOR)) {
      return false;
    }
    event.preventDefault();

    const session = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTop: layout.top,
      startLeft: layout.left,
    };

    const handleWindowPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== session.pointerId) {
        return;
      }
      onMove(
        session.startTop + (e.clientY - session.startY),
        session.startLeft + (e.clientX - session.startX),
      );
    };
    const handleWindowPointerEnd = (e: PointerEvent) => {
      if (e.pointerId !== session.pointerId) {
        return;
      }
      cleanup?.();
    };

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerEnd);
    window.addEventListener('pointercancel', handleWindowPointerEnd);
    cleanup = () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerEnd);
      window.removeEventListener('pointercancel', handleWindowPointerEnd);
      cleanup = null;
    };
    return true;
  };

  return {
    startFromPointerDown,
    isActive: () => cleanup !== null,
    dispose: () => {
      cleanup?.();
    },
  };
};