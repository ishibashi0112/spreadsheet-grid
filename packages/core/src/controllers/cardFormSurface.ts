// 追加(2.10.0 / カード表示 view="cards"): 1 件の編集画面の DOM の動きです(React 版・Solid 版で共通。描くのは両版の view/CardForm)。
//   - 右へ払うと一覧へ戻る(swipeBackController)。Android の端の「戻る」はブラウザの CloseWatcher で受ける。
//   - フォーカス: 開いたら題名へ、Tab は画面の中で回る、Enter で次の欄へ、小さな画面(候補・確かめ・自分の部品)を閉じたら元の欄へ。
//   - iPhone の Safari はソフトキーボードが出ても画面に固定した箱の高さを縮めないので、見えている高さに合わせる(下のボタンを隠さない)。
//     縮めた後に、打っている欄が見える所へスクロールする。
//   - 右に寄せた欄の左の余白を押すと、ブラウザはカーソルを先頭に置く(続けて打った数が前に付く)。末尾へ移す。
//   要素は印で探します: 題名 data-ssg-card-title / 欄 data-ssg-card-field="列のキー" / 小さな画面 data-ssg-card-panel /
//   小さな画面の下になる所 data-ssg-card-screen / スクロールする所 data-ssg-card-body / 下の大きなボタン data-ssg-card-main / 候補の行 data-ssg-card-option /
//   小さな画面を開いたときにフォーカスする所 data-ssg-card-autofocus。
import { isImeComposingKeyEvent } from '../logic/domGuards';
import { listTabbable, resolveFocusWrapTarget } from '../logic/focusCycle';
import { getActiveElement } from '../utils/shadowDom';
import { isEscapePreventedInside } from './escapeClaimController';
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
  // 今どちらの形に合わせているか(付けた直後は、まだ update で形を知らない)。
  let followedMode: CardFormSurfaceArgs['mode'] | null = null;
  // フォーカスが欄から次の所へ移っている途中か(blur の処理で描き直すと、移る先が決まる前に update が呼ばれる)。
  let movingFocus: number | null = null;
  // 自分の部品(custom エディタ)の中で押した Enter の相手。その Enter で部品が閉じてフォーカスが欄のボタンへ戻ると、同じ Enter の続きが
  //   ボタンを押して、また開いてしまう(離すまでの間、ほかの要素への続きの click を止める)。
  let enterTarget: EventTarget | null = null;
  // 押す前はフォーカスの無かった欄(押し終わったら、先頭に置かれたカーソルを末尾へ移す)。
  let enteredByPress: EventTarget | null = null;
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

  // 高さが縮んだときに、打っている欄が下のボタンの陰に入らないようにします(ブラウザは見える所へ出すのをキーボードが出る前に終えている)。
  const keepFieldVisible = () => {
    const body = find('[data-ssg-card-body]');
    const active = element && getActiveElement(element);
    if (!body || !active || !body.contains(active) || active.matches('[data-ssg-card-title]')) {
      return;
    }
    const field = active.getBoundingClientRect();
    const area = body.getBoundingClientRect();
    if (field.bottom > area.bottom) {
      body.scrollTop += Math.min(field.bottom - area.bottom + 12, field.top - area.top);
    } else if (field.top < area.top) {
      body.scrollTop += field.top - area.top - 12;
    }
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
    const resize = () => {
      sync();
      keepFieldVisible();
    };
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', sync);
    releaseViewport = () => {
      viewport.removeEventListener('resize', resize);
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

  // 候補を選ぶ画面・確かめの画面が開いている間、下の画面は押せず、読み上げもされないようにします(React 18 は inert を知らないので DOM で)。
  const syncInert = () => find('[data-ssg-card-screen]')?.toggleAttribute('inert', panel === 'picker' || panel === 'asking');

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

  // フォーカスのあった欄やボタンが描き直しで消えたら、題名(小さな画面ではその画面)へ戻します(キーがページへ抜けない)。
  const keepFocusInside = () => {
    if (element === null) {
      return;
    }
    const active = getActiveElement(element);
    if (active === null || active === element.ownerDocument.body) {
      if (panel === null) {
        focusTitle();
      } else {
        focusQuietly(find('[data-ssg-card-panel]'));
      }
    }
  };
  const settleFocusMove = () => {
    if (movingFocus !== null) {
      cancelAnimationFrame(movingFocus);
      movingFocus = null;
    }
  };
  const handleBlur = () => {
    settleFocusMove();
    movingFocus = requestAnimationFrame(() => {
      movingFocus = null;
      keepFocusInside();
    });
  };

  const update = (next: CardFormSurfaceArgs) => {
    args = next;
    swipe.update({ enabled: next.panel === null, canLeave: next.canLeave, onLeave: next.onLeft, onBlocked: next.onBlocked });
    if (element === null) {
      return;
    }
    if (followedMode !== next.mode) {
      followedMode = next.mode;
      followViewport();
    }
    if (next.panel !== panel) {
      panel = next.panel;
      if (panel !== null) {
        // フォーカスを移してから下を inert にする(先にすると body へ落ちる)。
        enterPanel();
        syncInert();
      } else {
        syncInert();
      }
      if (panel === null && pending === null) {
        // 題名などから開いていたら、題名へ(先頭へはスクロールしない)。
        if (returnTo === null || !focusField(returnTo)) {
          focusTitle();
        }
      }
    }
    if (panel === null) {
      applyPending();
    }
    if (movingFocus === null) {
      keepFocusInside();
    }
  };

  // 右側に開いたときの、残りの暗い所(CSS の ::before)を押したら戻ります。
  const handleClick = (event: MouseEvent) => {
    if (element === null || event.target !== element) {
      return;
    }
    const { left, right } = element.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right) {
      args?.onBack();
    }
  };

  const handlePointerDown = (event: PointerEvent) => {
    enteredByPress = element !== null && getActiveElement(element) !== event.target ? event.target : null;
  };

  const handleClickCapture = (event: MouseEvent) => {
    const entered = event.target as HTMLInputElement | null;
    if (entered !== null && entered === enteredByPress && entered.tagName === 'INPUT') {
      const { value, selectionStart, selectionEnd } = entered;
      if (value !== '' && selectionStart === 0 && selectionEnd === 0) {
        entered.setSelectionRange(value.length, value.length);
      }
    }
    enteredByPress = null;
    if (enterTarget !== null && event.detail === 0 && event.target !== enterTarget) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    // Safari はボタンを押してもフォーカスを移さないので、押した欄も「戻る先」として覚えます(候補を選ぶ画面を閉じたとき)。
    const pressed = panel === null ? (event.target as Element | null)?.closest?.('[data-ssg-card-field]') : null;
    if (pressed) {
      returnTo = pressed.getAttribute('data-ssg-card-field');
    }
  };
  const handleKeyUp = () => {
    enterTarget = null;
  };

  const handleFocusIn = (event: FocusEvent) => {
    settleFocusMove();
    const field = (event.target as Element | null)?.closest?.('[data-ssg-card-field]');
    if (panel === null) {
      returnTo = field?.getAttribute('data-ssg-card-field') ?? null;
    }
  };

  // 候補を選ぶ画面のキー: ↑ / ↓ で候補を移り、Enter / Space で選ぶ。検索の欄の Enter は、打った文字で絞った先頭の候補を選びます
  //   (何も打っていないときと、候補を取りに行っている間は選ばない)。
  const handlePickerKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || element === null) {
      return;
    }
    const options = Array.from(element.querySelectorAll<HTMLElement>('[data-ssg-card-option]'));
    const target = event.target as HTMLElement | null;
    const at = target === null ? -1 : options.indexOf(target);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const next = event.key === 'ArrowDown' ? options[at + 1] : (options[at - 1] ?? find('[data-ssg-card-autofocus]'));
      if (next !== undefined && next !== null) {
        event.preventDefault();
        next.focus();
      }
      return;
    }
    if (event.key === 'Enter' || (event.key === ' ' && at >= 0)) {
      if (at >= 0) {
        event.preventDefault();
        options[at]?.click();
      } else if (target?.tagName === 'INPUT') {
        event.preventDefault();
        if ((target as HTMLInputElement).value.trim() !== '' && find('[data-ssg-card-panel] [aria-busy="true"]') === null) {
          options[0]?.click();
        }
      }
    }
  };

  const detach = () => {
    element?.removeEventListener('focusin', handleFocusIn);
    element?.removeEventListener('blur', handleBlur, true);
    settleFocusMove();
    element?.removeEventListener('pointerdown', handlePointerDown, true);
    element?.removeEventListener('click', handleClick);
    element?.removeEventListener('click', handleClickCapture, true);
    element?.removeEventListener('keyup', handleKeyUp, true);
    enterTarget = null;
    enteredByPress = null;
    releaseViewport?.();
    releaseViewport = null;
    followedMode = null;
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
      // 欄の blur の処理(両版の onBlur)より先に受けます。
      next.addEventListener('blur', handleBlur, true);
      next.addEventListener('pointerdown', handlePointerDown, true);
      next.addEventListener('click', handleClick);
      next.addEventListener('click', handleClickCapture, true);
      next.addEventListener('keyup', handleKeyUp, true);
      // 右から左の言語では、画面も左から入ります。
      next.style.setProperty('--ssg-card-form-from', getComputedStyle(next).direction === 'rtl' ? '-100%' : '100%');
      swipe.attach(next);
      watchClose();
      focusTitle();
    },
    // 画面の中で起きたキー(両版の onKeyDown から)。
    handleKeyDown: (event: KeyboardEvent) => {
      if (args === null || element === null || isImeComposingKeyEvent(event)) {
        return;
      }
      enterTarget = event.key === 'Enter' && panel === 'custom' ? event.target : null;
      if (event.key === 'Escape') {
        // グリッドが「使う」と印を付けた Escape は preventDefault 済みなので、中の部品が先に使ったかを専用の判定で見ます。
        if (!isEscapePreventedInside(event)) {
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
      if (panel === 'picker') {
        handlePickerKey(event);
        return;
      }
      if (event.key !== 'Enter' || event.defaultPrevented || event.altKey || event.shiftKey || panel !== null) {
        return;
      }
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        // 押したままのくり返しでは続けて保存しません(次の行へ移った後の分まで保存してしまう)。
        if (!event.repeat) {
          args.onSubmit();
        }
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