// 追加(2.10.0 / カード表示 view="cards"): 1 件の編集画面の DOM の動きです(React 版・Solid 版で共通。描くのは両版の view/CardForm)。
//   - 右へ払うと一覧へ戻る(swipeBackController)。Android の端の「戻る」はブラウザの CloseWatcher で受ける。
//   - フォーカス: 開いたら題名へ、Tab は画面の中で回る、Enter で次の欄へ、小さな画面(候補・確かめ・自分の部品)を閉じたら元の欄へ。
//   - iPhone の Safari はソフトキーボードが出ても画面に固定した箱の高さを縮めないので、見えている高さに合わせる(下のボタンを隠さない)。
//   要素は印で探します: 題名 data-ssg-card-title / 欄 data-ssg-card-field="列のキー" / 小さな画面 data-ssg-card-panel /
//   スクロールする所 data-ssg-card-body / 下の大きなボタン data-ssg-card-main。
import { isImeComposingKeyEvent } from '../logic/domGuards';
import { listTabbable, resolveFocusWrapTarget } from '../logic/focusCycle';
import { getActiveElement } from '../utils/shadowDom';
import { createSwipeBackController } from './swipeBackController';

export type CardFormSurfaceArgs = {
  // 画面いっぱい('screen')か、表の枠の中('grid')か。
  mode: 'screen' | 'grid';
  // 開いている小さな画面。
  panel: 'picker' | 'asking' | 'custom' | null;
  // 直した欄が無いか(払ってそのまま戻れるか)。
  canLeave: boolean;
  // 払って画面の外へ出終わった / 直した欄があって戻れない。
  onLeft: () => void;
  onBlocked: () => void;
  // Escape・Android の「戻る」。
  onBack: () => void;
  // Ctrl+Enter / ⌘+Enter。
  onSubmit: () => void;
};

type CloseWatcherLike = { onclose: (() => void) | null; destroy: () => void };

const focusQuietly = (element: HTMLElement | null | undefined): boolean => {
  if (!element) {
    return false;
  }
  element.focus({ preventScroll: true });
  return true;
};

export const createCardFormSurface = () => {
  let args: CardFormSurfaceArgs | null = null;
  let element: HTMLElement | null = null;
  let panel: CardFormSurfaceArgs['panel'] = null;
  // 小さな画面を開く前にフォーカスのあった欄と、描いた後に移すフォーカス。
  let returnTo: string | null = null;
  let pending: { field: string } | 'top' | null = null;
  let watcher: CloseWatcherLike | null = null;
  let releaseViewport: (() => void) | null = null;
  const swipe = createSwipeBackController();

  const find = (selector: string): HTMLElement | null => element?.querySelector<HTMLElement>(selector) ?? null;
  const findField = (key: string): HTMLElement | null => find(`[data-ssg-card-field="${CSS.escape(key)}"]`);
  const focusTitle = () => focusQuietly(find('[data-ssg-card-title]'));

  const focusField = (key: string): boolean => {
    const field = findField(key);
    if (!focusQuietly(field)) {
      return false;
    }
    field?.scrollIntoView?.({ block: 'nearest' });
    return true;
  };

  // Android の「戻る」(CloseWatcher の無いブラウザでは何もしない)。閉じた後も画面が残るなら作り直します。
  const watchClose = () => {
    const Watcher = (globalThis as { CloseWatcher?: new () => CloseWatcherLike }).CloseWatcher;
    if (Watcher === undefined || element === null || watcher !== null) {
      return;
    }
    const next = new Watcher();
    watcher = next;
    next.onclose = () => {
      watcher = null;
      args?.onBack();
      watchClose();
    };
  };

  const followViewport = () => {
    releaseViewport?.();
    releaseViewport = null;
    const target = element;
    const viewport = target?.ownerDocument.defaultView?.visualViewport;
    if (!target || !viewport || args?.mode !== 'screen') {
      return;
    }
    const sync = () => {
      // 指で拡大している間は合わせません(画面が拡大した所の大きさに縮んでしまう)。
      if (viewport.scale > 1.01) {
        return;
      }
      target.style.height = `${viewport.height}px`;
      target.style.top = `${viewport.offsetTop}px`;
    };
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    releaseViewport = () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
      target.style.removeProperty('height');
      target.style.removeProperty('top');
    };
  };

  const applyPending = () => {
    if (element === null) {
      return;
    }
    if (pending === 'top') {
      pending = null;
      const body = find('[data-ssg-card-body]');
      if (body) {
        body.scrollTop = 0;
      }
      focusTitle();
    } else if (pending !== null) {
      const { field } = pending;
      pending = null;
      if (!focusField(field)) {
        focusTitle();
      }
    }
  };

  const enterPanel = () => {
    const opened = find('[data-ssg-card-panel]');
    if (!opened) {
      return;
    }
    // 候補の検索の欄は、マウスの端末だけ初めから打てるようにします(スマホではキーボードが候補を隠す)。
    const input = opened.querySelector<HTMLElement>('input:not([type="checkbox"]), textarea, select');
    const coarse = opened.ownerDocument.defaultView?.matchMedia?.('(pointer: coarse)').matches === true;
    if (panel === 'picker' && coarse) {
      focusQuietly(opened);
    } else {
      focusQuietly(opened.querySelector<HTMLElement>('[data-ssg-card-autofocus]') ?? input ?? listTabbable(opened)[0] ?? opened);
    }
  };

  const update = (next: CardFormSurfaceArgs) => {
    const modeChanged = args !== null && args.mode !== next.mode;
    args = next;
    swipe.update({ enabled: next.panel === null, canLeave: next.canLeave, onLeave: next.onLeft, onBlocked: next.onBlocked });
    if (element === null) {
      return;
    }
    if (modeChanged) {
      followViewport();
    }
    if (next.panel !== panel) {
      panel = next.panel;
      if (panel !== null) {
        enterPanel();
      } else if (pending === null) {
        // 題名などから開いていたら、題名へ(先頭へはスクロールしない)。
        if (returnTo === null || !focusField(returnTo)) {
          focusTitle();
        }
      }
    }
    if (panel === null) {
      applyPending();
      // フォーカスのあった欄やボタンが描き直しで消えたら、題名へ戻します(キーがページへ抜けない)。
      const active = getActiveElement(element);
      if (active === null || active === element.ownerDocument.body) {
        focusTitle();
      }
    }
  };

  const handleFocusIn = (event: FocusEvent) => {
    const field = (event.target as Element | null)?.closest?.('[data-ssg-card-field]');
    if (panel === null) {
      returnTo = field?.getAttribute('data-ssg-card-field') ?? null;
    }
  };

  const detach = () => {
    element?.removeEventListener('focusin', handleFocusIn);
    releaseViewport?.();
    releaseViewport = null;
    watcher?.destroy();
    watcher = null;
    swipe.dispose();
    element = null;
    panel = null;
  };

  return {
    update,
    attach: (next: HTMLElement) => {
      if (element === next) {
        return;
      }
      detach();
      element = next;
      next.addEventListener('focusin', handleFocusIn);
      // 右から左の言語では、画面も左から入ります。
      next.style.setProperty('--ssg-card-form-from', getComputedStyle(next).direction === 'rtl' ? '-100%' : '100%');
      swipe.attach(next);
      followViewport();
      watchClose();
      focusTitle();
    },
    // 画面の中で起きたキー(両版の onKeyDown から)。
    handleKeyDown: (event: KeyboardEvent) => {
      if (args === null || element === null || isImeComposingKeyEvent(event)) {
        return;
      }
      if (event.key === 'Escape') {
        if (!event.defaultPrevented) {
          event.preventDefault();
          args.onBack();
        }
        return;
      }
      if (event.key === 'Tab') {
        const target = resolveFocusWrapTarget(find('[data-ssg-card-panel="modal"]') ?? element, getActiveElement(element), event.shiftKey);
        if (target) {
          event.preventDefault();
          target.focus();
        }
        return;
      }
      if (event.key !== 'Enter' || event.defaultPrevented || event.altKey || event.shiftKey || panel !== null) {
        return;
      }
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        args.onSubmit();
        return;
      }
      const field = event.target as HTMLElement | null;
      if (field?.tagName !== 'INPUT' || !field.hasAttribute('data-ssg-card-field')) {
        return;
      }
      event.preventDefault();
      const fields = Array.from(element.querySelectorAll<HTMLElement>('[data-ssg-card-field]'));
      const target = fields[fields.indexOf(field) + 1] ?? find('[data-ssg-card-main]');
      target?.focus();
    },
    // 画面を外へ出してから done(一覧へ戻る)。
    leave: (done: () => void) => swipe.leave(done),
    // 描いた後に、欄へフォーカスを移す / 先頭から見せて題名へ。
    focusField: (columnKey: string) => {
      pending = { field: columnKey };
    },
    showTop: () => {
      swipe.reset();
      pending = 'top';
    },
    dispose: detach,
  };
};

export type CardFormSurface = ReturnType<typeof createCardFormSurface>;