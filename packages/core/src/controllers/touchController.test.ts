// 追加(2.10.0 / タッチ操作 touch): 指の操作のコントローラ(つまみ・長押し・下の要素へのタップの渡し方)のテストです。
//   画面の大きさや座標が要る所の実際の動きは audit/harness/t-touch.mjs(実ブラウザ)で確かめます。
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GridPaneLayout } from '../logic/geometry';
import { createUniformRowMetrics } from '../logic/verticalGeometry';
import type { GridColumn } from '../model/gridTypes.unbound';
import {
  createTouchController,
  FILL_HOLD_MS,
  LONG_PRESS_MS,
  TOUCH_ATTRIBUTE,
  type TouchControllerArgs,
} from './touchController';

type Row = { id: number };

const paneLayout: GridPaneLayout<Row> = {
  left: { pane: 'left', entries: [], totalWidth: 0 },
  center: {
    pane: 'center',
    entries: [0, 1, 2].map((index) => ({
      column: { key: `c${index}` } as GridColumn<Row>,
      logicalIndex: index,
      paneLocalStart: index * 100,
      paneLocalSize: 100,
      paneLocalEnd: index * 100 + 100,
    })),
    totalWidth: 300,
  },
  right: { pane: 'right', entries: [], totalWidth: 0 },
};

let root: HTMLElement;
let scroller: HTMLElement;
let cell: HTMLElement;
let under: Element[];

const makeArgs = (overrides: Partial<TouchControllerArgs<Row>> = {}) => {
  const spies = {
    startFill: vi.fn<NonNullable<TouchControllerArgs<Row>['startFill']>>(),
    startHandleDrag: vi.fn<TouchControllerArgs<Row>['startHandleDrag']>(),
    cancelPendingTouchTap: vi.fn<() => void>(),
    noteFollowMove: vi.fn<TouchControllerArgs<Row>['noteFollowMove']>(),
    isEditing: vi.fn<() => boolean>(() => false),
    finishEditing: vi.fn<() => void>(),
    onLongPress: vi.fn<TouchControllerArgs<Row>['onLongPress']>(() => true),
  };
  const args: TouchControllerArgs<Row> = {
    menuRef: { current: null },
    closeMenu: vi.fn(),
    gridRootRef: { current: root },
    scrollContainerRef: { current: scroller },
    isTouching: () => false,
    geometry: {
      paneLayout,
      rowMetrics: createUniformRowMetrics(20, 20),
      rowCount: 20,
      windowFirstRow: 0,
      windowLastRow: 19,
      overlayBaseOffset: 0,
      bodyLayerTranslateY: 0,
      headerHeight: 30,
      footerHeight: 0,
      contentHeight: 430,
      leftLeadingWidth: 0,
      centerLeadingWidth: 0,
      rightLeadingWidth: 0,
      leftPaneTotalWidth: 0,
      rightPaneTotalWidth: 0,
      totalScrollWidth: 300,
      viewportWidth: 300,
      viewportHeight: 200,
    },
    range: { r0: 1, r1: 3, c0: 1, c1: 1 },
    fillTarget: null,
    ...spies,
    ...overrides,
  };
  return { args, spies };
};

const fire = (target: EventTarget, type: string, init: PointerEventInit = {}) => {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    ...init,
  });
  // 偽の時計の時刻にします(フィルのつまみは、触れてから動くまでの時間で見分ける)。
  Object.defineProperty(event, 'timeStamp', { value: performance.now() });
  target.dispatchEvent(event);
  return event;
};
const fireTouch = (target: EventTarget, type: 'touchstart' | 'touchmove' | 'touchend') => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [{}] });
  Object.defineProperty(event, 'timeStamp', { value: performance.now() });
  target.dispatchEvent(event);
  return event;
};
const handle = (name: string) => scroller.querySelector<HTMLElement>(`[data-ssg-touch-handle="${name}"]`)!;
const isShown = (name: string) => {
  const element = scroller.querySelector<HTMLElement>(`[data-ssg-touch-handle="${name}"]`);
  return element !== null && element.closest<HTMLElement>('.ssg-touch-handle-row')!.style.visibility === '';
};

beforeEach(() => {
  vi.useFakeTimers();
  root = document.createElement('div');
  root.tabIndex = -1;
  root.className = 'ssg-root';
  scroller = document.createElement('div');
  Object.defineProperties(scroller, { offsetWidth: { value: 300 }, offsetHeight: { value: 200 }, clientWidth: { value: 300, configurable: true } });
  scroller.getBoundingClientRect = () => new DOMRect(0, 0, 300, 200);
  cell = document.createElement('div');
  cell.className = 'ssg-body-cell';
  scroller.append(cell);
  root.append(scroller);
  document.body.append(root);
  under = [cell];
  // jsdom には無い。つまみの層も一番上に入れて返す(実ブラウザと同じ)。
  Object.defineProperty(document, 'elementsFromPoint', {
    configurable: true,
    value: () => [...scroller.querySelectorAll('.ssg-touch-handle'), ...under, root, document.body],
  });
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
  Reflect.deleteProperty(document, 'elementsFromPoint');
});

describe('つまみ', () => {
  it('指で触ったときだけ出し、マウスが来たら隠す。外すと跡を残さない', () => {
    const controller = createTouchController<Row>();
    const { args } = makeArgs();
    controller.update(args);
    expect(scroller.querySelector('.ssg-touch-layer')).toBeNull();
    expect(root.hasAttribute(TOUCH_ATTRIBUTE)).toBe(false);

    fire(cell, 'pointerdown');
    expect(root.hasAttribute(TOUCH_ATTRIBUTE)).toBe(true);
    const layer = scroller.querySelector<HTMLElement>('.ssg-touch-layer')!;
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    expect(layer.style).toMatchObject({ width: '300px', height: '430px' });
    expect([isShown('start'), isShown('end'), isShown('fill')]).toEqual([true, true, true]);
    expect(handle('start').parentElement!.style.left).toBe('100px');
    expect(handle('start').closest<HTMLElement>('.ssg-touch-handle-row')!.style.top).toBe('50px');
    expect(handle('end').parentElement!.style.left).toBe('200px');
    expect(handle('end').closest<HTMLElement>('.ssg-touch-handle-row')!.style.top).toBe('110px');

    fire(cell, 'pointerover', { pointerType: 'mouse' });
    expect(root.hasAttribute(TOUCH_ATTRIBUTE)).toBe(false);
    expect(isShown('start')).toBe(false);
    controller.dispose();
    expect(scroller.children).toHaveLength(1);
  });

  it('部品を読む前から指で触っていたら、つないだときに出す。範囲が無い・フィルが無い表では出さない', () => {
    const controller = createTouchController<Row>();
    const { args } = makeArgs({ isTouching: () => true, startFill: null });
    controller.update(args);
    expect([isShown('start'), isShown('end'), isShown('fill')]).toEqual([true, true, false]);
    controller.update({ ...args, range: null });
    expect([isShown('start'), isShown('end')]).toEqual([false, false]);
    controller.update(args);
    expect(isShown('start')).toBe(true);
    controller.dispose();
    expect(root.hasAttribute(TOUCH_ATTRIBUTE)).toBe(false);
  });

  it('見出しの下に隠れたらスクロールの間も隠し、戻ると出す', () => {
    const controller = createTouchController<Row>();
    controller.update(makeArgs({ isTouching: () => true }).args);
    scroller.scrollTop = 60;
    scroller.dispatchEvent(new Event('scroll'));
    expect([isShown('start'), isShown('end')]).toEqual([false, true]);
    scroller.scrollTop = 0;
    scroller.dispatchEvent(new Event('scroll'));
    expect(isShown('start')).toBe(true);
    controller.dispose();
  });

  it('引くと反対の角を起点に範囲のドラッグを始める(少し動くまでは始めない)', () => {
    const controller = createTouchController<Row>();
    const { args, spies } = makeArgs({ isTouching: () => true });
    controller.update(args);
    expect(fire(handle('end'), 'pointerdown', { clientX: 210, clientY: 120 }).defaultPrevented).toBe(true);
    fire(window, 'pointermove', { clientX: 212, clientY: 121 });
    expect(spies.startHandleDrag).not.toHaveBeenCalled();
    fire(window, 'pointermove', { clientX: 220, clientY: 130 });
    expect(spies.noteFollowMove).toHaveBeenCalledWith({ row: 1, col: 1 });
    // つまみが指すのは角のセルの内側 (200 - 16, 110 - 10)。押した点とのずれ。
    expect(spies.startHandleDrag.mock.calls).toEqual([
      [{ pointerId: 1, anchor: { row: 1, col: 1 }, focus: { row: 3, col: 1 }, clientX: 220, clientY: 130, offsetX: 26, offsetY: 20 }],
    ]);
    expect(document.activeElement).toBe(root);
    fire(window, 'pointermove', { clientX: 260, clientY: 160 });
    fire(window, 'pointerup', { clientX: 260, clientY: 160 });
    expect(spies.startHandleDrag).toHaveBeenCalledTimes(1);

    fire(handle('start'), 'pointerdown', { clientX: 95, clientY: 45 });
    fire(window, 'pointermove', { clientX: 80, clientY: 45 });
    expect(spies.startHandleDrag.mock.calls[1][0]).toMatchObject({ anchor: { row: 3, col: 1 }, focus: { row: 1, col: 1 } });

    controller.dispose();
  });

  it('フィルのつまみは、少し押さえてから引いたときだけフィルにする(さっと払ったらスクロール)', () => {
    const controller = createTouchController<Row>();
    const { args, spies } = makeArgs({ isTouching: () => true });
    controller.update(args);
    const onTap = vi.fn();
    cell.addEventListener('pointerdown', onTap);
    const press = () => fire(handle('fill'), 'pointerdown', { clientX: 95, clientY: 120 });
    const isReady = () => handle('fill').parentElement?.querySelector('.ssg-touch-handle-mark')?.hasAttribute('data-ssg-ready');
    scroller.style.overflow = 'auto';
    scroller.scrollTop = 100;

    // すぐに払う: 指の動きのぶんスクロールする。後からゆっくりになっても始めず、離してもタップにしない。
    press();
    vi.advanceTimersByTime(FILL_HOLD_MS - 1);
    fire(window, 'pointermove', { clientX: 95, clientY: 110 });
    expect(scroller.scrollTop).toBe(110);
    vi.advanceTimersByTime(FILL_HOLD_MS);
    expect(isReady()).toBe(false);
    fire(window, 'pointermove', { clientX: 95, clientY: 60 });
    expect(scroller.scrollTop).toBe(160);
    fire(window, 'pointerup', { clientX: 95, clientY: 60 });
    expect(spies.startFill).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();

    // 指が揺れただけのタップは、下のセルへ渡す。
    press();
    fire(window, 'pointermove', { clientX: 95, clientY: 125 });
    fire(window, 'pointerup', { clientX: 95, clientY: 125 });
    expect(onTap).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(FILL_HOLD_MS);
    expect(isReady()).toBe(false);

    // 押さえてから引く: 引けるようになったら印を大きくし、離すまで続ける。
    scroller.scrollTop = 0;
    press();
    vi.advanceTimersByTime(FILL_HOLD_MS - 1);
    expect(isReady()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(isReady()).toBe(true);
    fire(window, 'pointermove', { clientX: 95, clientY: 140 });
    expect(spies.startFill.mock.calls[0][0]).toMatchObject({ button: 0, pointerId: 1, touchOffset: { x: 95 - 116, y: 20 } });
    expect(isReady()).toBe(true);
    fire(window, 'pointerup', { clientX: 95, clientY: 140 });
    expect(isReady()).toBe(false);
    expect(scroller.scrollTop).toBe(0);
    controller.dispose();
  });

  it('フィルのつまみは、押さえている間に指が少し動いても引ける', () => {
    const controller = createTouchController<Row>();
    const { args, spies } = makeArgs({ isTouching: () => true });
    controller.update(args);
    fire(handle('fill'), 'pointerdown', { clientX: 95, clientY: 120 });
    vi.advanceTimersByTime(FILL_HOLD_MS / 2);
    fire(window, 'pointermove', { clientX: 95, clientY: 128 });
    expect(spies.startFill).not.toHaveBeenCalled();
    vi.advanceTimersByTime(FILL_HOLD_MS / 2);
    fire(window, 'pointermove', { clientX: 95, clientY: 130 });
    expect(spies.startFill).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('指を離した合図が届かないままほかの画面へ移ったら、押している途中のものを捨てる', () => {
    const controller = createTouchController<Row>();
    const { args, spies } = makeArgs({ isTouching: () => true });
    controller.update(args);
    fire(handle('end'), 'pointerdown', { clientX: 210, clientY: 120 });
    window.dispatchEvent(new Event('blur'));
    fire(window, 'pointermove', { clientX: 260, clientY: 160 });
    expect(spies.startHandleDrag).not.toHaveBeenCalled();
    fire(cell, 'pointerdown');
    window.dispatchEvent(new Event('blur'));
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(spies.onLongPress).not.toHaveBeenCalled();
    controller.dispose();
  });

  it('動かさずに離したら、下にあるセルのタップと click にする', () => {
    const controller = createTouchController<Row>();
    const { args, spies } = makeArgs({ isTouching: () => true });
    controller.update(args);
    const seen: string[] = [];
    for (const type of ['pointerdown', 'click']) {
      cell.addEventListener(type, () => seen.push(type));
    }
    window.addEventListener('pointerup', () => seen.push('pointerup'), { once: true });
    fire(handle('end'), 'pointerdown', { clientX: 210, clientY: 120 });
    expect(seen).toEqual([]);
    fire(handle('end'), 'pointerup', { clientX: 210, clientY: 120 });
    handle('end').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: 210, clientY: 120 }));
    expect(seen).toEqual(['pointerdown', 'pointerup', 'click']);
    expect(spies.startHandleDrag).not.toHaveBeenCalled();
    // 渡した pointerdown を自分で拾って、長押しの待ちを始めない。
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(spies.onLongPress).not.toHaveBeenCalled();
    controller.dispose();
  });

  // 本物の指の順番(pointerdown → touchstart → pointerup → touchend → click)。
  describe('触れた時点でブラウザの処理を止める(iOS の文字の選択を出さない)', () => {
    const setup = (overrides: Partial<TouchControllerArgs<Row>> = {}) => {
      const controller = createTouchController<Row>();
      const { args, spies } = makeArgs({ isTouching: () => true, ...overrides });
      controller.update(args);
      const seen: string[] = [];
      for (const type of ['pointerdown', 'click']) {
        cell.addEventListener(type, () => seen.push(type));
      }
      const press = (name: string, at: PointerEventInit) => {
        const element = handle(name);
        // 見えている印は、角 (200, 110) / (100, 110) を真ん中にした 16px。
        const mark = element.nextElementSibling!;
        const x = name === 'fill' ? 100 : 200;
        mark.getBoundingClientRect = () => new DOMRect(x - 8, 102, 16, 16);
        fire(element, 'pointerdown', at);
        return fireTouch(element, 'touchstart').defaultPrevented;
      };
      const release = (name: string, at: PointerEventInit) => {
        fire(handle(name), 'pointerup', at);
        fireTouch(handle(name), 'touchend');
      };
      return { controller, seen, press, release, ...spies };
    };

    it('つまみの touchstart を止め、タップの click は自分で 1 回だけ作る', () => {
      const { controller, seen, press, release } = setup({ startFill: vi.fn() });
      const at = { clientX: 210, clientY: 125 };
      expect(press('end', at)).toBe(true);
      release('end', at);
      expect(seen).toEqual(['pointerdown', 'click']);
      // 止めたのに click が来ても(合成の指など)、もう一度は渡さない。
      handle('end').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...at }));
      expect(seen).toEqual(['pointerdown', 'click']);
      expect(press('fill', { clientX: 95, clientY: 125 })).toBe(true);
      release('fill', { clientX: 95, clientY: 125 });
      expect(seen).toEqual(['pointerdown', 'click', 'pointerdown', 'click']);
      // つまみでない所は止めない(スクロールとタップのまま)。
      expect(fireTouch(cell, 'touchstart').defaultPrevented).toBe(false);
      controller.dispose();
    });

    it('つまみを押さえてから引かずに離したら、選んだ範囲を残す(下のセルを押したことにしない)', () => {
      const { controller, seen, press, release, onLongPress } = setup({ startFill: vi.fn() });
      for (const [name, at] of [['fill', { clientX: 96, clientY: 114 }], ['end', { clientX: 202, clientY: 112 }]] as const) {
        press(name, at);
        vi.advanceTimersByTime(LONG_PRESS_MS);
        release(name, at);
      }
      expect(seen).toEqual([]);
      expect(onLongPress).not.toHaveBeenCalled();
      controller.dispose();
    });

    it('印から離れた所の長押しは下のセルのもの: 開いたら click を作らず、何も開かなければふつうのタップ', () => {
      const { controller, seen, press, release, onLongPress } = setup();
      const at = { clientX: 218, clientY: 128 };
      press('end', at);
      vi.advanceTimersByTime(LONG_PRESS_MS);
      expect(onLongPress).toHaveBeenCalledTimes(1);
      release('end', at);
      expect(seen).toEqual([]);
      onLongPress.mockReturnValue(false);
      press('end', at);
      vi.advanceTimersByTime(LONG_PRESS_MS);
      release('end', at);
      expect(seen).toEqual(['pointerdown', 'click']);
      controller.dispose();
    });

    it('引いた・取り消されたときは click を作らない', () => {
      const { controller, seen, press, release, startHandleDrag } = setup();
      press('end', { clientX: 202, clientY: 112 });
      fire(window, 'pointermove', { clientX: 230, clientY: 150 });
      expect(startHandleDrag).toHaveBeenCalledTimes(1);
      release('end', { clientX: 230, clientY: 150 });
      press('end', { clientX: 202, clientY: 112 });
      fire(window, 'pointercancel');
      fireTouch(handle('end'), 'touchend');
      expect(seen).toEqual([]);
      controller.dispose();
    });
  });

  it('フィルを引いている間は、フィルのつまみを引いた先の端へ動かす', () => {
    const controller = createTouchController<Row>();
    const { args } = makeArgs({ isTouching: () => true });
    const place = () => {
      const row = handle('fill').closest<HTMLElement>('.ssg-touch-handle-row')!;
      const anchor = handle('fill').closest<HTMLElement>('.ssg-touch-handle-anchor')!;
      return [anchor.style.left, row.style.top];
    };
    controller.update(args);
    const rest = place();
    controller.update({ ...args, fillTarget: { direction: 'down', range: { startRow: 4, endRow: 6, startCol: 1, endCol: 1 } } });
    expect(place()).toEqual([rest[0], '170px']);
    controller.update(args);
    expect(place()).toEqual(rest);
    controller.dispose();
  });
});

describe('隠した後と、シートの外側', () => {
  it('隠れている間は置き直さず、また見えたら今のスクロールの位置で置き直す', () => {
    const callbacks: (() => void)[] = [];
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          callbacks.push(callback);
        }
        observe = () => undefined;
        disconnect = disconnect;
      },
    );
    const controller = createTouchController<Row>();
    const { args } = makeArgs({ isTouching: () => true });
    scroller.scrollTop = 100;
    controller.update(args);
    expect(isShown('start')).toBe(false);
    // 隠すとスクロールの位置は 0 と読める。
    Object.defineProperty(scroller, 'clientWidth', { value: 0, configurable: true });
    scroller.scrollTop = 0;
    controller.update({ ...args });
    expect(isShown('start')).toBe(false);
    Object.defineProperty(scroller, 'clientWidth', { value: 300, configurable: true });
    scroller.scrollTop = 0;
    callbacks.forEach((callback) => callback());
    expect(isShown('start')).toBe(true);
    controller.dispose();
    expect(disconnect).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('シートの間に外側へ触ったタップは、どこにも届かない。バーの間・シートの中・マウスはそのまま', () => {
    const controller = createTouchController<Row>();
    const menu = document.createElement('div');
    menu.className = 'ssg-touch-panel ssg-touch-sheet';
    const item = document.createElement('button');
    menu.append(item);
    const outside = document.createElement('button');
    document.body.append(menu, outside);
    const seen: string[] = [];
    [item, outside, cell].forEach((element, index) => {
      element.addEventListener('pointerdown', () => seen.push(`${index} down`));
      element.addEventListener('click', () => seen.push(`${index} click`));
    });
    const tap = (target: Element, pointerType = 'touch') => {
      seen.length = 0;
      fire(target, 'pointerdown', { pointerType });
      fire(target, 'pointerup', { pointerType });
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      return [...seen];
    };
    const { args } = makeArgs({ menuRef: { current: menu } });
    controller.update(args);
    expect(tap(outside)).toEqual([]);
    expect(tap(cell)).toEqual([]);
    expect(args.closeMenu).toHaveBeenCalledTimes(2);
    expect(tap(item)).toEqual(['0 down', '0 click']);
    expect(tap(outside, 'mouse')).toEqual(['1 down', '1 click']);
    menu.className = 'ssg-touch-panel ssg-touch-bar';
    expect(tap(outside)).toEqual(['1 down', '1 click']);
    controller.update({ ...args, menuRef: { current: null } });
    expect(tap(outside)).toEqual(['1 down', '1 click']);
    expect(args.closeMenu).toHaveBeenCalledTimes(2);
    controller.dispose();
  });
});

describe('長押し', () => {
  const setup = (overrides: Partial<TouchControllerArgs<Row>> = {}) => {
    const controller = createTouchController<Row>();
    const { args, spies } = makeArgs(overrides);
    controller.update(args);
    return { controller, ...spies };
  };

  it('450ms 押すと 1 回だけ呼び、控えのタップを捨て、離した後の click を止める', () => {
    const { controller, onLongPress, cancelPendingTouchTap } = setup();
    const onClick = vi.fn();
    cell.addEventListener('click', onClick);
    fire(cell, 'pointerdown', { clientX: 120, clientY: 60 });
    vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    expect(onLongPress).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLongPress.mock.calls).toEqual([[{ target: cell, clientX: 120, clientY: 60 }]]);
    expect(cancelPendingTouchTap).toHaveBeenCalledTimes(1);
    // 押したまま少し動いてもスクロールさせない。
    const touchMove = new Event('touchmove', { bubbles: true, cancelable: true });
    cell.dispatchEvent(touchMove);
    expect(touchMove.defaultPrevented).toBe(true);
    fire(cell, 'pointerup');
    cell.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(onClick).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    fire(cell, 'pointerdown');
    fire(cell, 'pointerup');
    cell.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(onClick).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('何も開かなかったら、ふつうのタップのまま', () => {
    const { controller, cancelPendingTouchTap } = setup({ onLongPress: () => false });
    const onClick = vi.fn();
    cell.addEventListener('click', onClick);
    fire(cell, 'pointerdown');
    vi.advanceTimersByTime(LONG_PRESS_MS);
    fire(cell, 'pointerup');
    cell.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(cancelPendingTouchTap).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it.each<[string, () => void]>([
    ['9px より動いた', () => fire(window, 'pointermove', { clientX: 10, clientY: 0 })],
    ['離した', () => fire(cell, 'pointerup')],
    ['取り消された', () => fire(cell, 'pointercancel')],
    ['スクロールした', () => scroller.dispatchEvent(new Event('scroll'))],
    ['2 本目の指が付いた', () => fire(cell, 'pointerdown', { pointerId: 2, isPrimary: false })],
    ['マウスで押した', () => fire(cell, 'pointerdown', { pointerId: 9, pointerType: 'mouse' })],
  ])('待っている間に%sら長押しにしない', (_, interrupt) => {
    const { controller, onLongPress } = setup();
    fire(cell, 'pointerdown');
    fire(window, 'pointermove', { clientX: 3, clientY: 3 });
    interrupt();
    vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    expect(onLongPress).not.toHaveBeenCalled();
    controller.dispose();
  });

  it('セルと行番号だけ。見出し・セルの中の押せるもの・展開行のカード・中に置いた別の表では始めない', () => {
    const { controller, onLongPress } = setup();
    const hold = (target: Element) => {
      onLongPress.mockClear();
      fire(target, 'pointerdown');
      vi.advanceTimersByTime(LONG_PRESS_MS);
      fire(target, 'pointerup');
      return onLongPress.mock.calls.length;
    };
    const add = (html: string) => {
      const box = document.createElement('div');
      box.innerHTML = html;
      scroller.append(box);
      return box.querySelector('[data-target]')!;
    };
    expect(hold(add('<div class="ssg-row-header-cell" data-target>1</div>'))).toBe(1);
    expect(hold(add('<div class="ssg-body-cell"><span data-target>文字</span></div>'))).toBe(1);
    expect(hold(add('<div class="ssg-header-cell" data-target>名前</div>'))).toBe(0);
    expect(hold(add('<div class="ssg-body-cell"><button data-target>開く</button></div>'))).toBe(0);
    expect(hold(add('<div class="ssg-body-cell"><a href="/x"><b data-target>開く</b></a></div>'))).toBe(0);
    expect(hold(add('<div class="ssg-body-cell"><input data-target /></div>'))).toBe(0);
    expect(hold(add('<div class="ssg-body-cell"><i role="checkbox" data-target></i></div>'))).toBe(0);
    // チェックボックスの列の印は、セルそのものと同じ。
    expect(hold(add('<div class="ssg-body-cell"><i role="checkbox" class="ssg-cell-checkbox" data-target></i></div>'))).toBe(1);
    expect(hold(add('<div data-ssg-detail><div class="ssg-body-cell" data-target>中</div></div>'))).toBe(0);
    expect(hold(add('<div class="ssg-root"><div class="ssg-body-cell" data-target>別の表</div></div>'))).toBe(0);
    controller.dispose();
  });

  it('展開行のカードの中に置いた表でも、その表のセルの長押しは効く', () => {
    const card = document.createElement('div');
    card.dataset.ssgDetail = '';
    document.body.append(card);
    card.append(root);
    const { controller, onLongPress } = setup();
    fire(cell, 'pointerdown');
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('待っている間に行が差し替わったら、同じ行のセルで開き、別の行になっていたら開かない', () => {
    const { controller, onLongPress } = setup();
    const addRow = (key: string) => {
      const row = document.createElement('div');
      row.dataset.rowKey = key;
      row.innerHTML = '<div class="ssg-body-cell">値</div>';
      scroller.append(row);
      return row;
    };
    const holdWhile = (change: (row: HTMLElement) => void) => {
      onLongPress.mockClear();
      const row = addRow('a');
      fire(row.firstElementChild!, 'pointerdown');
      change(row);
      vi.advanceTimersByTime(LONG_PRESS_MS);
      fire(window, 'pointerup');
      return onLongPress.mock.calls.map(([press]) => press.target);
    };
    const replaceWith = (key: string) => (row: HTMLElement) => {
      row.remove();
      under = [addRow(key).firstElementChild!];
    };
    expect(holdWhile(() => undefined)).toHaveLength(1);
    const same = holdWhile(replaceWith('a'));
    expect(same).toEqual([under[0]]);
    expect(holdWhile(replaceWith('b'))).toEqual([]);
    // 要素を使い回して別の行を描いたとき。
    expect(holdWhile((row) => (row.dataset.rowKey = 'c'))).toEqual([]);
    controller.dispose();
  });

  it('編集中なら先に終え、行が動いた後(2 フレーム後)に開く。編集が続いていれば開かない', () => {
    let editing = true;
    const finishEditing = vi.fn(() => {
      editing = false;
    });
    const { controller, onLongPress, cancelPendingTouchTap } = setup({ isEditing: () => editing, finishEditing });
    fire(cell, 'pointerdown');
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(finishEditing).toHaveBeenCalledTimes(1);
    expect(cancelPendingTouchTap).toHaveBeenCalledTimes(1);
    expect(onLongPress).not.toHaveBeenCalled();
    expect(fireTouch(cell, 'touchmove').defaultPrevented).toBe(true);
    vi.advanceTimersByTime(40);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    fire(cell, 'pointerup');

    // 値が通らず、編集が続いている。
    editing = true;
    finishEditing.mockImplementation(() => undefined);
    fire(cell, 'pointerdown');
    vi.advanceTimersByTime(LONG_PRESS_MS + 40);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    fire(cell, 'pointerup');

    // 待っている間に次の指が触れた・表を外した。
    finishEditing.mockImplementation(() => {
      editing = false;
    });
    fire(cell, 'pointerdown');
    vi.advanceTimersByTime(LONG_PRESS_MS);
    fire(cell, 'pointerdown', { pointerId: 2 });
    fire(cell, 'pointerup', { pointerId: 2 });
    vi.advanceTimersByTime(40);
    editing = true;
    fire(cell, 'pointerdown');
    vi.advanceTimersByTime(LONG_PRESS_MS);
    controller.dispose();
    vi.advanceTimersByTime(40);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it('つまみの丸を押したまま待っても長押しにせず、丸から離れた所では下のセルの長押し', () => {
    const { controller, onLongPress } = setup({ isTouching: () => true });
    const mark = handle('end').nextElementSibling!;
    expect(mark.classList).toContain('ssg-touch-handle-mark--end');
    mark.getBoundingClientRect = () => new DOMRect(192, 102, 16, 16);
    fire(handle('end'), 'pointerdown', { clientX: 202, clientY: 112 });
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress).not.toHaveBeenCalled();
    fire(window, 'pointercancel');
    fire(handle('end'), 'pointerdown', { clientX: 230, clientY: 140 });
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLongPress.mock.calls[0][0].target).toBe(cell);
    controller.dispose();
  });

  it('Android の contextmenu は同じ長押しの合図にして止める。マウスの右クリックには触らない', () => {
    const { controller, onLongPress } = setup();
    const contextMenu = () => {
      const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
      cell.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(contextMenu()).toBe(false);
    fire(cell, 'pointerdown');
    vi.advanceTimersByTime(300);
    expect(contextMenu()).toBe(true);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    // 開いた後に遅れて来ても、2 回目は開かない。
    expect(contextMenu()).toBe(true);
    expect(onLongPress).toHaveBeenCalledTimes(1);
    fire(cell, 'pointerup');
    // マウスへ持ち替えたら、すぐの右クリックも止めない。
    fire(cell, 'pointerdown', { pointerType: 'mouse', button: 2 });
    expect(contextMenu()).toBe(false);
    controller.dispose();
  });

  it('IME の入力受けには、指の間だけ画面のキーボードを出さない印を付ける', () => {
    const input = document.createElement('textarea');
    input.setAttribute('data-ssg-ime-input', '');
    root.append(input);
    const { controller } = setup();
    fire(cell, 'pointerdown');
    expect(input.getAttribute('inputmode')).toBe('none');
    fire(cell, 'pointerdown', { pointerType: 'mouse' });
    expect(input.hasAttribute('inputmode')).toBe(false);
    fire(cell, 'pointerdown');
    controller.dispose();
    expect(input.hasAttribute('inputmode')).toBe(false);
  });
});