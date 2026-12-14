// 追加(1.21.0 / 印刷): 印刷の DOM の処理(確認の画面・紙の幅に収める・キー)のテストです。
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { fitPrintTable, isPrintShortcutEvent, openPrintConfirm } from './printController';
import { DEFAULT_PRINT_LOCALE_TEXT } from '../logic/localeTextFeatures';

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
  it('Ctrl / ⌘ + P だけ(Shift・Alt つき・P だけは違う)', () => {
    expect(isPrintShortcutEvent(key({ ctrlKey: true }))).toBe(true);
    expect(isPrintShortcutEvent(key({ metaKey: true, key: 'P' }))).toBe(true);
    expect(isPrintShortcutEvent(key({ ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isPrintShortcutEvent(key({ ctrlKey: true, altKey: true }))).toBe(false);
    expect(isPrintShortcutEvent(key({}))).toBe(false);
    expect(isPrintShortcutEvent(key({ ctrlKey: true, key: 'o' }))).toBe(false);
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
    const confirm = openPrintConfirm(host, DEFAULT_PRINT_LOCALE_TEXT, 6000);
    const dialog = host.querySelector('dialog')!;
    expect(dialog.getAttribute('aria-labelledby')).toBe(dialog.querySelector('h2')!.id);
    expect(dialog.querySelector('h2')?.textContent).toBe('印刷の確認');
    expect(dialog.querySelector('p')?.textContent).toBe('6000 行を印刷します。ページの数が多くなり、時間がかかることがあります。');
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
    const first = openPrintConfirm(host, DEFAULT_PRINT_LOCALE_TEXT, 6000);
    host.querySelector('dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(await first.promise).toBe(false);
    expect(leaked).toBe(0);
    const second = openPrintConfirm(host, DEFAULT_PRINT_LOCALE_TEXT, 6000);
    host.querySelector<HTMLButtonElement>('.ssg-print-confirm-cancel')!.click();
    expect(await second.promise).toBe(false);
    const third = openPrintConfirm(host, DEFAULT_PRINT_LOCALE_TEXT, 6000);
    third.cancel();
    expect(await third.promise).toBe(false);
    expect(host.querySelectorAll('dialog')).toHaveLength(0);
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
});