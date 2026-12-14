// 追加(1.21.0 / 印刷): 印刷の DOM の処理です(React 版・Solid 版で共通。描画の仕組みを通さずに要素を足す)。
//   - たくさんの行の確認: グリッドの器(.ssg-shell)の末尾に <dialog> を足して showModal で開きます(器のトークンを受け継ぐ。
//     showModal の無い所は open の属性)。`Esc` と「やめる」は false、「印刷する」は true。閉じたらフォーカスを戻します。
//   - 印刷: ページの外に置いた見えない枠(iframe)へ印刷用のページを書き、紙の幅に収まるまで表の文字を小さくしてから、
//     枠の print() でブラウザの印刷の画面を開きます。枠は印刷の画面を閉じた後(afterprint)か、次の印刷・外したときに外します。
import type { GridLocaleText } from '../model/gridTypes.core';
import { isMacPlatform } from '../logic/contextMenuItems';
import { formatLocaleText } from '../logic/localeTextFilters';
import { PRINT_FONT_SIZES } from '../logic/printDocument';

export type PrintConfirmLocaleText = Readonly<
  Pick<GridLocaleText, 'printConfirmTitle' | 'printConfirmMessage' | 'printConfirmContinue' | 'printConfirmCancel'>
>;

// 表を印刷するキー(Windows / Linux は Ctrl + P、Mac は ⌘P。Shift / Alt を押していないとき)。printShortcut の表だけが
//   グリッドの中で受けます。Mac の Ctrl + P は入力欄の「上の行へ」なので受けない(ブラウザの印刷も ⌘P だけ。AF2-10)。
export const isPrintShortcutEvent = (
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>,
): boolean =>
  (isMacPlatform() ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) &&
  !event.altKey &&
  !event.shiftKey &&
  event.key.toLowerCase() === 'p';

export const PRINT_CONFIRM_CLASS = 'ssg-print-confirm';
export const PRINT_FRAME_CLASS = 'ssg-print-frame';

let confirmSerial = 0;

export type PrintConfirm = {
  promise: Promise<boolean>;
  // 答えを待たずに閉じる(false。グリッドを外したとき)。
  cancel: () => void;
};

// たくさんの行の確認の画面。
export const openPrintConfirm = (host: HTMLElement, texts: PrintConfirmLocaleText, count: string): PrintConfirm => {
  const doc = host.ownerDocument;
  const previous = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
  confirmSerial += 1;
  const titleId = `ssg-print-confirm-title-${confirmSerial}`;
  const messageId = `ssg-print-confirm-message-${confirmSerial}`;
  const dialog = doc.createElement('dialog');
  dialog.className = PRINT_CONFIRM_CLASS;
  dialog.setAttribute('aria-labelledby', titleId);
  dialog.setAttribute('aria-describedby', messageId);
  const title = doc.createElement('h2');
  title.id = titleId;
  title.className = `${PRINT_CONFIRM_CLASS}-title`;
  title.textContent = texts.printConfirmTitle;
  const message = doc.createElement('p');
  message.id = messageId;
  message.className = `${PRINT_CONFIRM_CLASS}-message`;
  message.textContent = formatLocaleText(texts.printConfirmMessage, { count });
  const buttons = doc.createElement('div');
  buttons.className = `${PRINT_CONFIRM_CLASS}-buttons`;
  const cancelButton = doc.createElement('button');
  cancelButton.type = 'button';
  cancelButton.className = `${PRINT_CONFIRM_CLASS}-cancel`;
  cancelButton.textContent = texts.printConfirmCancel;
  const continueButton = doc.createElement('button');
  continueButton.type = 'button';
  continueButton.className = `${PRINT_CONFIRM_CLASS}-continue`;
  continueButton.textContent = texts.printConfirmContinue;
  buttons.append(cancelButton, continueButton);
  dialog.append(title, message, buttons);

  let settle: (ok: boolean) => void = () => {};
  const promise = new Promise<boolean>((resolve) => {
    let done = false;
    settle = (ok) => {
      if (done) {
        return;
      }
      done = true;
      if (dialog.open && typeof dialog.close === 'function') {
        dialog.close();
      }
      dialog.remove();
      // 確かめた後は印刷の画面へ移るので、戻すのは「やめる」のときだけで足りるが、どちらも開く前の所へ戻す。
      if (previous?.isConnected) {
        previous.focus({ preventScroll: true });
      }
      resolve(ok);
    };
  });
  cancelButton.addEventListener('click', () => settle(false));
  continueButton.addEventListener('click', () => settle(true));
  // Esc(showModal の cancel)。open の属性で開いたときは keydown で受ける。グリッドのキーの処理へは渡さない。
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    settle(false);
  });
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      settle(false);
      return;
    }
    // 確認の間の Ctrl+P でページ全体の印刷の画面を開かない(グリッドへは渡さないので、ブラウザの既定だけを止める)。
    if (isPrintShortcutEvent(event)) {
      event.preventDefault();
    }
  });
  host.appendChild(dialog);
  let modal = false;
  if (typeof dialog.showModal === 'function') {
    try {
      dialog.showModal();
      modal = true;
    } catch {
      // 開けなかったとき(古いブラウザ・jsdom)は open の属性で。
    }
  }
  if (!modal) {
    dialog.setAttribute('open', '');
  }
  continueButton.focus({ preventScroll: true });
  return { promise, cancel: () => settle(false) };
};

// 紙の幅に収まるまで表の文字を小さくします(最後の大きさでも入らなければ表を縮める)。決めた文字の大きさ(px)を返します。
//   sample(logic/printDocument の見本の表)があれば、表の本体は測る間だけ隠して見本で測る(行の多い表の全体を何度も
//   並べ直すと画面が止まった。AF1-02)。
export const fitPrintTable = (frameDocument: Document, contentWidth: number, sample?: string): number => {
  const table = frameDocument.querySelector<HTMLElement>('.ssg-print-table');
  let size: number = PRINT_FONT_SIZES[0];
  if (!table) {
    return size;
  }
  table.style.removeProperty('zoom');
  let target = table;
  let box: HTMLElement | null = null;
  if (sample !== undefined) {
    box = frameDocument.createElement('div');
    box.style.cssText = 'position:absolute;top:0;left:0;visibility:hidden;';
    box.innerHTML = sample;
    const measured = box.querySelector<HTMLElement>('.ssg-print-table');
    if (measured) {
      table.style.display = 'none';
      table.before(box);
      target = measured;
    } else {
      box = null;
    }
  }
  try {
    let fitted = false;
    for (const candidate of PRINT_FONT_SIZES) {
      size = candidate;
      target.style.fontSize = `${candidate}px`;
      if (target.offsetWidth <= contentWidth + 1) {
        fitted = true;
        break;
      }
    }
    table.style.fontSize = `${size}px`;
    if (!fitted) {
      // 幅を今の大きさで止めてから縮める(width: 100% のまま縮めると、縮めた後の幅に合わせて表が広がり直して紙からはみ出す)。
      const width = target.offsetWidth;
      const scale = Math.floor((contentWidth / width) * 100) / 100;
      if (scale > 0 && scale < 1) {
        table.style.width = `${width}px`;
        table.style.maxWidth = 'none';
        table.style.setProperty('zoom', String(scale));
      }
    }
  } finally {
    if (box) {
      box.remove();
      table.style.removeProperty('display');
    }
  }
  return size;
};

export type PrintFrame = {
  // ブラウザの印刷の画面を開けたか。
  opened: boolean;
  remove: () => void;
};

// 見えない枠に印刷用のページを書いて印刷の画面を開きます。
export const openPrintFrame = (doc: Document, html: string, contentWidth: number, sample?: string): PrintFrame => {
  const frame = doc.createElement('iframe');
  frame.className = PRINT_FRAME_CLASS;
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  // 測るために幅は紙の印刷できる幅(ページの外へ置く。visibility: hidden や display: none は印刷できないブラウザがある)。
  frame.style.cssText = `position:fixed;top:0;left:-${contentWidth + 200}px;width:${contentWidth}px;height:200px;border:0;pointer-events:none;`;
  // 印刷の画面を開くために枠へフォーカスを移すので、閉じた後に前の所(グリッドのセル・ボタン)へ戻す。
  //   フォーカスが枠か body に残っているときだけ(印刷の画面の後に利用者が別の所を押していたら動かさない)。
  const previous = doc.activeElement instanceof HTMLElement && doc.activeElement !== doc.body ? doc.activeElement : null;
  let removed = false;
  const remove = () => {
    if (removed) {
      return;
    }
    removed = true;
    const active = doc.activeElement;
    const lost = active === frame || active === null || active === doc.body;
    frame.remove();
    if (lost && previous?.isConnected) {
      previous.focus({ preventScroll: true });
    }
  };
  (doc.body ?? doc.documentElement).appendChild(frame);
  const win = frame.contentWindow;
  const frameDocument = frame.contentDocument ?? win?.document ?? null;
  if (!win || !frameDocument) {
    remove();
    return { opened: false, remove };
  }
  try {
    frameDocument.open();
    frameDocument.write(html);
    frameDocument.close();
    fitPrintTable(frameDocument, contentWidth, sample);
    win.addEventListener('afterprint', () => setTimeout(remove, 0), { once: true });
    win.focus();
    win.print();
  } catch {
    remove();
    return { opened: false, remove };
  }
  return { opened: true, remove };
};