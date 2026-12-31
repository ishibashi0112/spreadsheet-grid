import { describe, expect, it } from 'vitest';
import { toAriaKeyShortcuts } from './ariaKeyShortcuts';

describe('toAriaKeyShortcuts(キーの表示 → aria-keyshortcuts)', () => {
  it('Windows / Linux の書き方', () => {
    expect(toAriaKeyShortcuts('Ctrl+X')).toBe('Control+X');
    expect(toAriaKeyShortcuts('Ctrl+Shift+s')).toBe('Control+Shift+S');
    expect(toAriaKeyShortcuts('Shift+F2')).toBe('Shift+F2');
    expect(toAriaKeyShortcuts('Delete')).toBe('Delete');
    expect(toAriaKeyShortcuts('Alt+Enter')).toBe('Alt+Enter');
    expect(toAriaKeyShortcuts('Ctrl+;')).toBe('Control+;');
  });

  it('Mac の記号', () => {
    expect(toAriaKeyShortcuts('⌘C')).toBe('Meta+C');
    expect(toAriaKeyShortcuts('⇧F2')).toBe('Shift+F2');
    expect(toAriaKeyShortcuts('⌘⇧Z')).toBe('Meta+Shift+Z');
    expect(toAriaKeyShortcuts('Cmd+V')).toBe('Meta+V');
  });

  it('矢印は Arrow…(引かずに動かす項目。2.12.0)', () => {
    expect(toAriaKeyShortcuts('Alt+Shift+←')).toBe('Alt+Shift+ArrowLeft');
    expect(toAriaKeyShortcuts('Alt+Shift+↓')).toBe('Alt+Shift+ArrowDown');
    expect(toAriaKeyShortcuts('⌥⇧→')).toBe('Alt+Shift+ArrowRight');
    expect(toAriaKeyShortcuts('⌥⇧↑')).toBe('Alt+Shift+ArrowUp');
  });

  it('読めない文は undefined', () => {
    expect(toAriaKeyShortcuts('Ctrl+V を使う')).toBeUndefined();
    expect(toAriaKeyShortcuts('(Ctrl+V を使う)')).toBeUndefined();
    expect(toAriaKeyShortcuts('')).toBeUndefined();
    expect(toAriaKeyShortcuts('Hyper+X')).toBeUndefined();
    expect(toAriaKeyShortcuts('右クリック')).toBeUndefined();
  });
});