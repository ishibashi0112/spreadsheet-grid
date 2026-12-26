// 追加(2.10.0 / タッチ操作 touch): 長押しで開く小さなバーと下からのシートの、画面の上の置き方です(フレームワーク非依存)。
//   中身は view/TouchLayer が描き、ここは描いた要素へ位置と大きさを書きます(中身の大きさ・画面の大きさが変わったら置き直す)。
//   - バー: 選んだセルのすぐ上(入らなければ下)。logic/touchMenu の placeTouchBar。
//   - シート: 画面の下の端。選んだセルが隠れるときは、開いている間だけ表(.ssg-shell)を上へずらします(横向きのスマホでは横の端に
//     置いて、表は動かさない)。見出しを下へ引くと閉じる。
//   画面は、拡大や画面のキーボードで狭まった見えている所(visualViewport)です。
import { resolveElementScale } from '../logic/elementScale';
import { placeTouchBar, resolveTouchSheetShift, resolveTouchSheetSize, type TouchRect } from '../logic/touchMenu';
import { syncPopupOrigin } from '../utils/popupContainer';
import { getActiveElement } from '../utils/shadowDom';

const SHEET_CLOSE_DRAG_PX = 70;

const getVisibleScreen = (): TouchRect => {
  const viewport = window.visualViewport;
  if (!viewport) {
    return { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  }
  return {
    left: viewport.offsetLeft,
    top: viewport.offsetTop,
    right: viewport.offsetLeft + viewport.width,
    bottom: viewport.offsetTop + viewport.height,
  };
};

// 画面の大きさ・拡大の位置・中身の大きさが変わるたびに place を呼びます(最初の 1 回は呼び出し側)。スクロールでも呼ぶのは、開いた
//   直後だけは閉じずに付いていくため(端で切れたセルへ選択が移ると、そのセルを見える所へ出すスクロールが起きる)。
const watchPlacement = (panel: HTMLElement, place: () => void): (() => void) => {
  const viewport = window.visualViewport ?? null;
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
  observer?.observe(panel);
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, { capture: true, passive: true });
  viewport?.addEventListener('resize', place);
  viewport?.addEventListener('scroll', place);
  return () => {
    observer?.disconnect();
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, { capture: true });
    viewport?.removeEventListener('resize', place);
    viewport?.removeEventListener('scroll', place);
  };
};

const setPx = (element: HTMLElement, name: 'left' | 'top' | 'width' | 'maxWidth' | 'maxHeight', value: number) => {
  const text = `${Math.round(value)}px`;
  if (element.style[name] !== text) {
    element.style[name] = text;
  }
};

type MountedPanel = { place: () => void; dispose: () => void };

export type TouchPanelOptions = {
  // メニューが指す範囲の、見えている所(画面の座標)。指す行や列が無くなったら null。
  getAnchor: () => TouchRect | null;
  // シートで上へずらす表(.ssg-shell)。
  getShell: () => HTMLElement | null;
  onClose: () => void;
};

const mountTouchBar = (panel: HTMLElement, { getAnchor, onClose }: TouchPanelOptions): MountedPanel => {
  let placedOnce = false;
  const place = () => {
    const anchor = getAnchor();
    // 開いている間に指すセルが動いて見えなくなったら、バーは何も指さないので閉じます(開いたときは、押したセルが見えている)。
    const hidden = anchor === null || anchor.bottom - anchor.top < 1 || anchor.right - anchor.left < 1;
    if (anchor === null || (hidden && placedOnce)) {
      onClose();
      return;
    }
    placedOnce = true;
    const screen = getVisibleScreen();
    // 狭い画面では中を横に流せるように、幅を画面に収めます。
    setPx(panel, 'maxWidth', Math.max(screen.right - screen.left - 16, 0));
    const placed = placeTouchBar(anchor, { width: panel.offsetWidth, height: panel.offsetHeight }, screen);
    setPx(panel, 'left', placed.left);
    setPx(panel, 'top', placed.top);
    panel.style.transformOrigin = `${Math.round(placed.tip)}px ${placed.below ? '0' : '100%'}`;
    syncPopupOrigin(panel);
  };
  place();
  return { place, dispose: watchPlacement(panel, place) };
};

// シートを下へ引いて閉じる所(見出し)の印。
export const TOUCH_SHEET_GRIP_ATTRIBUTE = 'data-ssg-touch-sheet-grip';

const mountTouchSheet = (panel: HTMLElement, { getAnchor, getShell, onClose }: TouchPanelOptions): MountedPanel => {
  const shell = getShell();

  // 量は画面の px。祖先の transform: scale() の中では、書く値(レイアウトの px)を倍率で割ります。
  const shiftShell = (shift: number, clip: number, scale: number) => {
    if (shell === null) {
      return;
    }
    shell.classList.toggle('ssg-shell--touch-shifted', shift > 0);
    shell.style.translate = shift > 0 ? `0 ${-shift / scale}px` : '';
    shell.style.clipPath = shift > 0 ? `inset(${clip / scale}px 0 0 0)` : '';
  };

  const place = () => {
    const screen = getVisibleScreen();
    const anchor = getAnchor();
    const size = resolveTouchSheetSize(screen, anchor);
    setPx(panel, 'left', size.left);
    setPx(panel, 'width', size.width);
    setPx(panel, 'maxHeight', size.maxHeight);
    const top = screen.bottom - panel.offsetHeight;
    setPx(panel, 'top', top);
    syncPopupOrigin(panel);
    if (anchor === null) {
      onClose();
      return;
    }
    if (shell === null) {
      return;
    }
    if (size.beside) {
      shiftShell(0, 0, 1);
      return;
    }
    // 表の今の見た目の位置から、もうずらしている量(動いている途中の値も)を除いた位置で決めます。
    const shellRect = shell.getBoundingClientRect();
    const scale = resolveElementScale(shell, shellRect).y;
    const moved = readTranslateY(shell) * scale;
    const { shift, clip } = resolveTouchSheetShift(
      { ...anchor, top: anchor.top - moved, bottom: anchor.bottom - moved },
      top,
      shellRect.top - moved,
      screen,
    );
    shiftShell(shift, clip, scale);
  };
  place();
  const unwatch = watchPlacement(panel, place);
  // バーの「›」を押したフォーカスはバーと一緒に消えるので、シートへ移します。
  if (!panel.contains(getActiveElement(panel))) {
    panel.focus({ preventScroll: true });
  }

  // ── 見出しを下へ引いて閉じる ──
  let pull: { pointerId: number; y: number; distance: number } | null = null;
  const handleDown = (event: PointerEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    const onGrip = target !== null && target.closest(`[${TOUCH_SHEET_GRIP_ATTRIBUTE}]`) !== null;
    if (!event.isPrimary || event.button !== 0 || !onGrip || target.closest('button') !== null) {
      return;
    }
    pull = { pointerId: event.pointerId, y: event.clientY, distance: 0 };
  };
  const handleMove = (event: PointerEvent) => {
    if (pull === null || event.pointerId !== pull.pointerId) {
      return;
    }
    pull.distance = Math.max(0, event.clientY - pull.y);
    panel.classList.add('ssg-touch-sheet--pulling');
    panel.style.transform = `translateY(${Math.round(pull.distance)}px)`;
  };
  const endPull = (event: PointerEvent) => {
    if (pull === null || event.pointerId !== pull.pointerId) {
      return;
    }
    const closes = event.type === 'pointerup' && pull.distance > SHEET_CLOSE_DRAG_PX;
    pull = null;
    panel.classList.remove('ssg-touch-sheet--pulling');
    panel.style.transform = '';
    if (closes) {
      onClose();
    }
  };
  panel.addEventListener('pointerdown', handleDown);
  window.addEventListener('pointermove', handleMove);
  window.addEventListener('pointerup', endPull);
  window.addEventListener('pointercancel', endPull);

  return {
    place,
    dispose: () => {
      unwatch();
      panel.removeEventListener('pointerdown', handleDown);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', endPull);
      window.removeEventListener('pointercancel', endPull);
      panel.classList.remove('ssg-touch-sheet--pulling');
      panel.style.transform = '';
      shiftShell(0, 0, 1);
    },
  };
};

export type TouchPanelArgs = TouchPanelOptions & {
  // 開いているバーかシートの要素(閉じていれば null)と、どちらか。
  panel: HTMLElement | null;
  kind: 'bar' | 'sheet';
};

export type TouchPanelController = {
  // 描くたびに呼びます(同じ要素なら置き直すだけ)。
  update: (args: TouchPanelArgs) => void;
  dispose: () => void;
};

export const createTouchPanelController = (): TouchPanelController => {
  let args: TouchPanelArgs | null = null;
  let mounted: (MountedPanel & { panel: HTMLElement; kind: 'bar' | 'sheet' }) | null = null;
  const options: TouchPanelOptions = {
    getAnchor: () => args?.getAnchor() ?? null,
    getShell: () => args?.getShell() ?? null,
    onClose: () => args?.onClose(),
  };
  const unmount = () => {
    mounted?.dispose();
    mounted = null;
  };
  return {
    update: (next) => {
      args = next;
      if (next.panel !== null && mounted?.panel === next.panel && mounted.kind === next.kind) {
        mounted.place();
        return;
      }
      unmount();
      if (next.panel !== null) {
        const mount = next.kind === 'bar' ? mountTouchBar : mountTouchSheet;
        mounted = { ...mount(next.panel, options), panel: next.panel, kind: next.kind };
      }
    },
    dispose: () => {
      unmount();
      args = null;
    },
  };
};

// 要素の translate の今の縦の値(動いている途中の値も)。
function readTranslateY(element: HTMLElement): number {
  const value = window.getComputedStyle(element).getPropertyValue('translate');
  const y = Number.parseFloat(value.split(' ')[1] ?? '');
  return Number.isFinite(y) ? y : 0;
}