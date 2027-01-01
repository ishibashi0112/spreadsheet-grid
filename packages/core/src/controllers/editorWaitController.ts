// 追加(/lazy のエディタの画面の後読み 2027-01-01): 入口 /lazy で、編集は始まったがエディタの画面(CellEditorLayer)がまだ届いて
//   いない間の係です(React 版と Solid 版で共通。全部入りと /lite には入らない)。
//   - 表の中で押したキーと貼り付けた文字は、表へ渡さずに順に控え、画面が届いたら打ったのと同じ順に入れ直します
//     (Enter で確定した後に続けて打った次のセルの分も)。
//   - Escape は、何も確定していなければその場で編集を取り消します。
//   - 表のほかの所を押したとき: まだ何も打っていなければ編集を取り消して押した操作を通し、打っていれば押した操作を止めます
//     (打った文字を失わない・別のセルに書かない)。
//   - 表の外へ移ったとき: 何も打っていなければ編集を取り消し、打っていれば届いた後に入れて確定し、フォーカスを移った先へ戻します。
//   キーは window の捕捉の段階で受けます(React は自分の根元の捕捉で受けるので、それより先に)。
import { getActiveElement } from '../utils/shadowDom';

export type EditorWait = {
  // 画面が届いて描かれた: 控えを入れ直します。
  arrive: () => void;
  // 編集が外の都合で終わった・表を外した: 控えを捨てます。
  drop: () => void;
};

export type EditorWaitOptions = {
  // 打ち始めの文字から始まった編集か(控えが無くても、打った文字がある扱いにする)。
  typed: boolean;
  cancel: () => void;
};

type HeldKey = Pick<KeyboardEvent, 'key' | 'code' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>;
type Held = { type: 'text'; text: string } | { type: 'key'; key: HeldKey } | { type: 'leave'; to: HTMLElement };

// 控えるキー(文字のほか)。F5 などはブラウザの動きを残します。
const HELD_KEYS = /^(?:Enter|Tab|Escape|Backspace|Delete|Home|End|PageUp|PageDown|Arrow(?:Up|Down|Left|Right))$/;
// 確定や移動の後、次のセルへ移り終わる・エディタが開くまで待つ描画の数。
const SETTLE_FRAMES = 3;
const PRESS_EVENTS = ['pointerdown', 'mousedown', 'click', 'dblclick'] as const;

const isTextEntry = (element: Element | null): element is HTMLInputElement | HTMLTextAreaElement =>
  element instanceof HTMLTextAreaElement ||
  (element instanceof HTMLInputElement && !/^(?:checkbox|radio|button|submit|file|range|color)$/.test(element.type));

const isEditable = (element: Element | null): element is HTMLElement =>
  isTextEntry(element) || (element instanceof HTMLElement && element.isContentEditable);

// 入力欄へ文字を入れます(1 文字消す)。execCommand はブラウザの入力と同じ input イベントを出し、入力欄の元に戻すにも残ります。
const editText = (element: HTMLElement, text: string, erase?: 'delete' | 'forwardDelete') => {
  const { ownerDocument } = element;
  if (ownerDocument.execCommand?.(erase ?? 'insertText', false, text) || erase !== undefined || !isTextEntry(element)) {
    return;
  }
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, element.value + text);
  element.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: text, inputType: 'insertText' }));
};

export const createEditorWait = (marker: HTMLElement, { typed, cancel }: EditorWaitOptions): EditorWait | null => {
  const root = marker.closest<HTMLElement>('.ssg-root');
  const view = marker.ownerDocument.defaultView;
  if (root === null || view === null) {
    return null;
  }
  let held: Held[] = [];
  let arrived = false;
  let replaying = false;
  let ended = false;
  const isInside = (event: Event) => event.composedPath().includes(root);
  const hasInput = () => typed || held.length > 0;
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (replaying || !isInside(event)) {
      return;
    }
    if (event.isComposing || event.key === 'Process' || event.key === 'Dead') {
      // 変換中のキーは IME に任せます(決まった文字を compositionend で控える)。
      event.stopImmediatePropagation();
      return;
    }
    const modified = (event.ctrlKey || event.metaKey) && !event.getModifierState('AltGraph');
    if (event.key === 'Escape' && !arrived && !held.some((entry) => entry.type === 'key' && /^(?:Enter|Tab)$/.test(entry.key.key))) {
      stop(event);
      end();
      cancel();
      return;
    }
    if (!modified && [...event.key].length === 1) {
      held.push({ type: 'text', text: event.key });
      stop(event);
      return;
    }
    if (HELD_KEYS.test(event.key)) {
      const { key, code, shiftKey, ctrlKey, metaKey, altKey } = event;
      held.push({ type: 'key', key: { key, code, shiftKey, ctrlKey, metaKey, altKey } });
      stop(event);
      return;
    }
    // ほか(Ctrl+Z など)は表に渡しません(開いているはずのエディタの下で、表が元に戻すなどをしないように)。
    event.stopImmediatePropagation();
  };
  const onPaste = (event: ClipboardEvent) => {
    if (!replaying && isInside(event)) {
      const text = event.clipboardData?.getData('text/plain') ?? '';
      if (text !== '') {
        held.push({ type: 'text', text });
      }
      stop(event);
    }
  };
  const onComposition = (event: CompositionEvent) => {
    if (replaying || !isInside(event)) {
      return;
    }
    event.stopImmediatePropagation();
    if (event.type === 'compositionend') {
      if (event.data !== '') {
        held.push({ type: 'text', text: event.data });
      }
      const target = event.composedPath()[0];
      if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement) {
        target.value = '';
      }
    }
  };
  const onPress = (event: Event) => {
    if (!isInside(event)) {
      return;
    }
    if (hasInput()) {
      stop(event);
    } else if (!arrived && event.type === 'pointerdown') {
      end();
      cancel();
    }
  };
  const onFocusIn = (event: FocusEvent) => {
    const target = event.composedPath()[0];
    if (replaying || arrived || isInside(event) || !(target instanceof HTMLElement)) {
      return;
    }
    if (!hasInput()) {
      end();
      cancel();
      return;
    }
    held = held.filter((entry) => entry.type !== 'leave');
    held.push({ type: 'leave', to: target });
  };

  const end = () => {
    ended = true;
    held = [];
    view.removeEventListener('keydown', onKeyDown, true);
    view.removeEventListener('paste', onPaste, true);
    view.removeEventListener('compositionstart', onComposition, true);
    view.removeEventListener('compositionupdate', onComposition, true);
    view.removeEventListener('compositionend', onComposition, true);
    view.removeEventListener('focusin', onFocusIn, true);
    PRESS_EVENTS.forEach((type) => view.removeEventListener(type, onPress, true));
  };
  view.addEventListener('keydown', onKeyDown, true);
  view.addEventListener('paste', onPaste, true);
  view.addEventListener('compositionstart', onComposition, true);
  view.addEventListener('compositionupdate', onComposition, true);
  view.addEventListener('compositionend', onComposition, true);
  view.addEventListener('focusin', onFocusIn, true);
  PRESS_EVENTS.forEach((type) => view.addEventListener(type, onPress, true));

  const sendKey = (target: Element, key: HeldKey): boolean =>
    target.dispatchEvent(new KeyboardEvent('keydown', { ...key, bubbles: true, cancelable: true, composed: true }));
  // 1 つ入れ直します。true = 同じ入力欄に続けて入れられる(待たなくてよい)。
  const replay = (entry: Held): boolean => {
    if (entry.type === 'leave') {
      entry.to.focus({ preventScroll: true });
      return false;
    }
    const target = getActiveElement(root) ?? root;
    if (entry.type === 'key') {
      const proceeds = sendKey(target, entry.key);
      if (proceeds && isEditable(target) && (entry.key.key === 'Backspace' || entry.key.key === 'Delete')) {
        editText(target, '', entry.key.key === 'Delete' ? 'forwardDelete' : 'delete');
        return true;
      }
      return false;
    }
    const blank = { code: '', shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };
    const single = [...entry.text].length === 1;
    if (single && !sendKey(target, { key: entry.text, ...blank })) {
      return false;
    }
    if (isEditable(target)) {
      editText(target, entry.text);
      return true;
    }
    return false;
  };
  const next = (frames: number) => {
    if (ended) {
      return;
    }
    if (!root.isConnected) {
      end();
      return;
    }
    if (frames > 0) {
      view.requestAnimationFrame(() => next(frames - 1));
      return;
    }
    for (let entry = held.shift(); entry !== undefined; entry = held.shift()) {
      replaying = true;
      let continues: boolean;
      try {
        continues = replay(entry);
      } finally {
        replaying = false;
      }
      if (!continues) {
        next(SETTLE_FRAMES);
        return;
      }
    }
    end();
  };

  return {
    arrive: () => {
      arrived = true;
      // 届いた画面がフォーカスを取り終えるのを待ってから入れます。
      next(held.length === 0 ? 0 : SETTLE_FRAMES);
    },
    drop: end,
  };
};