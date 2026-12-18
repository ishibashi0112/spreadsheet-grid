// 追加(2026-12-18 / DF-1): axisVirtualizer の、virtual-core からわざと変えた所のテストです。
//   横にスクロールした直後にタブや <dialog> で表を隠し(display: none)、出し直すと中央の列が空になっていました。
//   隠した要素の scrollLeft は 0 と読めるので、止まった判定(150ms 後)が 0 を覚え、出し直したとき(ブラウザは位置を
//   戻すが scroll イベントは出ない)に左端の範囲を描いていたためです(virtual-core 3.20.0〜3.22.1 も同じ)。
//   virtual-core と同じに動く所は axisVirtualizer.parity.test.ts が見ます。
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAxisVirtualizer, type AxisVirtualizer } from './axisVirtualizer';

// 大きさと位置を手で決める要素です。hide() は display: none の形(大きさ 0・scrollLeft は 0 と読める)、
//   show() は出し直した形(ブラウザが覚えていた位置を戻す。restore: false で戻さないブラウザの形)。
//   DOM から外れた要素も、ブラウザと同じく大きさと位置を 0 と読みます。
const createBox = () => {
  const element = document.createElement('div');
  document.body.appendChild(element);
  const state = { clientWidth: 0, clientHeight: 0, scrollWidth: 0, scrollHeight: 0, scrollLeft: 0, scrollTop: 0 };
  let hidden = false;
  let kept = 0;
  for (const key of Object.keys(state) as Array<keyof typeof state>) {
    Object.defineProperty(element, key, {
      configurable: true,
      get: () => (hidden || !element.isConnected ? 0 : state[key]),
      set: (value: number) => {
        state[key] = value;
      },
    });
  }
  element.scrollTo = ((options: ScrollToOptions) => {
    if (options.left !== undefined && !hidden) {
      state.scrollLeft = Math.max(0, Math.min(options.left, state.scrollWidth - state.clientWidth));
    }
  }) as typeof element.scrollTo;
  return {
    element,
    set: (next: Partial<typeof state>) => Object.assign(state, next),
    scrollTo: (left: number) => {
      state.scrollLeft = left;
      element.dispatchEvent(new Event('scroll'));
    },
    hide: () => {
      kept = state.scrollLeft;
      hidden = true;
    },
    show: (restore = true) => {
      hidden = false;
      state.scrollLeft = restore ? kept : 0;
    },
  };
};

const observers = new Map<Element, Set<() => void>>();
class ManualResizeObserver {
  private readonly callback: () => void;
  constructor(callback: () => void) {
    this.callback = callback;
  }
  observe(target: Element) {
    let set = observers.get(target);
    if (!set) {
      set = new Set();
      observers.set(target, set);
    }
    set.add(this.callback);
  }
  unobserve(target: Element) {
    observers.get(target)?.delete(this.callback);
  }
  disconnect() {}
}
const fireResize = (target: Element) => {
  for (const callback of [...(observers.get(target) ?? [])]) {
    callback();
  }
};

const RESET_DELAY = 4;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// 本体グリッドの列と同じ形(横・幅 100 の列が 100 本・overscan 0 で範囲そのものを見る)。
const setup = () => {
  const box = createBox();
  box.set({ clientWidth: 500, clientHeight: 300, scrollWidth: 10000 });
  const notified: boolean[] = [];
  const virtualizer: AxisVirtualizer = createAxisVirtualizer({
    count: 100,
    horizontal: true,
    getScrollElement: () => box.element,
    estimateSize: () => 100,
    overscan: 0,
    isScrollingResetDelay: RESET_DELAY,
    onChange: (_, sync) => {
      notified.push(sync);
    },
  });
  const cleanup = virtualizer.mount();
  virtualizer.syncElement();
  const firstIndex = () => virtualizer.getVirtualItems()[0]?.index ?? null;
  return { box, virtualizer, notified, cleanup, firstIndex };
};

describe('axisVirtualizer: 隠した表を出し直したとき(DF-1)', () => {
  beforeEach(() => {
    observers.clear();
    vi.stubGlobal('ResizeObserver', ManualResizeObserver);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('スクロールの直後に隠しても、止まった判定で位置を 0 にしない', async () => {
    const { box, virtualizer, notified, cleanup, firstIndex } = setup();
    box.scrollTo(5000);
    expect(firstIndex()).toBe(50);
    // 止まった判定の前に隠す(タブの切り替え・<dialog> を閉じる)。
    box.hide();
    fireResize(box.element);
    notified.length = 0;
    await sleep(RESET_DELAY + 6);
    // 止まった印(sync = false)は知らせるが、範囲は 5000 のまま。
    expect(notified).toEqual([false]);
    expect(firstIndex()).toBe(50);
    // 出し直す(ブラウザは位置を戻すが scroll イベントは出ない)。
    box.show();
    fireResize(box.element);
    expect(firstIndex()).toBe(50);
    expect(virtualizer.scrollRect).toEqual({ width: 500, height: 300 });
    cleanup();
  });

  it('外した要素(DOM から外れた)の止まった判定でも位置を 0 にしない', async () => {
    const { box, cleanup, firstIndex } = setup();
    box.scrollTo(3000);
    box.element.remove();
    await sleep(RESET_DELAY + 6);
    expect(firstIndex()).toBe(30);
    cleanup();
  });

  it('出し直したときにブラウザが位置を戻さなければ、要素の本当の位置(0)に合わせる', async () => {
    const { box, notified, cleanup, firstIndex } = setup();
    box.scrollTo(5000);
    await sleep(RESET_DELAY + 6);
    expect(firstIndex()).toBe(50);
    box.hide();
    fireResize(box.element);
    notified.length = 0;
    box.show(false);
    fireResize(box.element);
    expect(firstIndex()).toBe(0);
    // 止まった形のまま 1 回だけ知らせる。
    expect(notified).toEqual([false]);
    cleanup();
  });

  it('出し直して位置が同じなら知らせない(隠した間に大きさも同じ)', async () => {
    const { box, notified, cleanup, firstIndex } = setup();
    box.scrollTo(2000);
    await sleep(RESET_DELAY + 6);
    box.hide();
    fireResize(box.element);
    notified.length = 0;
    box.show();
    fireResize(box.element);
    expect(notified).toEqual([]);
    expect(firstIndex()).toBe(20);
    cleanup();
  });

  it('隠したまま要素の位置を書いたときは、出し直した後の位置に合わせる', () => {
    // 1 つ目の要素で 4000 までスクロールしてから、隠れた 2 つ目の要素へ付け替える(書き込みは隠れていて効かない)。
    const { box, virtualizer, cleanup, firstIndex } = setup();
    box.scrollTo(4000);
    const next = createBox();
    next.set({ clientWidth: 500, clientHeight: 300, scrollWidth: 10000 });
    next.hide();
    virtualizer.setOptions({
      count: 100,
      horizontal: true,
      getScrollElement: () => next.element,
      estimateSize: () => 100,
      overscan: 0,
      isScrollingResetDelay: RESET_DELAY,
    });
    virtualizer.syncElement();
    expect(firstIndex()).toBe(40);
    // 出したとき要素は 0 のまま: 描く範囲も要素に合わせる(列が空にならない)。
    next.show(false);
    fireResize(next.element);
    expect(firstIndex()).toBe(0);
    cleanup();
  });
});