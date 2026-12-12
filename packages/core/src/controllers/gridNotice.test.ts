// 追加(1.18.0 / 右クリックの標準の項目): セルの近くに数秒だけ出す短い案内のテストです。
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hideGridNotice, showGridNotice } from './gridNotice';

const rectOf = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const setup = () => {
  const root = document.createElement('div');
  root.getBoundingClientRect = () => rectOf(100, 100, 600, 400);
  document.body.appendChild(root);
  const anchor = document.createElement('div');
  root.appendChild(anchor);
  return { root, anchor };
};

describe('showGridNotice', () => {
  it('器の末尾に role="status" の要素を足し、次のフレームで文を入れ、時間がたったら外す', () => {
    const { root, anchor } = setup();
    anchor.getBoundingClientRect = () => rectOf(150, 160, 80, 24);
    showGridNotice(root, anchor, '読めませんでした', 1000);
    const notice = root.querySelector<HTMLElement>('.ssg-grid-notice');
    expect(notice?.getAttribute('role')).toBe('status');
    expect(notice?.getAttribute('aria-live')).toBe('polite');
    expect(notice?.textContent).toBe('');
    vi.advanceTimersByTime(0);
    expect(notice?.textContent).toBe('読めませんでした');
    // セルの下(器の中の位置)。
    expect(notice?.style.top).toBe('88px');
    expect(notice?.style.left).toBe('50px');
    vi.advanceTimersByTime(1000);
    expect(root.querySelector('.ssg-grid-notice')).toBeNull();
  });

  it('続けて出したら同じ要素を使い、時間を数え直す。下に入らなければセルの上、描かれていなければ左上', () => {
    const { root, anchor } = setup();
    anchor.getBoundingClientRect = () => rectOf(150, 480, 80, 24);
    showGridNotice(root, anchor, '1 回目', 1000);
    vi.advanceTimersByTime(800);
    showGridNotice(root, null, '2 回目', 1000);
    vi.advanceTimersByTime(0);
    const notices = root.querySelectorAll<HTMLElement>('.ssg-grid-notice');
    expect(notices).toHaveLength(1);
    expect(notices[0]?.textContent).toBe('2 回目');
    expect(notices[0]?.style.top).toBe('4px');
    vi.advanceTimersByTime(800);
    expect(root.querySelector('.ssg-grid-notice')).not.toBeNull();
    vi.advanceTimersByTime(300);
    expect(root.querySelector('.ssg-grid-notice')).toBeNull();
    // 下に入らないセル(器の下端の近く)は上に置く。
    showGridNotice(root, anchor, '上', 1000);
    expect(root.querySelector<HTMLElement>('.ssg-grid-notice')?.style.top).toBe(`${480 - 100 - 4 - 30}px`);
  });

  it('次の操作(器の中のキー・押す・ホイール・スクロール)で消える。出した操作のイベントでは消えない(1.19.0 / MR1-01)', () => {
    for (const type of ['keydown', 'pointerdown', 'wheel', 'scroll']) {
      const { root, anchor } = setup();
      anchor.getBoundingClientRect = () => rectOf(150, 160, 80, 24);
      showGridNotice(root, anchor, '案内', 4000);
      // 文を入れる前(同じ操作の中)のイベントでは消えない。
      anchor.dispatchEvent(new Event(type, { bubbles: true }));
      expect(root.querySelector('.ssg-grid-notice')).not.toBeNull();
      vi.advanceTimersByTime(0);
      expect(root.querySelector('.ssg-grid-notice')?.textContent).toBe('案内');
      // スクロールは泡立たないので、器の中の要素のスクロールも捕まえる(capture)。
      anchor.dispatchEvent(new Event(type, { bubbles: type !== 'scroll' }));
      expect(root.querySelector('.ssg-grid-notice')).toBeNull();
      root.remove();
    }
  });

  it('消した後は見張りを外す。hideGridNotice でも消える。次の案内はまた出る', () => {
    const { root, anchor } = setup();
    anchor.getBoundingClientRect = () => rectOf(150, 160, 80, 24);
    showGridNotice(root, anchor, '1', 4000);
    vi.advanceTimersByTime(0);
    hideGridNotice(root);
    expect(root.querySelector('.ssg-grid-notice')).toBeNull();
    const remove = vi.spyOn(root, 'removeEventListener');
    showGridNotice(root, anchor, '2', 4000);
    vi.advanceTimersByTime(0);
    expect(root.querySelector('.ssg-grid-notice')?.textContent).toBe('2');
    anchor.dispatchEvent(new Event('keydown', { bubbles: true }));
    expect(root.querySelector('.ssg-grid-notice')).toBeNull();
    expect(remove).toHaveBeenCalledTimes(4);
    // 時間切れの後に何も残らない(外した要素を二度外さない)。
    vi.advanceTimersByTime(5000);
    expect(root.querySelector('.ssg-grid-notice')).toBeNull();
  });

  it('文を入れた後の幅で器の右端に収める(セルの左端より右へは動かさない。1.19.0 / MR1-06)', () => {
    const { root, anchor } = setup();
    // 器の右端の近くのセル(器の中の left = 480)。案内の幅 200 → 600 - 200 - 4 = 396 へ寄せる。
    anchor.getBoundingClientRect = () => rectOf(580, 160, 110, 24);
    const original = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      return this.classList.contains('ssg-grid-notice') ? rectOf(0, 0, 200, 28) : original.call(this);
    };
    try {
      showGridNotice(root, anchor, '右端', 1000);
      expect(root.querySelector<HTMLElement>('.ssg-grid-notice')?.style.left).toBe('280px');
      vi.advanceTimersByTime(0);
      expect(root.querySelector<HTMLElement>('.ssg-grid-notice')?.style.left).toBe('396px');
      // 左のセルでは短い案内はセルの左端のまま。
      anchor.getBoundingClientRect = () => rectOf(150, 160, 80, 24);
      showGridNotice(root, anchor, '左', 1000);
      vi.advanceTimersByTime(0);
      expect(root.querySelector<HTMLElement>('.ssg-grid-notice')?.style.left).toBe('50px');
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original;
    }
  });
});