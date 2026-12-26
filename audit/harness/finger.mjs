// 指の入力(t-touch.mjs と t-cards.mjs が使う)。Chromium は CDP で本物の指の入力を送る。ほかのブラウザは CDP が無いので、同じ順の
//   PointerEvent / TouchEvent / click をページの中で送る(指の下の要素を選ぶのは本物の elementFromPoint。スクロールとジェスチャーの
//   奪い合いは Chromium だけで見る)。
import { BROWSER } from './pw.mjs';

export const REAL_TOUCH = BROWSER === 'chromium';

export const createFinger = async (page) => {
  if (REAL_TOUCH) {
    const cdp = await page.context().newCDPSession(page);
    const send = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    return { send, down: (p) => send('touchStart', [p]), move: (p) => send('touchMove', [p]), up: () => send('touchEnd', []), cancel: () => send('touchCancel', []) };
  }
  await page.evaluate(() => {
    let target = null;
    let last = null;
    let start = null;
    let prevented = false;
    let capture = null;
    const pointer = (type, on, p) =>
      on.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: type !== 'pointercancel', composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, clientX: p.x, clientY: p.y, view: window }));
    const touch = (type, on, p) => {
      const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
      const points = type === 'touchend' ? [] : [{ identifier: 1, target, clientX: p.x, clientY: p.y }];
      Object.defineProperties(event, { touches: { value: points }, targetTouches: { value: points }, changedTouches: { value: [{ identifier: 1, target, clientX: p.x, clientY: p.y }] } });
      on.dispatchEvent(event);
      return event.defaultPrevented;
    };
    // Shadow root の中のグリッドでは、host ではなく中の要素に触る。
    const elementAt = (p) => {
      let element = document.elementFromPoint(p.x, p.y);
      while (element?.shadowRoot?.elementFromPoint(p.x, p.y)) element = element.shadowRoot.elementFromPoint(p.x, p.y);
      if (element === null) throw new Error(`画面の外: ${p.x},${p.y} / ${innerWidth}x${innerHeight}`);
      return element;
    };
    window.__finger = {
      down: (p) => { target = elementAt(p); start = last = p; prevented = false; capture = target; pointer('pointerover', target, p); pointer('pointerdown', target, p); prevented = touch('touchstart', target, p); },
      move: (p) => { last = p; pointer('pointermove', capture, p); touch('touchmove', target, p); },
      up: () => {
        pointer('pointerup', capture, last);
        prevented = touch('touchend', target, last) || prevented;
        if (!prevented && target.isConnected && Math.hypot(last.x - start.x, last.y - start.y) < 10) {
          if (target.matches('input, textarea')) target.focus(); // 本物の指なら、この後の mousedown で入力欄に入る
          target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1, clientX: last.x, clientY: last.y, view: window }));
        }
      },
      cancel: () => { pointer('pointercancel', capture, last); touch('touchend', target, last); },
      // 触れて 40ms で離す。離すのもページの中で予約する(台本から「離す」を送る形だと、機械が混んだときに届くのが遅れて、タップが長押し = 450ms になる)。
      tap: (p) => {
        window.__finger.isTapping = true;
        window.__finger.down(p);
        window.setTimeout(() => {
          window.__finger.isTapping = false;
          window.__finger.up();
        }, 40);
      },
    };
  });
  const call = (name) => (p) => page.evaluate(([key, point]) => window.__finger[key](point), [name, p ?? null]);
  const tap = async (p) => {
    await call('tap')(p);
    for (let i = 0; i < 100 && (await page.evaluate(() => window.__finger.isTapping)); i++) await page.waitForTimeout(20);
  };
  return { down: call('down'), move: call('move'), up: call('up'), cancel: call('cancel'), tap };
};

export const middle = async (locator, at = {}) => {
  const box = await locator.boundingBox();
  return { x: box.x + (at.x ?? box.width / 2), y: box.y + (at.y ?? box.height / 2) };
};

export const createHand = async (page) => {
  const finger = await createFinger(page);
  const hand = {
    ...finger,
    tap: async (p) => {
      if (finger.tap) await finger.tap(p);
      else {
        await finger.down(p);
        await page.waitForTimeout(40);
        await finger.up();
      }
      await page.waitForTimeout(100);
    },
    // 続けて 2 回のタップ(間は 300ms まで。混んだ計測機でも間に合うように、間をあけずに打つ)。
    // 2 回のタップの間が 300ms を超えるとダブルタップにならない(表の決まり。離した時刻どうし)。機械が混んで間が空いたときは、待ってから押し直す。
    doubleTap: async (p) => {
      await page.evaluate(() => {
        if (window.__upTimes === undefined) window.addEventListener('pointerup', (event) => window.__upTimes.push(event.timeStamp), true);
        window.__upTimes = [];
      });
      for (let round = 0; round < 6; round++) {
        for (let i = 0; i < 2; i++) {
          await finger.down(p);
          await page.waitForTimeout(20);
          await finger.up();
          await page.waitForTimeout(20);
        }
        const times = await page.evaluate(() => window.__upTimes.splice(0));
        if (times.length === 2 && times[1] - times[0] < 290) break;
        await page.waitForTimeout(500);
      }
      await page.waitForTimeout(150);
    },
    press: async (p, ms = 560) => {
      await finger.down(p);
      await page.waitForTimeout(ms);
      await finger.up();
      await page.waitForTimeout(260);
    },
    // 引いて止める(離さない)。フィルのつまみは、少し押さえてから引く(hold。すぐ払うとスクロール)。
    pull: async (from, to, steps = 8, hold = 0) => {
      await finger.down(from);
      if (hold > 0) await page.waitForTimeout(hold);
      for (let i = 1; i <= steps; i++) {
        await finger.move({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
        await page.waitForTimeout(16);
      }
    },
    drag: async (from, to, steps = 8, hold = 0) => {
      await hand.pull(from, to, steps, hold);
      await finger.up();
      await page.waitForTimeout(160);
    },
  };
  return hand;
};