// 追加(非依存化 ③-14): columnMenuController のテストです(React 非依存で直接呼ぶ)。
//   hooks/useColumnMenuController.test.ts(特性テスト 3 件)と対になり、こちらは配置の反転 / maxHeight と
//   座標アンカーの scroll close を固定します。
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createColumnMenuController } from './columnMenuController';
import type { GridColumn } from '../model/gridTypes.unbound';

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const column: GridColumn<object> = { key: 'a', title: 'A', width: 100 };
const ctx = (x: number, y: number) => ({ clientX: x, clientY: y, preventDefault: vi.fn(), stopPropagation: vi.fn() });

describe('columnMenuController', () => {
  it('座標アンカー: 下にはみ出すなら上へ反転し、scroll で閉じる。無効時は開かない', () => {
    const c = createColumnMenuController<object>();
    c.update({ visibleColumns: [column], enableColumnMenu: false, gridRootRef: { current: null } });
    c.openFromContextMenu(column, ctx(100, 100));
    expect(c.getSnapshot().columnKey).toBeNull();

    c.update({ visibleColumns: [column], enableColumnMenu: true, gridRootRef: { current: null } });
    c.openFromContextMenu(column, ctx(100, 760));
    const layout = c.getSnapshot().layout;
    expect(layout?.width).toBe(220);
    // 反転(760 - 289 = 471)。
    expect(layout?.top).toBe(471);
    window.dispatchEvent(new Event('scroll'));
    expect(c.getSnapshot().columnKey).toBeNull();
  });

  it('開いていないメニューの close はフォーカスを動かさない(実アプリの点検 CA1-01)', () => {
    const root = document.createElement('div');
    root.tabIndex = 0;
    const outside = document.createElement('input');
    document.body.append(root, outside);
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => (run(0), 1));
    const c = createColumnMenuController<object>();
    c.update({ visibleColumns: [column], enableColumnMenu: true, gridRootRef: { current: root } });
    outside.focus();
    c.close();
    expect(document.activeElement).toBe(outside);
    c.dispose();
  });

  // 追加(1.1.0 の確かめ直しの見直し): 画面に収まらないメニューの中のスクロールでは閉じない(右クリックで開いたとき)。
  it('座標アンカー: メニュー自身のスクロールでは閉じない', () => {
    const c = createColumnMenuController<object>();
    const panel = document.createElement('div');
    const item = document.createElement('button');
    panel.appendChild(item);
    document.body.appendChild(panel);
    c.panelRef.current = panel;
    c.update({ visibleColumns: [column], enableColumnMenu: true, gridRootRef: { current: null } });
    c.openFromContextMenu(column, ctx(100, 100));
    panel.dispatchEvent(new Event('scroll'));
    expect(c.getSnapshot().columnKey).toBe('a');
    document.dispatchEvent(new Event('scroll'));
    expect(c.getSnapshot().columnKey).toBeNull();
    c.dispose();
  });

  it('ボタンアンカー: 収まらないときは maxHeight を付け、dispose でリスナーが外れる', () => {
    const c = createColumnMenuController<object>();
    c.update({ visibleColumns: [column], enableColumnMenu: true, gridRootRef: { current: null } });
    const button = document.createElement('button');
    document.body.appendChild(button);
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({
      top: 700, bottom: 720, left: 300, right: 400, width: 100, height: 20, x: 300, y: 700, toJSON: () => ({}),
    } as DOMRect);
    c.openFromButtonClick(column, { detail: 1, currentTarget: button, preventDefault: vi.fn(), stopPropagation: vi.fn() });
    const layout = c.getSnapshot().layout;
    expect(layout?.left).toBe(180);
    // 下(720 + 6 + 289 > 760)にも上(700 - 289 - 6 = 405 ≥ 8)へ反転できる → 反転。
    expect(layout?.top).toBe(405);
    c.dispose();
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(c.getSnapshot().columnKey).toBe('a');
  });

  // 追加(2.12.0 / アクセシビリティ、WCAG 2.5.2): 押した瞬間ではなく離したとき(click)に開きます。
  it('⋮ ボタン: 押しただけでは開かず click で開く。開いているときの押下は閉じて、続く click では開き直さない', () => {
    const c = createColumnMenuController<object>();
    c.update({ visibleColumns: [column], enableColumnMenu: true, gridRootRef: { current: null } });
    const button = document.createElement('button');
    document.body.appendChild(button);
    const base = { currentTarget: button, preventDefault: vi.fn(), stopPropagation: vi.fn() };
    const press = () => c.openFromButton(column, { ...base, button: 0, pointerType: 'mouse' });
    press();
    expect(c.getSnapshot().columnKey).toBeNull();
    c.openFromButtonClick(column, { ...base, detail: 1 });
    expect(c.getSnapshot().columnKey).toBe('a');
    press();
    expect(c.getSnapshot().columnKey).toBeNull();
    c.openFromButtonClick(column, { ...base, detail: 1 });
    expect(c.getSnapshot().columnKey).toBeNull();
    // 押下を伴わない click(読み上げソフトや音声入力の「押す」)でも開く。
    c.openFromButtonClick(column, { ...base, detail: 0 });
    expect(c.getSnapshot().columnKey).toBe('a');
    // 閉じるために押してボタンの外で離しても(click が来ない)、次の読み上げソフトの「押す」は無視しない。
    press();
    expect(c.getSnapshot().columnKey).toBeNull();
    c.openFromButtonClick(column, { ...base, detail: 0 });
    expect(c.getSnapshot().columnKey).toBe('a');
    c.dispose();
  });

  // 追加(2.12.0 / アクセシビリティ): 「列の幅…」の欄。
  describe('幅を打つ欄(openWidth)', () => {
    const openBox = (onCancel = vi.fn()) => {
      const frames: FrameRequestCallback[] = [];
      vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => frames.push(run));
      const c = createColumnMenuController<object>();
      c.update({ visibleColumns: [column], enableColumnMenu: true, gridRootRef: { current: null } });
      const panel = document.createElement('div');
      panel.innerHTML = '<button id="less">−</button><input value="120" /><button id="done">決定</button>';
      document.body.append(panel);
      c.panelRef.current = panel;
      c.openFromContextMenu(column, ctx(100, 100));
      c.openWidth(onCancel);
      frames.forEach((run) => run(0));
      return { c, panel, onCancel, input: panel.querySelector('input')! };
    };
    const press = (target: Element, key: string, init: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
      target.dispatchEvent(event);
      return event;
    };

    it('閉じているメニューでは何もしない。開いた欄にフォーカスし、文字を選ぶ', () => {
      const closed = createColumnMenuController<object>();
      closed.openWidth(vi.fn());
      expect(closed.getSnapshot().widthOpen).not.toBe(true);

      const { c, input } = openBox();
      expect(c.getSnapshot()).toMatchObject({ columnKey: 'a', widthOpen: true });
      expect(document.activeElement).toBe(input);
      expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
      c.dispose();
    });

    it('Escape は幅を戻してから閉じる。ほかの閉じ方(決定・外側)では戻さない', () => {
      const { c, input, onCancel } = openBox();
      press(input, 'Escape');
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(c.getSnapshot().columnKey).toBeNull();
      expect(c.getSnapshot().widthOpen).not.toBe(true);

      const other = openBox();
      other.c.close();
      expect(other.onCancel).not.toHaveBeenCalled();
      expect(other.c.getSnapshot().widthOpen).not.toBe(true);
      // 次に開いたメニューは項目から始まる。
      other.c.openFromContextMenu(column, ctx(100, 100));
      expect(other.c.getSnapshot().widthOpen).not.toBe(true);
      other.c.dispose();
    });

    it('Tab は欄とボタンの中で回り、表のスクロールでは閉じない', () => {
      const { c, panel, input } = openBox();
      const done = panel.querySelector<HTMLElement>('#done')!;
      done.focus();
      expect(press(done, 'Tab').defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(panel.querySelector('#less'));
      press(document.activeElement!, 'Tab', { shiftKey: true });
      expect(document.activeElement).toBe(done);
      input.focus();
      expect(press(input, 'Tab').defaultPrevented).toBe(false);
      // ↑↓ は欄のもの(メニューの項目の移動に使わない)。
      expect(press(input, 'ArrowDown').defaultPrevented).toBe(false);
      window.dispatchEvent(new Event('scroll'));
      expect(c.getSnapshot().columnKey).toBe('a');
      c.dispose();
    });
  });
});