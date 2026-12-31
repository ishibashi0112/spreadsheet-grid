// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeSectionReorderedKeys, handleChooserHandleKey } from './chooserHandleKeys';
import type { ChooserColumnRef } from './chooserHandleKeys';

const ITEMS: ChooserColumnRef[] = [
  { key: 'id', pane: 'left' },
  { key: 'a', pane: 'center' },
  { key: 'q1', pane: 'center' },
  { key: 'q2', pane: 'center' },
  { key: 'b', pane: 'center' },
];

const press = (
  key: string,
  column: string,
  options: { canMove?: boolean; ctrlKey?: boolean; clampDropIndex?: (key: string, pane: string, index: number) => number } = {},
) => {
  const onReorderColumns = vi.fn();
  const event = new KeyboardEvent('keydown', { key, ctrlKey: options.ctrlKey ?? false, cancelable: true });
  const item = ITEMS.find((candidate) => candidate.key === column)!;
  handleChooserHandleKey(event, {
    handle: document.querySelector<HTMLElement>(`[data-chooser-row="${column}"] .ssg-chooser-handle`)!,
    items: ITEMS,
    item: { ...item, title: `列 ${column}` },
    canMove: options.canMove ?? true,
    clampDropIndex: options.clampDropIndex,
    movedText: '{column} を {position} 番目へ動かしました',
    onReorderColumns,
  });
  return { event, onReorderColumns };
};

const mountPanel = () => {
  document.body.innerHTML = `<div role="dialog">${ITEMS.map(({ key }) => `<div data-chooser-row="${key}"><span class="ssg-chooser-handle" tabindex="0"></span></div>`).join('')}</div>`;
};

describe('handleChooserHandleKey', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('↑ / ↓ で同じ区分の中を 1 つ動かし、描いた後に同じ列のつまみへフォーカスを戻して読み上げる', async () => {
    mountPanel();
    const { event, onReorderColumns } = press('ArrowDown', 'a');
    expect(event.defaultPrevented).toBe(true);
    expect(onReorderColumns).toHaveBeenCalledWith(['id', 'q1', 'a', 'q2', 'b']);
    await vi.waitFor(() => {
      expect((document.activeElement?.parentElement as HTMLElement).dataset['chooserRow']).toBe('a');
      expect(document.querySelector('[role="dialog"] [data-ssg-announcer]')?.textContent).toContain('列 a を 3 番目へ動かしました');
    });
    expect(press('ArrowUp', 'b').onReorderColumns).toHaveBeenCalledWith(['id', 'a', 'q1', 'b', 'q2']);
  });

  it('隣が列のグループなら飛び越え、グループの中の列はグループの外へ出ない', () => {
    mountPanel();
    // q1・q2 がグループ。グループに入らない列はその前か後ろ(区分の中の 1 か 3)、グループの列は 1..3 にだけ置ける。
    const clampDropIndex = (key: string, _pane: string, index: number) =>
      key.startsWith('q') ? Math.max(1, Math.min(3, index)) : index === 2 ? 1 : index;
    expect(press('ArrowDown', 'a', { clampDropIndex }).onReorderColumns).toHaveBeenCalledWith(['id', 'q1', 'q2', 'a', 'b']);
    expect(press('ArrowUp', 'b', { clampDropIndex }).onReorderColumns).toHaveBeenCalledWith(['id', 'a', 'b', 'q1', 'q2']);
    expect(press('ArrowUp', 'q1', { clampDropIndex }).onReorderColumns).not.toHaveBeenCalled();
    expect(press('ArrowDown', 'q2', { clampDropIndex }).onReorderColumns).not.toHaveBeenCalled();
  });

  it('区分の端・動かせないとき・修飾キー・ほかのキーでは動かさない', () => {
    mountPanel();
    expect(press('ArrowDown', 'id').onReorderColumns).not.toHaveBeenCalled();
    expect(press('ArrowUp', 'a').onReorderColumns).not.toHaveBeenCalled();
    expect(press('ArrowDown', 'b').onReorderColumns).not.toHaveBeenCalled();
    expect(press('ArrowDown', 'a', { canMove: false }).onReorderColumns).not.toHaveBeenCalled();
    const withCtrl = press('ArrowDown', 'a', { ctrlKey: true });
    expect(withCtrl.onReorderColumns).not.toHaveBeenCalled();
    expect(withCtrl.event.defaultPrevented).toBe(false);
  });
});

describe('computeSectionReorderedKeys', () => {
  it('左 → 中央 → 右の順に並べて返し、動かない差し込み先では null', () => {
    const mixed: ChooserColumnRef[] = [
      { key: 'a', pane: 'center' },
      { key: 'id', pane: 'left' },
      { key: 'b', pane: 'center' },
    ];
    expect(computeSectionReorderedKeys(mixed, 'a', 2)).toEqual(['id', 'b', 'a']);
    expect(computeSectionReorderedKeys(mixed, 'a', 1)).toBeNull();
    expect(computeSectionReorderedKeys(mixed, 'none', 0)).toBeNull();
  });
});