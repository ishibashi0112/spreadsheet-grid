// 追加(1.21.0 / 印刷): 印刷の DOM の処理(確認の画面・紙の幅に収める・キー)のテストです。
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitPrintTable, isPrintShortcutEvent, openPrintConfirm, openPrintFrame } from './printController';
import { DEFAULT_PRINT_LOCALE_TEXT } from '../logic/localeTextOptionalFeatures';

afterEach(() => {
  document.body.innerHTML = '';
});

const key = (init: Partial<Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>>) => ({
  key: 'p',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...init,
});

describe('isPrintShortcutEvent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('Windows / Linux は Ctrl + P だけ(Shift・Alt つき・P だけ・⌘ は違う)', () => {
    expect(isPrintShortcutEvent(key({ ctrlKey: true }))).toBe(true);
    expect(isPrintShortcutEvent(key({ ctrlKey: true, key: 'P' }))).toBe(true);
    expect(isPrintShortcutEvent(key({ metaKey: true }))).toBe(false);
    expect(isPrintShortcutEvent(key({ ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isPrintShortcutEvent(key({ ctrlKey: true, altKey: true }))).toBe(false);
    expect(isPrintShortcutEvent(key({}))).toBe(false);
    expect(isPrintShortcutEvent(key({ ctrlKey: true, key: 'o' }))).toBe(false);
  });

  it('Mac は ⌘P だけ(Ctrl + P は入力欄の「上の行へ」なので受けない。AF2-10)', () => {
    vi.stubGlobal('navigator', { ...navigator, platform: 'MacIntel' });
    expect(isPrintShortcutEvent(key({ metaKey: true, key: 'P' }))).toBe(true);
    expect(isPrintShortcutEvent(key({ ctrlKey: true }))).toBe(false);
    expect(isPrintShortcutEvent(key({ ctrlKey: true, metaKey: true }))).toBe(false);
    expect(isPrintShortcutEvent(key({ metaKey: true, shiftKey: true }))).toBe(false);
  });
});

describe('openPrintConfirm', () => {
  const setup = () => {
    const host = document.createElement('div');
    const before = document.createElement('button');
    document.body.append(before, host);
    before.focus();
    return { host, before };
  };

  it('題と文とボタンを出し、「印刷する」は true・閉じたら元の所へフォーカスを戻す', async () => {
    const { host, before } = setup();
    const confirm = openPrintConfirm(host, DEFAULT_PRINT_LOCALE_TEXT, '6,000');
    const dialog = host.querySelector('dialog')!;
    expect(dialog.getAttribute('aria-labelledby')).toBe(dialog.querySelector('h2')!.id);
    expect(dialog.querySelector('h2')?.textContent).toBe('印刷の確認');
    expect(dialog.querySelector('p')?.textContent).toBe('6,000 行を印刷します。ページの数が多くなり、時間がかかることがあります。');
    expect(document.activeElement).toBe(dialog.querySelector('.ssg-print-confirm-continue'));
    dialog.querySelector<HTMLButtonElement>('.ssg-print-confirm-continue')!.click();
    expect(await confirm.promise).toBe(true);
    expect(host.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(before);
  });

  it('Esc と「やめる」と cancel() は false(グリッドのキーの処理へ Esc を渡さない)', async () => {
    const { host } = setup();
    let leaked = 0;
    host.addEventListener('keydown', () => {
      leaked += 1;
    });
    const first = openPrintConfirm(host, DEFAULT_PRINT_LOCALE_TEXT, '6,000');
    host.querySelector('dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(await first.promise).toBe(false);
    expect(leaked).toBe(0);
    const second = openPrintConfirm(host, DEFAULT_PRINT_LOCALE_TEXT, '6,000');
    host.querySelector<HTMLButtonElement>('.ssg-print-confirm-cancel')!.click();
    expect(await second.promise).toBe(false);
    const third = openPrintConfirm(host, DEFAULT_PRINT_LOCALE_TEXT, '6,000');
    third.cancel();
    expect(await third.promise).toBe(false);
    expect(host.querySelectorAll('dialog')).toHaveLength(0);
  });

  it('確認の画面の中の Ctrl+P はブラウザの印刷を止める(グリッドへは渡さない)', async () => {
    const { host } = setup();
    let leaked = 0;
    host.addEventListener('keydown', () => {
      leaked += 1;
    });
    const confirm = openPrintConfirm(host, DEFAULT_PRINT_LOCALE_TEXT, '6,000');
    const event = new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true, cancelable: true });
    host.querySelector('dialog')!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(leaked).toBe(0);
    confirm.cancel();
    expect(await confirm.promise).toBe(false);
  });
});

describe('fitPrintTable', () => {
  it('入るまで文字を小さくし、7px でも入らなければ表を縮める', () => {
    const table = document.createElement('table');
    table.className = 'ssg-print-table';
    document.body.appendChild(table);
    // 文字の大きさに比例する幅(12px で 1000px)。
    Object.defineProperty(table, 'offsetWidth', { get: () => (parseFloat(table.style.fontSize || '12') / 12) * 1000 });
    expect(fitPrintTable(document, 760)).toBe(9);
    expect(table.style.fontSize).toBe('9px');
    expect(table.style.getPropertyValue('zoom')).toBe('');
    expect(fitPrintTable(document, 400)).toBe(7);
    expect(table.style.getPropertyValue('zoom')).toBe('0.68');
    expect(fitPrintTable(document, 2000)).toBe(12);
  });

  it('縮めるときは表の幅を測った幅に留める(幅いっぱいの表が縮めた後に広がり直さない)', () => {
    const table = document.createElement('table');
    table.className = 'ssg-print-table';
    document.body.appendChild(table);
    // offsetWidth は整数の px。
    Object.defineProperty(table, 'offsetWidth', { get: () => Math.round((parseFloat(table.style.fontSize || '12') / 12) * 1000) });
    expect(fitPrintTable(document, 400)).toBe(7);
    expect(table.style.width).toBe('583px');
    expect(table.style.maxWidth).toBe('none');
  });
});

describe('fitPrintTable の見本(AF1-02)', () => {
  it('見本の表で測り、表の本体は測る間だけ隠して、決めた大きさを本体に当てる', () => {
    const table = document.createElement('table');
    table.className = 'ssg-print-table';
    document.body.appendChild(table);
    let bodyReads = 0;
    Object.defineProperty(table, 'offsetWidth', {
      get: () => {
        bodyReads += 1;
        return 99999;
      },
    });
    const displays: string[] = [];
    const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!;
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get(this: HTMLElement) {
        if (this.classList.contains('ssg-print-table') && this !== table) {
          displays.push(table.style.display);
          return (parseFloat(this.style.fontSize || '12') / 12) * 1000;
        }
        return descriptor.get!.call(this);
      },
    });
    try {
      expect(fitPrintTable(document, 760, '<table class="ssg-print-table"><tbody><tr><td>a</td></tr></tbody></table>')).toBe(9);
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', descriptor);
    }
    expect(bodyReads).toBe(0);
    expect(displays.every((value) => value === 'none')).toBe(true);
    expect(table.style.fontSize).toBe('9px');
    expect(table.style.display).toBe('');
    // 見本は外す。
    expect(document.querySelectorAll('.ssg-print-table')).toHaveLength(1);
  });
});

describe('openPrintFrame', () => {
  it('閉じたら前の所へフォーカスを戻す(フォーカスが枠か body に残っているときだけ)。2 回目の remove() は何もしない', () => {
    const before = document.createElement('button');
    document.body.appendChild(before);
    before.focus();
    const frame = openPrintFrame(document, '<!doctype html><table class="ssg-print-table"></table>', 700);
    const element = document.querySelector('iframe');
    expect(element).not.toBeNull();
    (document.activeElement as HTMLElement | null)?.blur();
    frame.remove();
    expect(document.querySelector('iframe')).toBeNull();
    expect(document.activeElement).toBe(before);
    const other = document.createElement('input');
    document.body.appendChild(other);
    other.focus();
    frame.remove();
    expect(document.activeElement).toBe(other);
  });

  it('利用者が別の所へ移していたらフォーカスを動かさない', () => {
    const before = document.createElement('button');
    const other = document.createElement('input');
    document.body.append(before, other);
    before.focus();
    const frame = openPrintFrame(document, '<!doctype html><table class="ssg-print-table"></table>', 700);
    other.focus();
    frame.remove();
    expect(document.activeElement).toBe(other);
  });
});