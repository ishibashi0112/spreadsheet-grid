// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleSortLevelKey } from './sortLevelKeys';

const press = (key: string, options: { index: number; canMove?: boolean; shiftKey?: boolean }) => {
  const onMove = vi.fn();
  const event = new KeyboardEvent('keydown', { key, shiftKey: options.shiftKey ?? false, cancelable: true });
  const handle = document.querySelectorAll<HTMLElement>('.ssg-sort-handle')[options.index];
  handleSortLevelKey(event, {
    handle,
    index: options.index,
    count: 3,
    canMove: options.canMove ?? true,
    column: '金額',
    movedText: '{column} を優先順位 {priority} へ動かしました',
    onMove,
  });
  return { event, onMove };
};

const mountPanel = () => {
  document.body.innerHTML = `<div role="dialog"><div class="ssg-sort-list">${'<div data-sort-level><span class="ssg-sort-handle" tabindex="0"></span></div>'.repeat(3)}</div></div>`;
};

describe('handleSortLevelKey', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('↑ / ↓ で 1 つ動かし、描いた後に動いた先のつまみへフォーカスを移して読み上げる', async () => {
    mountPanel();
    const { event, onMove } = press('ArrowDown', { index: 1 });
    expect(event.defaultPrevented).toBe(true);
    expect(onMove).toHaveBeenCalledWith(1, 2);
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(document.querySelectorAll('.ssg-sort-handle')[2]);
      expect(document.querySelector('[role="dialog"] [data-ssg-announcer]')?.textContent).toContain('金額 を優先順位 3 へ動かしました');
    });
    expect(press('ArrowUp', { index: 1 }).onMove).toHaveBeenCalledWith(1, 0);
  });

  it('端・動かせないとき・修飾キー・ほかのキーでは動かさない', () => {
    mountPanel();
    expect(press('ArrowUp', { index: 0 }).onMove).not.toHaveBeenCalled();
    expect(press('ArrowDown', { index: 2 }).onMove).not.toHaveBeenCalled();
    expect(press('ArrowDown', { index: 0, canMove: false }).onMove).not.toHaveBeenCalled();
    const shifted = press('ArrowDown', { index: 0, shiftKey: true });
    expect(shifted.onMove).not.toHaveBeenCalled();
    expect(shifted.event.defaultPrevented).toBe(false);
    expect(press('Enter', { index: 0 }).event.defaultPrevented).toBe(false);
  });
});