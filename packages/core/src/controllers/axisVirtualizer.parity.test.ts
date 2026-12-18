// 追加(2026-12-18 / 依存ゼロ): 自前の axisVirtualizer が、それまで使っていた @tanstack/virtual-core 3.20.0 の Virtualizer と
//   同じ入力で同じ結果になることを、2 つを並べて同じ操作を続けて確かめます(描く項目・全体の長さ・知らせの回数と sync)。
//   操作は本体グリッドの列(横・幅は列ごとに違う・scrollMargin = 左固定ペインの幅・getTotalSize を呼ばない)と、
//   列フィルターの画面の候補の一覧(縦・高さは同じ・getTotalSize を呼ぶ)の使い方をまねて、乱数で並べます。
//   virtual-core はこのテストだけの依存で、ルートの devDependencies に 3.20.0 で固定しています(写した版。上げると
//   後の版の変更で食い違いうるので、上げるときはこのテストで差を見て、写すかどうかを決める)。
//   利用者の手元に入っていた後の版(3.21〜3.22.1)の変更は写していません(スクロールの書き込みと要素を測る道の作り替えが
//   中心で、この 2 つの使い道には出ない。2026-12-18 の見直しで 3.22.1 とも実ブラウザで並べて描く範囲に差が無いことを確かめた)。
//   わざと変えた所(DF-1): 隠した要素(display: none)の位置の読み方。ここの FakeBox は隠しても scrollLeft を 0 にしないので
//   2 つは同じに動き、隠したときの違いは axisVirtualizer.test.ts が見ます。
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Virtualizer,
  elementScroll,
  observeElementOffset,
  observeElementRect,
} from '@tanstack/virtual-core';
import { createAxisVirtualizer, type AxisVirtualizer } from './axisVirtualizer';

// 大きさと位置を手で決める要素です(jsdom はレイアウトを計算しないため)。scrollTo は位置を書くだけで、
//   scroll イベントはテストが出します(ブラウザでも書き込みのイベントは後から来る)。
type FakeBox = {
  element: HTMLDivElement;
  set: (next: Partial<{ clientWidth: number; clientHeight: number; scrollWidth: number; scrollHeight: number; scrollLeft: number; scrollTop: number }>) => void;
  writes: Array<{ left?: number; top?: number }>;
};

const createBox = (): FakeBox => {
  const element = document.createElement('div');
  document.body.appendChild(element);
  const state = { clientWidth: 0, clientHeight: 0, scrollWidth: 0, scrollHeight: 0, scrollLeft: 0, scrollTop: 0 };
  for (const key of Object.keys(state) as Array<keyof typeof state>) {
    Object.defineProperty(element, key, {
      configurable: true,
      get: () => state[key],
      set: (value: number) => {
        state[key] = value;
      },
    });
  }
  const writes: Array<{ left?: number; top?: number }> = [];
  element.scrollTo = ((options: ScrollToOptions) => {
    writes.push({ ...(options.left !== undefined ? { left: options.left } : {}), ...(options.top !== undefined ? { top: options.top } : {}) });
    if (options.left !== undefined) {
      state.scrollLeft = Math.max(0, Math.min(options.left, state.scrollWidth - state.clientWidth));
    }
    if (options.top !== undefined) {
      state.scrollTop = Math.max(0, Math.min(options.top, state.scrollHeight - state.clientHeight));
    }
  }) as typeof element.scrollTo;
  return { element, set: (next) => Object.assign(state, next), writes };
};

// ResizeObserver は手で鳴らします(observe した要素ごとにコールバックを覚える)。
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

// 決まった並びの乱数(mulberry32)。
const createRandom = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// アダプタと同じく、幅 0 の大きさは渡しません(BR-1)。
const observeShownElementRect: typeof observeElementRect = (instance, cb) =>
  observeElementRect(instance, (rect) => {
    if (rect.width) {
      cb(rect);
    }
  });

type Params = {
  count: number;
  sizes: number[];
  scrollMargin: number;
  overscan: number;
};

type Pair = {
  ours: AxisVirtualizer;
  theirs: Virtualizer<HTMLDivElement, Element>;
  oursLog: boolean[];
  theirsLog: boolean[];
  oursBox: FakeBox;
  theirsBox: FakeBox;
  apply: (params: Params) => void;
  oursCleanup: (() => void) | null;
  theirsCleanup: (() => void) | null;
};

const RESET_DELAY = 4;

const createPair = (horizontal: boolean, params: Params): Pair => {
  const oursLog: boolean[] = [];
  const theirsLog: boolean[] = [];
  const pair = {} as Pair;
  pair.oursLog = oursLog;
  pair.theirsLog = theirsLog;
  pair.oursBox = createBox();
  pair.theirsBox = createBox();
  const oursOptions = (next: Params) => ({
    count: next.count,
    horizontal,
    getScrollElement: () => pair.oursBox.element,
    estimateSize: (index: number) => next.sizes[index] ?? 120,
    overscan: next.overscan,
    scrollMargin: next.scrollMargin,
    isScrollingResetDelay: RESET_DELAY,
    onChange: (_: AxisVirtualizer, sync: boolean) => {
      oursLog.push(sync);
    },
  });
  const theirsOptions = (next: Params) => ({
    count: next.count,
    horizontal,
    getScrollElement: () => pair.theirsBox.element,
    estimateSize: (index: number) => next.sizes[index] ?? 120,
    overscan: next.overscan,
    scrollMargin: next.scrollMargin,
    isScrollingResetDelay: RESET_DELAY,
    observeElementRect: observeShownElementRect,
    observeElementOffset,
    scrollToFn: elementScroll,
    onChange: (_: Virtualizer<HTMLDivElement, Element>, sync: boolean) => {
      theirsLog.push(sync);
    },
  });
  pair.ours = createAxisVirtualizer(oursOptions(params));
  pair.theirs = new Virtualizer<HTMLDivElement, Element>(theirsOptions(params));
  pair.apply = (next) => {
    pair.ours.setOptions(oursOptions(next));
    pair.theirs.setOptions(theirsOptions(next));
  };
  pair.oursCleanup = null;
  pair.theirsCleanup = null;
  return pair;
};

const snapshot = (items: ReadonlyArray<{ index: number; key: unknown; start: number; end: number; size: number; lane: number }>) =>
  items.map((item) => [item.index, item.key, item.start, item.end, item.size, item.lane]);

// 1 回の「描く」(アダプタと同じ順: オプションを渡す → 項目を読む → 描いた後に要素を読み直す)。
const render = (pair: Pair, params: Params, withTotal: boolean) => {
  pair.apply(params);
  const ours = snapshot(pair.ours.getVirtualItems());
  const theirs = snapshot(pair.theirs.getVirtualItems());
  expect(ours).toEqual(theirs);
  if (withTotal) {
    expect(pair.ours.getTotalSize()).toBe(pair.theirs.getTotalSize());
  }
  pair.ours.syncElement();
  pair.theirs._willUpdate();
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('axisVirtualizer と @tanstack/virtual-core 3.20.0 の比較', () => {
  beforeEach(() => {
    observers.clear();
    vi.stubGlobal('ResizeObserver', ManualResizeObserver);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  const scenarios: Array<{ name: string; horizontal: boolean; withTotal: boolean; varied: boolean }> = [
    { name: '本体グリッドの列(横・幅はまちまち・全体の長さは読まない)', horizontal: true, withTotal: false, varied: true },
    { name: '候補の一覧(縦・高さは同じ・全体の長さを読む)', horizontal: false, withTotal: true, varied: false },
    { name: '横・幅はまちまち・全体の長さを読む', horizontal: true, withTotal: true, varied: true },
  ];

  for (const scenario of scenarios) {
    for (let seed = 1; seed <= 25; seed += 1) {
      it(`${scenario.name} / seed ${seed}`, async () => {
        const random = createRandom(seed * 7919 + (scenario.horizontal ? 1 : 0) + (scenario.withTotal ? 2 : 0));
        const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
        const makeSizes = (count: number) =>
          Array.from({ length: count }, () => (scenario.varied ? int(40, 260) : 28));
        let count = int(0, 120);
        let params: Params = {
          count,
          sizes: makeSizes(count),
          scrollMargin: scenario.horizontal ? int(0, 1) * int(0, 400) : 0,
          overscan: scenario.horizontal ? 8 : 10,
        };
        const pair = createPair(scenario.horizontal, params);
        const contentSize = () => params.scrollMargin + params.sizes.slice(0, params.count).reduce((sum, size) => sum + size, 0) + int(0, 1) * int(0, 300);
        const setViewport = (main: number, cross: number) => {
          const content = Math.max(contentSize(), main);
          for (const box of [pair.oursBox, pair.theirsBox]) {
            box.set(
              scenario.horizontal
                ? { clientWidth: main, clientHeight: cross, scrollWidth: content }
                : { clientWidth: cross, clientHeight: main, scrollHeight: content },
            );
          }
        };
        setViewport(int(200, 1200), int(100, 600));
        // 最初の描画(まだつないでいない)→ つなぐ。
        render(pair, params, scenario.withTotal);
        pair.oursCleanup = pair.ours.mount();
        pair.theirsCleanup = pair.theirs._didMount();
        pair.ours.syncElement();
        pair.theirs._willUpdate();
        render(pair, params, scenario.withTotal);

        const scrollTo = (offset: number) => {
          for (const box of [pair.oursBox, pair.theirsBox]) {
            box.set(scenario.horizontal ? { scrollLeft: offset } : { scrollTop: offset });
            box.element.dispatchEvent(new Event('scroll'));
          }
        };

        for (let step = 0; step < 220; step += 1) {
          const op = int(0, 12);
          if (op <= 4) {
            // スクロール(ときどき最後より先 = 一覧が縮んだ直後の形)。
            const max = Math.max(contentSize() - (scenario.horizontal ? pair.oursBox.element.clientWidth : pair.oursBox.element.clientHeight), 0);
            scrollTo(int(0, 9) === 0 ? max + int(0, 500) : int(0, max));
          } else if (op === 5) {
            // 同じ位置の scroll イベント(Safari / Firefox が描いた後に出すことがある)。
            scrollTo(scenario.horizontal ? pair.oursBox.element.scrollLeft : pair.oursBox.element.scrollTop);
          } else if (op === 6) {
            // 見える大きさが変わる(ときどき隠れて幅 0)。
            if (int(0, 5) === 0) {
              for (const box of [pair.oursBox, pair.theirsBox]) {
                box.set({ clientWidth: 0, clientHeight: 0 });
              }
            } else {
              setViewport(int(150, 1400), int(80, 700));
            }
            fireResize(pair.oursBox.element);
            fireResize(pair.theirsBox.element);
          } else if (op === 7) {
            // 件数が変わる(列を足す・隠す)。
            count = int(0, 160);
            params = { ...params, count, sizes: makeSizes(count) };
          } else if (op === 8) {
            // 大きさだけ変わる(列の幅を変えた)。measure() を呼ぶまで古い大きさのまま。
            params = { ...params, sizes: makeSizes(params.count) };
            if (int(0, 1) === 0) {
              pair.ours.measure();
              pair.theirs.measure();
            }
          } else if (op === 9) {
            // 左固定ペインの幅が変わる。
            params = { ...params, scrollMargin: scenario.horizontal ? int(0, 500) : 0 };
          } else if (op === 10) {
            // 止まった判定を待つ。
            await sleep(RESET_DELAY + 6);
          } else if (op === 11) {
            // 外してつなぎ直す(開発時の StrictMode の作り直しと同じ形)。
            pair.oursCleanup?.();
            pair.theirsCleanup?.();
            pair.oursCleanup = pair.ours.mount();
            pair.theirsCleanup = pair.theirs._didMount();
          } else {
            // 要素の付け替え(前の位置を新しい要素へ書く)。
            const oursOld = pair.oursBox;
            pair.oursBox = createBox();
            pair.theirsBox = createBox();
            setViewport(int(200, 1200), int(100, 600));
            oursOld.element.remove();
          }
          // ときどき描かずに次の操作へ(続けて届いたイベントを 1 回で描く形)。
          if (int(0, 3) !== 0) {
            render(pair, params, scenario.withTotal);
          }
          expect(pair.oursLog).toEqual(pair.theirsLog);
          expect(pair.oursBox.writes).toEqual(pair.theirsBox.writes);
        }
        pair.oursCleanup?.();
        pair.theirsCleanup?.();
        // 外した後は止まった判定のタイマーからも知らせない。
        const before = pair.oursLog.length;
        scrollTo(10);
        await sleep(RESET_DELAY + 6);
        expect(pair.oursLog.length).toBe(before);
      });
    }
  }
});