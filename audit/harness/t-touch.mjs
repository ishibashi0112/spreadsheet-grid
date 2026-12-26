// 追加(2.10.0): タッチ操作(touch)の実ブラウザでの確かめ。範囲のつまみ・フィルのつまみ・端での自動スクロール・長押しのバーとシート・
//   貼り付け / 元に戻すのボタン・ふつうのタップとスワイプが変わらないこと・touch を書かない表とマウスだけの端末では何も足さないこと。
//   Chromium は CDP で本物の指の入力を送る。ほかのブラウザは CDP が無いので、同じ順の PointerEvent / TouchEvent / click をページの中で送る
//   (指の下の要素を選ぶのは本物の elementFromPoint。スクロールとジェスチャーの奪い合いは Chromium だけで見る)。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。
import { open, check, skip, summary, waitIdle, unexpectedPageErrors, cell, header, events, clearEvents, rows, SUPPORTS, BROWSER, FRAMEWORK } from './pw.mjs';

const REAL_TOUCH = BROWSER === 'chromium';
// WebDriver の Firefox / WebKitGTK は窓を 500px より狭くできない。
const PHONE = { width: REAL_TOUCH ? 390 : 500, height: 780 };
const TOUCH_PROPS = { touch: true, enableContextMenu: 'standard', getContextMenuItems: undefined, fillHandle: true };

// ── 指 ──

const createFinger = async (page) => {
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

const middle = async (locator, at = {}) => {
  const box = await locator.boundingBox();
  return { x: box.x + (at.x ?? box.width / 2), y: box.y + (at.y ?? box.height / 2) };
};

const createHand = async (page) => {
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

// フィルのつまみを引く前に押さえる時間(core の FILL_HOLD_MS = 120ms より長く)。
const FILL_HOLD = 180;

// ── 表の状態 ──

const setProps = async (page, props) => {
  // WebDriver は undefined の項目を落とすので、外す props は名前で渡す。
  const cleared = Object.keys(props).filter((key) => props[key] === undefined);
  await page.evaluate(([patch, names]) => window.__setProps({ ...patch, ...Object.fromEntries(names.map((name) => [name, undefined])) }), [props, cleared]);
  await waitIdle(page, 120);
};
const selection = async (page) => {
  const value = await page.evaluate(() => window.__grid.getSelection());
  if (value === null || value === undefined || value.range === undefined) return String(value?.type ?? value);
  const { start, end } = value.range;
  return `${Math.min(start.row, end.row)},${Math.min(start.col, end.col)}-${Math.max(start.row, end.row)},${Math.max(start.col, end.col)}`;
};
// つまみの見えている丸の中心(見えていなければ null)。
const handles = (page) =>
  page.evaluate(() =>
    Object.fromEntries(
      ['start', 'end', 'fill'].map((name) => {
        const mark = document.querySelector(`.ssg-touch-handle-mark--${name}`);
        if (mark === null || getComputedStyle(mark).visibility === 'hidden') return [name, null];
        const rect = mark.getBoundingClientRect();
        return [name, { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }];
      }),
    ),
  );
const scrollTop = (page) => page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop);
const names = async (page, count = 16) => (await rows(page)).slice(0, count).map((row) => row.name).join();
const near = (a, b, px = 2) => a !== null && b !== null && Math.abs(a.x - b.x) <= px && Math.abs(a.y - b.y) <= px;
// セルの四隅(画面の px)。
const corners = async (page, from, to = from) => {
  const a = await cell(page, from[0], from[1]).boundingBox();
  const b = await cell(page, to[0], to[1]).boundingBox();
  return { topLeft: { x: a.x, y: a.y }, bottomRight: { x: b.x + b.width, y: b.y + b.height }, bottomLeft: { x: a.x, y: b.y + b.height } };
};
const pinOnlyId = (page) =>
  page.evaluate(() => window.__setColumns(window.__columns().map((column) => ({ ...column, pinned: column.key === 'id' ? 'left' : undefined }))));
const bar = (page) => page.locator('.ssg-touch-bar');
const sheet = (page) => page.locator('.ssg-touch-sheet');
const barTexts = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-touch-bar > button')].map((button) => button.getAttribute('aria-label') ?? button.textContent));

// ms 待ってから、終わりのある動き(シートの出入り・表のずれ)が止まるまで待つ(遅いブラウザでも同じ所を見るため)。
const settle = async (page, ms) => {
  await page.waitForTimeout(ms);
  for (let i = 0; i < 40; i += 1) {
    const moving = await page.evaluate(() => document.getAnimations().some((animation) => animation.playState === 'running' && animation.effect.getComputedTiming().endTime !== Infinity));
    if (!moving) return;
    await page.waitForTimeout(100);
  }
};

const openPages = new Set();
const openPhone = async (scenario = 'basic', { query = '', props = {}, viewport = PHONE, pin = true, touch = true } = {}) => {
  const opened = await open(scenario, {
    query,
    viewport,
    contextOptions: { hasTouch: true, isMobile: true, deviceScaleFactor: 1 },
  });
  const { page } = opened;
  openPages.add(opened);
  await page.evaluate(() => {
    const col = (key) => window.__grid.getColIndex(key);
    window.__select = (r0, c0, r1, c1) => window.__grid.selectRange({ start: { row: r0, col: col(c0) }, end: { row: r1, col: col(c1) } });
  });
  if (pin) await pinOnlyId(page);
  await setProps(page, touch ? { ...TOUCH_PROPS, ...props } : props);
  if (!REAL_TOUCH && touch) {
    // 指の入力が無い PC のブラウザなので、表の外を 1 回押したことにしてタッチの部品を読ませておく(電話では表を出した直後に読む)。
    await page.evaluate(() => {
      for (const type of ['pointerdown', 'pointerup']) document.documentElement.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true }));
    });
  }
  // タッチの部品は表を出した直後に読み始める。読み終わる前の長押しは受けられないので、読めてから操作を始める(混雑した開発サーバーでは
  //   100ms を超えることがある)。
  if (touch) await page.evaluate(() => window.__preloadPopups());
  await page.waitForTimeout(REAL_TOUCH ? 150 : 400);
  return { ...opened, hand: await createHand(page) };
};

const finish = async (name, { page, pageErrors, close }) => {
  const bad = unexpectedPageErrors(pageErrors);
  check(`${name}: ページのエラーが無い`, bad.length === 0 && (await page.locator('.ssg-root').count()) > 0, bad.slice(0, 3));
  await close();
  for (const opened of openPages) if (opened.page === page) openPages.delete(opened);
};

// 部ごとに自分のページを持つので、5 つずつ並べて回す(ONLY=<名前の一部> でその部だけ)。WebDriver は 1 つのプロセスで 1 つの
//   窓しか開けないので 1 つずつ。並べたいときは SHARD=1/4 … 4/4 のように部を分けて別のプロセスで回す。
const only = process.env.ONLY;
const parts = [];
const part = (name, run) => {
  if (only === undefined || name.includes(only)) parts.push({ name, run });
};
const runParts = async () => {
  const [shard, shards] = (process.env.SHARD ?? '1/1').split('/').map(Number);
  parts.splice(0, parts.length, ...parts.filter((_, index) => index % shards === shard - 1));
  const next = async () => {
    for (let entry = parts.shift(); entry !== undefined; entry = parts.shift()) {
      const started = Date.now();
      try {
        await entry.run(entry.name);
      } catch (error) {
        check(`${entry.name}: 最後まで動いた`, false, String(error?.stack ?? error).slice(0, 400));
        // WebDriver は 1 つの窓しか開けないので、途中で止まった部の窓を閉じてから次へ。
        if (!REAL_TOUCH) for (const opened of openPages) { openPages.delete(opened); await opened.close().catch(() => {}); }
      }
      if (process.env.TIMES) console.log(`TIME ${Date.now() - started}ms ${entry.name}`);
    }
  };
  await Promise.all(Array.from({ length: REAL_TOUCH ? 5 : 1 }, next));
};

// ── 1. 書かない表・マウスだけの端末では何も足さない ──
part('書かない表', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300', touch: false, props: { fillHandle: true } });
  const { page, hand } = phone;
  await hand.tap(await middle(cell(page, 2, 'name')));
  check(`${name}: touch を書かない表は指で触ってもつまみの層を作らない`, (await page.locator('.ssg-touch-layer').count()) === 0 && (await page.locator('.ssg-root--touch').count()) === 0);
  check(`${name}: 今までの四角いフィルハンドルのまま`, (await page.locator('.ssg-fill-handle').count()) === 1);
  const loaded = await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name).filter((url) => url.includes('TouchLayer')));
  check(`${name}: タッチの部品を読みに行かない`, loaded.length === 0, loaded);
  await finish(name, phone);
});

part('マウスだけの端末', async (name) => {
  const desktop = await open('basic', { query: 'n=300' });
  const { page } = desktop;
  await setProps(page, TOUCH_PROPS);
  await settle(page, 400);
  const loaded = () => page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name).filter((url) => url.includes('TouchLayer')).length);
  const touchPoints = await page.evaluate(() => navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches);
  if (touchPoints) {
    skip(`${name}: 部品を読まない`, 'このブラウザは指の入力がある端末と答える');
  } else {
    check(`${name}: touch を書いてもタッチの部品を読まない`, (await loaded()) === 0 && (await page.locator('.ssg-touch-layer').count()) === 0);
  }
  await cell(page, 2, 'name').click();
  check(`${name}: マウスで選ぶと、つまみは見えない`, Object.values(await handles(page)).every((handle) => handle === null));
  check(`${name}: マウスのフィルハンドルは見えている`, await page.locator('.ssg-fill-handle').isVisible());
  await cell(page, 4, 'name').click({ button: 'right' });
  await waitIdle(page, 200);
  check(`${name}: マウスの右クリックは今までのメニュー`, (await page.locator('.ssg-context-menu, [role=menu]').count()) === 1 && (await page.locator('.ssg-touch-panel').count()) === 0);
  await page.keyboard.press('Escape');
  await finish(name, desktop);
});

// ── 2. つまみ ──
part('つまみの位置', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await hand.tap(await middle(cell(page, 2, 'name')));
  check(`${name}: タップで 1 セルを選ぶ`, (await selection(page)) === '2,1-2,1', await selection(page));
  let shown = await handles(page);
  let at = await corners(page, [2, 'name']);
  check(`${name}: 左上と右下に丸、左下にフィルの四角`, near(shown.start, at.topLeft) && near(shown.end, at.bottomRight) && near(shown.fill, at.bottomLeft), { shown, at });
  check(`${name}: マウス用の四角いフィルハンドルは隠れる`, !(await page.locator('.ssg-fill-handle').isVisible()));
  await page.evaluate(() => window.__select(3, 'id', 5, 'name'));
  await waitIdle(page, 150);
  shown = await handles(page);
  at = await corners(page, [3, 'id'], [5, 'name']);
  check(`${name}: 固定列から始まる範囲でも角にある`, near(shown.start, at.topLeft) && near(shown.end, at.bottomRight) && near(shown.fill, at.bottomLeft), { shown, at });
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollLeft = 60; });
  await waitIdle(page, 150);
  shown = await handles(page);
  at = await corners(page, [3, 'id'], [5, 'name']);
  check(`${name}: 横に流しても付いていき、固定列側の角は動かない`, near(shown.start, at.topLeft) && near(shown.end, at.bottomRight), { shown, at });
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollTop = 3 * 36 + 20; });
  await waitIdle(page, 150);
  shown = await handles(page);
  check(`${name}: 見出しの下に隠れた角のつまみは消える`, shown.start === null && shown.end !== null, shown);
  await page.evaluate(() => { const box = document.querySelector('.ssg-scroll-container'); box.scrollTop = 0; box.scrollLeft = 0; });
  await waitIdle(page, 150);
  await page.evaluate(() => window.__select(0, 'name', 0, 'name'));
  await waitIdle(page, 150);
  shown = await handles(page);
  at = await corners(page, [0, 'name']);
  check(`${name}: 1 行目でも 3 つとも見える`, Object.values(shown).every((handle) => handle !== null) && near(shown.end, at.bottomRight), { shown, at });
  await finish(name, phone);
});

part('範囲を引く', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await hand.tap(await middle(cell(page, 2, 'name')));
  await clearEvents(page);
  let from = (await handles(page)).end;
  await hand.drag(from, { x: from.x, y: from.y + 108 });
  check(`${name}: 右下を 3 行ぶん下へ引くと 3 行広がる`, (await selection(page)) === '2,1-5,1', await selection(page));
  check(`${name}: 引いてもスクロールしない`, (await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop)) === 0);
  let at = await corners(page, [2, 'name'], [5, 'name']);
  let shown = await handles(page);
  check(`${name}: 離した後のつまみは新しい角`, near(shown.end, at.bottomRight) && near(shown.start, at.topLeft), { shown, at });
  await hand.drag(shown.start, { x: shown.start.x, y: shown.start.y + 36 });
  check(`${name}: 左上を 1 行下へ引くと縮む`, (await selection(page)) === '3,1-5,1', await selection(page));
  shown = await handles(page);
  await hand.drag(shown.start, { x: shown.start.x, y: shown.start.y + 36 * 4 });
  check(`${name}: 反対の角を越えて引いても範囲になる`, (await selection(page)) === '5,1-7,1', await selection(page));
  shown = await handles(page);
  await hand.drag(shown.start, { x: shown.start.x - 60, y: shown.start.y });
  check(`${name}: 固定列へ引くと固定列も入る`, (await selection(page)) === '5,0-7,1', await selection(page));
  shown = await handles(page);
  await hand.drag({ x: shown.end.x - 6, y: shown.end.y + 14 }, { x: shown.end.x - 3, y: shown.end.y + 16 }, 2);
  check(`${name}: 3px のぶれはタップ(下のセルを選ぶ)`, (await selection(page)) === '8,1-8,1', await selection(page));
  await finish(name, phone);
});

part('端での自動スクロール', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  const scrollTop = () => page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop);
  await hand.tap(await middle(cell(page, 6, 'name')));
  const box = await page.locator('.ssg-scroll-container').boundingBox();
  const from = (await handles(page)).end;
  await hand.pull(from, { x: from.x, y: box.y + box.height - 6 });
  await page.waitForTimeout(700);
  const during = await scrollTop();
  await hand.up();
  await page.waitForTimeout(200);
  const after = await scrollTop();
  await page.waitForTimeout(300);
  check(`${name}: 下の端で止めると下へ流れ続ける`, during > 100, during);
  check(`${name}: 離すと止まる`, (await scrollTop()) === after, [during, after, await scrollTop()]);
  const range = await selection(page);
  check(`${name}: 起点は動かず、端の行まで選ぶ`, range.startsWith('6,1-') && Number(range.split('-')[1].split(',')[0]) > 10, range);
  // 離した所では、つまみが下の端で半分切れていることがある(最後の行が端にかかる)。少し流して全体を出してからつかむ。
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollTop += 70; });
  await waitIdle(page, 150);
  const shown = await handles(page);
  if (shown.end !== null) {
    await hand.pull(shown.end, { x: shown.end.x, y: box.y + 16 }); // 見出しの上まで(マウスのドラッグと同じ)
    await page.waitForTimeout(900);
    await hand.up();
    await page.waitForTimeout(200);
    const back = [after, await scrollTop(), await selection(page)];
    check(`${name}: 上の端で止めると上へ戻る`, back[1] < after, back);
  } else {
    check(`${name}: 離した後に右下のつまみが見えている`, false, { range, shown });
  }
  await finish(name, phone);
});

// 見えている右の端(固定列の手前)に全部入っている、いちばん右の本体のセル。
const rightmostCell = async (page, row) => {
  const key = await page.evaluate((index) => {
    const scroller = document.querySelector('.ssg-scroll-container').getBoundingClientRect();
    const line = document.querySelector(`[data-pane="center"][data-row-index="${index}"]`);
    const keys = [...line.querySelectorAll('[data-ssg-col-key]')].filter((one) => one.getBoundingClientRect().right <= scroller.right + 1).map((one) => one.getAttribute('data-ssg-col-key'));
    return keys.at(-1);
  }, row);
  return cell(page, row, key);
};
// 横へ少しスクロールして、ある列の右の端が見えている所の右の端から inset px 内側に来るようにする。その列のキーを返す。
const alignRight = async (page, inset) => {
  const key = await page.evaluate((px) => {
    const scroller = document.querySelector('.ssg-scroll-container');
    const edge = scroller.getBoundingClientRect().left + scroller.clientWidth - px;
    const cells = [...document.querySelectorAll('[data-pane="center"][data-row-index="3"] .ssg-body-cell[data-ssg-col-key]')];
    const one = cells.find((element) => element.getBoundingClientRect().right > edge);
    scroller.scrollLeft += one.getBoundingClientRect().right - edge;
    return one.getAttribute('data-ssg-col-key');
  }, inset);
  await waitIdle(page, 150);
  return key;
};
const scrollLeftOf = (page) => page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollLeft);

part('引いていない向き', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  // 右の端から 10px の所に右の端がある列(端の自動スクロールの幅 24px の中)。
  const key = await alignRight(page, 10);
  const from = await scrollLeftOf(page);
  await hand.tap(await middle(cell(page, 3, key), { x: 12 }));
  const end = (await handles(page)).end;
  check(`${name}: 準備(つまみが端の近く)`, from > 0 && end !== null, [from, end]);
  await hand.pull(end, { x: end.x, y: end.y + 90 });
  await page.waitForTimeout(500);
  await hand.up();
  await page.waitForTimeout(150);
  const range = await selection(page);
  check(`${name}(つまみ): まっすぐ下へ引くと横へは動かず、同じ列だけを選ぶ`, (await scrollLeftOf(page)) === from && range.split('-')[0].split(',')[1] === range.split('-')[1].split(',')[1], [from, await scrollLeftOf(page), range]);
  // 左の列から右の端へ引いたら、今までどおり横へ流れる。
  const left = await cell(page, 3, 'name').boundingBox();
  await hand.tap({ x: left.x + left.width - 12, y: left.y + left.height / 2 });
  const again = (await handles(page)).end;
  const box = await page.locator('.ssg-scroll-container').boundingBox();
  await hand.pull(again, { x: box.x + box.width - 4, y: again.y }, 12);
  await page.waitForTimeout(600);
  const moved = await scrollLeftOf(page);
  await hand.up();
  check(`${name}(つまみ): 右の端へ引いたら横へ流れる`, moved > from, [from, moved]);
  await finish(name, phone);
});

part('マウスで引いていない向き', async (name) => {
  // touch に関係なく、すべての表のマウスのドラッグ(範囲の選択とフィルハンドル)も同じ直し。
  const opened = await open('basic', { query: 'n=300', viewport: { width: 700, height: 600 } });
  const { page } = opened;
  openPages.add(opened);
  await pinOnlyId(page);
  await setProps(page, { fillHandle: true });
  const drag = async (from, to, wait = 0) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i += 1) {
      await page.mouse.move(from.x + ((to.x - from.x) * i) / 8, from.y + ((to.y - from.y) * i) / 8);
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(wait);
    const during = await scrollLeftOf(page);
    await page.mouse.up();
    await page.waitForTimeout(120);
    return during;
  };
  // 流れ始める幅(24px)の中で、WebKitGTK の浮いたスクロールバー(端から約 20px)を避けた所にそろえる。
  const key = await alignRight(page, 22);
  const from = await scrollLeftOf(page);
  const box = await cell(page, 3, key).boundingBox();
  const start = { x: box.x + box.width - 1, y: box.y + box.height / 2 }; // 端から 23px の所
  const moved = await drag(start, { x: start.x, y: start.y + 90 }, 500);
  const range = await selection(page);
  check(`${name}(範囲): 端の近くからまっすぐ下へ引いても横へ動かず、同じ列だけを選ぶ`, from > 0 && moved === from && range.split('-')[0].split(',')[1] === range.split('-')[1].split(',')[1], [from, moved, range]);
  await page.mouse.click(box.x + 12, start.y);
  await waitIdle(page, 150);
  const mark = await middle(page.locator('.ssg-fill-handle'));
  const filled = await drag(mark, { x: mark.x, y: mark.y + 60 }, 500);
  const after = await selection(page);
  check(`${name}(フィル): まっすぐ下へ引いても横へ動かず、同じ列だけに埋める`, filled === from && after.split('-')[0].split(',')[1] === after.split('-')[1].split(',')[1], [from, filled, after]);
  const outside = await drag({ x: box.x + 12, y: start.y }, { x: box.x + box.width + 16, y: start.y }, 500);
  check(`${name}(範囲): 右の端へ引いたら横へ流れる`, outside > from, [from, outside]);
  await finish(name, opened);
});

part('シートの外側', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await page.evaluate(() => {
    const button = document.createElement('button');
    button.id = 'app-button';
    button.textContent = 'アプリのボタン';
    button.style.cssText = 'position:fixed;left:8px;top:4px;z-index:5;height:36px';
    window.__clicks = [];
    for (const type of ['pointerdown', 'mousedown', 'click']) button.addEventListener(type, () => window.__clicks.push(type));
    document.body.append(button);
  });
  const clicks = () => page.evaluate(() => window.__clicks.splice(0).join(' '));
  const openSheet = async () => {
    await hand.press(await middle(cell(page, 8, 'name')));
    await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
    await settle(page, 450);
  };
  await openSheet();
  const before = [await selection(page), JSON.stringify((await rows(page)).slice(0, 12))];
  check(`${name}: 準備(シートが開く)`, (await sheet(page).count()) === 1);
  await hand.tap(await middle(page.locator('#app-button')));
  await settle(page, 450);
  check(`${name}: アプリのボタンに触ると、閉じるだけ`, (await sheet(page).count()) === 0 && (await clicks()) === '');
  await hand.tap(await middle(page.locator('#app-button')));
  check(`${name}: 次のタップはボタンに届く`, (await clicks()).includes('click'));
  await openSheet();
  // 画面に見えているセル(シートの上)。
  const point = await page.evaluate(() => {
    const limit = document.querySelector('.ssg-touch-sheet').getBoundingClientRect().top;
    const line = [...document.querySelectorAll('[data-pane="center"][data-row-index] [data-ssg-col-key="name"]')].map((one) => one.getBoundingClientRect()).find((rect) => rect.top > 60 && rect.bottom < limit - 80);
    return { x: line.x + line.width / 2, y: line.y + line.height / 2 };
  });
  await hand.tap(point);
  await settle(page, 450);
  check(`${name}: 表のセルに触っても、閉じるだけで選択と値は変わらない`, (await sheet(page).count()) === 0 && (await selection(page)) === before[0] && JSON.stringify((await rows(page)).slice(0, 12)) === before[1], [before[0], await selection(page)]);
  await hand.tap(await middle(cell(page, 4, 'name')));
  check(`${name}: 次のタップはセルを選ぶ`, (await selection(page)) === '4,1-4,1', await selection(page));
  await finish(name, phone);
});

part('開いている間に行が動く', async (name) => {
  for (const follows of ['index', 'row']) {
    const phone = await openPhone('basic', { query: 'n=300', props: { activeCellFollows: follows } });
    const { page, hand } = phone;
    await hand.press(await middle(cell(page, 5, 'name')));
    await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
    await settle(page, 450);
    const detail = () => page.evaluate(() => document.querySelector('.ssg-touch-sheet-detail')?.textContent ?? null);
    const first = await detail();
    // 開いた行より上の 2 行が消える(ほかの人の変更が届いた)。
    await page.evaluate(() => window.__setRows(window.__rows().slice(2)));
    await settle(page, 450);
    const next = await detail();
    if (follows === 'index') {
      check(`${name}(index): 選択が別の行を指すので閉じる`, first?.includes('6 行目') && next === null, [first, next]);
    } else {
      check(`${name}(row): 開いたままで、見出しの行の番号も変わる`, first?.includes('6 行目') && next?.includes('4 行目'), [first, next]);
      const id = (await rows(page))[3].id;
      await hand.tap(await middle(sheet(page).getByText('消す')));
      await page.waitForTimeout(200);
      const emptied = (await rows(page)).filter((row) => row.name === '' || row.name === null).map((row) => row.id);
      check(`${name}(row): 消すのは開いた行だけ`, emptied.length === 1 && emptied[0] === id, [id, emptied]);
    }
    await finish(`${name}(${follows})`, phone);
  }
});

part('隠して出し直す', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollTop = 1000; });
  await waitIdle(page, 200);
  const row = await page.evaluate(() => {
    const top = document.querySelector('.ssg-scroll-container').getBoundingClientRect().top + 90;
    return Number([...document.querySelectorAll('[data-pane="center"][data-row-index]')].find((one) => one.getBoundingClientRect().top > top).getAttribute('data-row-index'));
  });
  await hand.tap(await middle(cell(page, row, 'name')));
  const before = await handles(page);
  await page.evaluate(() => {
    const holder = document.querySelector('.ssg-root').parentElement;
    window.__holder = holder;
    holder.style.display = 'none';
  });
  await page.waitForTimeout(200);
  // 隠れている間に行の値が変わる。
  await page.evaluate(() => window.__setRows(window.__rows().map((one, index) => (index === 0 ? { ...one, name: 'x' } : one))));
  await page.waitForTimeout(200);
  await page.evaluate(() => { window.__holder.style.display = ''; });
  await waitIdle(page, 400);
  const at = await corners(page, [row, 'name']);
  const shown = await handles(page);
  check(`${name}: つまみが選んだセルの角に戻る`, before.end !== null && near(shown.start, at.topLeft) && near(shown.end, at.bottomRight), { before, shown, at });
  await finish(name, phone);
});

part('後から touch が付く', async (name) => {
  // /lazy では表の機能が後から届く。届く前に指で選んでいたら、届いたときにつまみが出る。
  const phone = await openPhone('basic', { query: 'n=300', touch: false, props: { ...TOUCH_PROPS, touch: undefined } });
  const { page, hand } = phone;
  await hand.tap(await middle(cell(page, 3, 'name')));
  await setProps(page, { touch: true });
  await page.evaluate(() => window.__preloadPopups());
  await waitIdle(page, 300);
  const shown = await handles(page);
  const at = await corners(page, [3, 'name']);
  check(`${name}: 先に指で選んでいたら、付いたときにつまみが出る`, near(shown.start, at.topLeft) && near(shown.end, at.bottomRight), { shown, at });
  await finish(name, phone);
});

part('フィルの後のボタン', async (name) => {
  for (const pinned of [false, true]) {
    const phone = await openPhone('basic', { query: 'n=300' });
    const { page, hand } = phone;
    if (pinned) await page.evaluate(() => window.__setColumns(window.__columns().map((column) => ({ ...column, pinned: column.key === 'id' ? 'left' : column.key === 'active' ? 'right' : undefined }))));
    await waitIdle(page, 150);
    // 列の右の端が、見えている所(右固定の手前)の右の端にそろう。
    const paneWidth = await page.evaluate(() => document.querySelector('[data-pane="right"][data-row-index]')?.getBoundingClientRect().width ?? 0);
    const key = await alignRight(page, paneWidth);
    await hand.tap(await middle(cell(page, 3, key), { x: 20 }));
    const fill = (await handles(page)).fill;
    await hand.drag(fill, { x: fill.x, y: fill.y + 70 }, 8, FILL_HOLD);
    await page.waitForTimeout(300);
    const box = await page.locator('.ssg-fill-options').boundingBox();
    const area = await page.evaluate(() => { const rect = document.querySelector('.ssg-scroll-container').getBoundingClientRect(); return { left: rect.left, right: rect.left + document.querySelector('.ssg-scroll-container').clientWidth, bottom: rect.bottom }; });
    check(`${name}(右固定${pinned ? 'あり' : 'なし'}): 見えている所の中に出る`, box !== null && box.x >= area.left && box.x + box.width <= area.right - paneWidth + 1 && box.y + box.height <= area.bottom + 1, { box, area, paneWidth });
    if (box !== null) {
      await hand.tap({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
      check(`${name}(右固定${pinned ? 'あり' : 'なし'}): 押すと選び直しのメニューが開く`, (await page.locator('.ssg-fill-menu').count()) === 1);
    }
    await finish(`${name}(右固定${pinned ? 'あり' : 'なし'})`, phone);
  }
});

part('フィルのつまみ', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await page.evaluate(() => window.__setRows(window.__rows().map((row, index) => (index === 1 ? { ...row, qty: 10 } : index === 2 ? { ...row, qty: 20 } : row))));
  await page.evaluate(() => window.__setColumns(window.__columns().filter((column) => ['id', 'qty', 'name'].includes(column.key))));
  await waitIdle(page, 150);
  await page.evaluate(() => window.__select(1, 'qty', 2, 'qty'));
  await hand.tap(await middle(header(page, 'id')));
  await page.evaluate(() => window.__select(1, 'qty', 2, 'qty'));
  await waitIdle(page, 150);
  const shown = await handles(page);
  check(`${name}: 指で触っている表では、API で選んでもつまみが出る`, shown.fill !== null, shown);
  await hand.drag(shown.fill, { x: shown.fill.x, y: shown.fill.y + 72 }, 8, FILL_HOLD);
  const values = (await rows(page)).slice(1, 6).map((row) => row.qty);
  check(`${name}: 下へ 2 行引くと連続データで埋まる`, values[2] === 30 && values[3] === 40, values);
  check(`${name}: 埋めた範囲を選ぶ`, (await selection(page)).endsWith('-4,2') || (await selection(page)).startsWith('1,'), await selection(page));
  await page.evaluate(() => window.__grid.undo());
  await waitIdle(page, 120);
  check(`${name}: 元に戻す 1 回で戻る`, (await rows(page)).slice(3, 5).every((row) => row.qty !== 30 && row.qty !== 40), (await rows(page)).slice(1, 6).map((row) => row.qty));
  await finish(name, phone);
});

// フィルのつまみの見た目(引けるようになった合図 = 四角が大きくなる)。
const fillMark = (page) =>
  page.evaluate(() => {
    const mark = document.querySelector('.ssg-touch-handle-mark--fill');
    const rect = mark.getBoundingClientRect();
    return { ready: mark.hasAttribute('data-ssg-ready'), size: Math.round(rect.width), x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  });

part('フィルのつまみの引き始め', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await page.evaluate(() => window.__setRows(window.__rows().map((row, index) => (index === 4 ? { ...row, name: 'みかん' } : row))));
  await waitIdle(page, 120);
  const initial = await names(page);
  await hand.tap(await middle(cell(page, 4, 'name')));
  const at = (await handles(page)).fill;
  const rest = await fillMark(page);
  check(`${name}: 触る前は小さい四角`, !rest.ready && rest.size === 16, rest);
  await hand.down(at);
  await page.waitForTimeout(420);
  const ready = await fillMark(page);
  check(`${name}: 押さえると大きくなる(角の位置は同じ)`, ready.ready && ready.size === 28 && near(ready, at), { ready, at });
  await hand.move({ x: at.x, y: at.y + 40 });
  await page.waitForTimeout(60);
  check(`${name}: 引いている間も大きいまま`, (await fillMark(page)).ready);
  await hand.up();
  await settle(page, 300);
  check(`${name}: 離すと戻る`, !(await fillMark(page)).ready && (await fillMark(page)).size === 16, await fillMark(page));
  check(`${name}: 引いた分だけ埋まる`, (await names(page)) !== initial);
  await page.evaluate(() => window.__grid.undo());
  await waitIdle(page, 120);

  // 押さえている間に指が少し(9px まで)動いても、そのまま引ける。機械が混んで先に 120ms を過ぎても結果は同じ。
  await hand.tap(await middle(cell(page, 4, 'name')));
  const early = (await handles(page)).fill;
  await hand.down(early);
  await page.waitForTimeout(30);
  await hand.move({ x: early.x + 1, y: early.y + 6 });
  await page.waitForTimeout(160);
  for (let y = 12; y <= 66; y += 6) { await hand.move({ x: early.x, y: early.y + y }); await page.waitForTimeout(16); }
  await hand.up();
  await page.waitForTimeout(160);
  const filled = (await rows(page)).slice(4, 7).map((row) => row.name);
  check(`${name}: 引き始めが少し早くても埋まる`, filled[1] === 'みかん', filled);
  await page.evaluate(() => window.__grid.undo());
  await waitIdle(page, 120);
  check(`${name}: 元に戻す 1 回で戻る`, (await names(page)) === initial);

  // すぐに払う: 値を書かずに、指の動きのぶんスクロールする。指を離しても選択はそのまま。
  const before = await selection(page);
  const swipe = async (dy) => {
    const from = (await handles(page)).fill;
    await hand.down(from);
    for (let i = 1; i <= 8; i++) await hand.move({ x: from.x, y: from.y + (dy * i) / 8 });
    await hand.up();
    await settle(page, 200);
  };
  await swipe(-80);
  check(`${name}: すぐに払うと指の分だけスクロールする`, Math.abs((await scrollTop(page)) - 80) <= 2, await scrollTop(page));
  check(`${name}: 払っても値と選択は変わらない`, (await names(page)) === initial && (await selection(page)) === before, await selection(page));
  await swipe(80);
  check(`${name}: 逆へ払うと戻る`, (await scrollTop(page)) <= 2, await scrollTop(page));
  // 表が端にいるときは、ページが動く。
  await page.evaluate(() => { document.body.style.paddingBottom = '1500px'; window.scrollTo(0, 60); });
  await page.waitForTimeout(100);
  await swipe(40);
  const page60 = await page.evaluate(() => window.scrollY);
  check(`${name}: 表が端にいればページが動く`, Math.abs(page60 - 20) <= 2 && (await scrollTop(page)) <= 2, { page: page60, table: await scrollTop(page) });
  await finish(name, phone);
});

part('どこまで埋まるか', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  const before = await names(page);
  const look = () =>
    page.evaluate(() => {
      const box = (element) => { const rect = element?.getBoundingClientRect(); return rect === undefined ? null : { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom }; };
      const frame = document.querySelector('.ssg-fill-preview');
      const tip = document.querySelector('.ssg-fill-tooltip');
      const style = frame === null ? null : getComputedStyle(frame);
      return {
        frame: box(frame),
        line: style === null ? null : `${style.borderTopStyle} ${style.borderTopWidth}`,
        filled: style !== null && !/^rgba\(.*, 0\)$|transparent/.test(style.backgroundColor),
        tip: box(tip),
        text: tip?.textContent ?? null,
        size: tip === null ? 0 : parseFloat(getComputedStyle(tip).fontSize),
        width: document.documentElement.clientWidth,
      };
    });
  // 上下とも、端の自動スクロールが始まらない所まで引く。
  await hand.tap(await middle(cell(page, 3, 'name')));
  await settle(page, 60);
  const at = (await handles(page)).fill;
  const step = async (to, target, corner, label) => {
    for (let i = 1; i <= 6; i++) { await hand.move({ x: at.x + ((to.x - at.x) * i) / 6, y: at.y + ((to.y - at.y) * i) / 6 }); await page.waitForTimeout(16); }
    await settle(page, 120);
    const seen = await look();
    const shown = await handles(page);
    const area = await corners(page, [Math.min(3, target), 'name'], [Math.max(3, target), 'name']);
    check(`${name}(${label}): 元の範囲から引いた先までを、太い線と色で囲む`, seen.line === 'solid 3px' && seen.filled && near(seen.frame, area.topLeft) && near({ x: seen.frame.right, y: seen.frame.bottom }, area.bottomRight), { seen, area });
    check(`${name}(${label}): 値は指の上に出て、画面からはみ出さない`, seen.tip !== null && seen.tip.bottom <= to.y - 40 && seen.tip.x >= 0 && seen.tip.right <= seen.width && seen.size === 15 && (seen.text ?? '') !== '', { seen, to });
    check(`${name}(${label}): 四角が引いた先の端へ付いてきて、丸いつまみは隠れる`, near(shown.fill, corner(area)) && shown.start === null && shown.end === null, { shown, area });
  };
  await hand.down(at);
  await page.waitForTimeout(FILL_HOLD);
  const row = (await cell(page, 3, 'name').boundingBox()).height;
  await step({ x: at.x, y: at.y + row * 2 }, 5, (area) => area.bottomLeft, '下');
  await step({ x: at.x, y: at.y - row * 2 }, 1, (area) => area.topLeft, '上');
  // 元の範囲へ戻す: 枠と値が消え、四角は元の角へ。
  await hand.move({ x: at.x, y: at.y - 2 });
  await settle(page, 120);
  const back = await look();
  check(`${name}: 元の範囲へ戻すと枠と値が消え、四角も元の角へ`, back.frame === null && back.tip === null && near((await handles(page)).fill, at), { back, at });
  await hand.up();
  await settle(page, 200);
  const rest = await handles(page);
  check(`${name}: 元の範囲で離すと何も埋めず、丸いつまみも戻る`, (await names(page)) === before && (await selection(page)) === '3,1-3,1' && rest.start !== null && rest.end !== null, { rest });
  // 押さえてから引かずに離しても、選んだ範囲はそのまま(つまみの下のセルを押したことにしない)。
  await page.evaluate(() => window.__select(3, 'name', 5, 'name'));
  await waitIdle(page, 100);
  await clearEvents(page);
  await hand.press((await handles(page)).fill, 600);
  check(`${name}: 押さえてから引かずに離すと、選んだ範囲が残る`, (await selection(page)) === '3,1-5,1' && (await events(page, 'onCellClick')).length === 0 && (await bar(page).count()) === 0, await selection(page));
  await finish(name, phone);
});

part('長押しで文字を選ばせない', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300', props: { totalRow: true, headerFilters: true } });
  const { page, hand } = phone;
  // iOS は、つまみや見出しを長押しすると近くの選べる文字を選び、「コピー」などの吹き出しを出す。指の間は表の中の文字を選べなくする。
  const selectable = () =>
    page.evaluate(() => {
      // Firefox の計算値は受け継がず auto のままなので、親へたどって読む。
      const isNone = (element) => {
        const { userSelect, webkitUserSelect } = getComputedStyle(element);
        const value = userSelect || webkitUserSelect;
        return value === 'auto' && element.parentElement !== null ? isNone(element.parentElement) : value === 'none';
      };
      const texts = [];
      const walker = document.createTreeWalker(document.querySelector('.ssg-scroll-container'), NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        if (node.textContent.trim() !== '' && !isNone(node.parentElement) && node.parentElement.closest('.ssg-tab-exit') === null) texts.push(node.textContent.trim().slice(0, 12));
      }
      const layers = [...document.querySelectorAll('.ssg-touch-layer, .ssg-touch-handle')];
      return { texts, layers: layers.length, selectableLayers: layers.filter((element) => !isNone(element)).length };
    });
  await hand.tap(await middle(cell(page, 3, 'name')));
  await page.waitForTimeout(100);
  // WebKit は -webkit- の付いた指定しか読まない。開発サーバーの CSS には付かず、配る CSS にはビルドで付く(size:check の前の build:lib)。
  if (await page.evaluate(() => CSS.supports('user-select', 'none') || CSS.supports('-webkit-user-select', 'none') === false)) {
    const seen = await selectable();
    check(`${name}: 見出し・セル・合計行・つまみのどれも選べない`, seen.texts.length === 0 && seen.layers === 4 && seen.selectableLayers === 0, seen);
  }
  const holds = { フィルのつまみ: (await handles(page)).fill, 右下のつまみ: (await handles(page)).end, 見出し: await middle(header(page, 'name')) };
  for (const [label, at] of Object.entries(holds)) {
    await hand.press(at, 700);
    const picked = await page.evaluate(() => getSelection().toString());
    check(`${name}: ${label}を長押ししても文字を選ばない`, picked === '', picked);
  }
  // つまみの touchstart はブラウザへ渡さない(iOS は止めないと選び始める版がある)。セルと見出しは渡す(スクロールとタップのため)。
  await page.evaluate(() => {
    window.__starts = {};
    window.addEventListener('touchstart', (event) => { window.__starts[event.target.closest('.ssg-touch-handle') === null ? 'ほか' : 'つまみ'] = event.defaultPrevented; });
  });
  await hand.tap(await middle(cell(page, 3, 'name')));
  await hand.tap((await handles(page)).end);
  const starts = await page.evaluate(() => window.__starts);
  check(`${name}: つまみの上だけ、触れた時点でブラウザの処理を止める`, starts['つまみ'] === true && starts['ほか'] === false, starts);
  await finish(name, phone);
});

// つまみに触れた指の click はブラウザの代わりに自分で作るので、下にあるものへ 1 回だけ届くことを確かめる。
part('つまみの下の見出しと入力欄', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300', props: { headerFilters: true } });
  const { page, hand } = phone;
  await hand.tap(await middle(cell(page, 0, 'name')));
  await page.evaluate(() => {
    window.__clicks = [];
    window.addEventListener('click', (event) => window.__clicks.push(event.target.closest('.ssg-touch-handle') !== null ? 'つまみ' : event.target.closest('.ssg-header-filter-row') !== null ? '欄' : event.target.closest('.ssg-body-cell') !== null ? 'セル' : 'ほか'));
  });
  const start = (await handles(page)).start;
  // 左上のつまみの押せる範囲のうち、見出しのフィルター欄に重なる所。
  await hand.tap({ x: start.x + 14, y: start.y - 16 });
  const seen = await page.evaluate(() => ({ clicks: window.__clicks.splice(0), focus: document.activeElement?.closest('.ssg-header-filter-row') !== null }));
  check(`${name}: フィルターの欄に入る(click は 1 回)`, seen.clicks.join() === '欄' && seen.focus, seen);
  await hand.tap(await middle(cell(page, 4, 'name')));
  await page.evaluate(() => window.__clicks.splice(0));
  const end = (await handles(page)).end;
  await hand.tap({ x: end.x - 4, y: end.y + 20 });
  const below = await page.evaluate(() => window.__clicks.splice(0));
  check(`${name}: 下のセルの click も 1 回`, below.join() === 'セル' && (await selection(page)) === '5,1-5,1', [below, await selection(page)]);
  await finish(name, phone);
});

part('つまみの下のタップ', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await hand.tap(await middle(cell(page, 3, 'name')));
  await clearEvents(page);
  const shown = await handles(page);
  // 右下のつまみの押せる範囲(44px)の中で、丸から離れた所 = 1 つ下の行のセル。
  await hand.tap({ x: shown.end.x - 2, y: shown.end.y + 24 });
  check(`${name}: 引かずに離すと下のセルを選ぶ`, (await selection(page)) === '4,1-4,1', await selection(page));
  check(`${name}: 下のセルの onCellClick も 1 回`, (await events(page, 'onCellClick')).length === 1, await events(page, 'onCellClick'));
  await hand.tap(await middle(cell(page, 1, 'name')));
  const at = (await handles(page)).start;
  await hand.tap({ x: at.x - 24, y: at.y - 14 });
  check(`${name}: 左上のつまみの外側は上の行の固定列のセル`, (await selection(page)) === '0,0-0,0', await selection(page));
  await finish(name, phone);
});

// ── 3. 長押し ──
part('長押しのバー', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await clearEvents(page);
  const at = await middle(cell(page, 6, 'name'));
  await hand.down(at);
  await page.waitForTimeout(250);
  check(`${name}: 押して 250ms ではまだ開かない`, (await bar(page).count()) === 0);
  await page.waitForTimeout(350);
  check(`${name}: 押したまま開く`, (await bar(page).count()) === 1);
  check(`${name}: 押したセルを選ぶ`, (await selection(page)) === '6,1-6,1', await selection(page));
  await hand.up();
  await page.waitForTimeout(600);
  check(`${name}: 離しても閉じない`, (await bar(page).count()) === 1);
  check(`${name}: 長押しは onCellClick を呼ばない`, (await events(page, 'onCellClick')).length === 0, await events(page, 'onCellClick'));
  check(`${name}: 項目`, (await barTexts(page)).join() === '切り取り,コピー,貼り付け,消す,ほかの操作', await barTexts(page));
  const box = await bar(page).boundingBox();
  const target = await cell(page, 6, 'name').boundingBox();
  check(`${name}: 選んだセルに重ならず、すぐ上にある`, box.y + box.height <= target.y && target.y - (box.y + box.height) < 24, { box, target });
  check(`${name}: 画面の中に収まる`, box.x >= 0 && box.x + box.width <= PHONE.width, box);
  const small = await page.evaluate(() => [...document.querySelectorAll('.ssg-touch-bar > button')].map((button) => button.getBoundingClientRect()).filter((rect) => rect.height < 44 || rect.width < 36).length);
  check(`${name}: どのボタンも指で押せる大きさ`, small === 0, small);
  await hand.tap(await middle(cell(page, 9, 'name')));
  await page.waitForTimeout(200);
  check(`${name}: 外のタップで閉じる`, (await bar(page).count()) === 0);
  await hand.press(await middle(cell(page, 0, 'name')));
  const top = await bar(page).boundingBox();
  const first = await cell(page, 0, 'name').boundingBox();
  check(`${name}: 1 行目でもセルに重ならない`, top !== null && (top.y + top.height <= first.y || top.y >= first.y + first.height), { top, first });
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollTop = 200; });
  await page.waitForTimeout(300);
  check(`${name}: 表が流れたら閉じる`, (await bar(page).count()) === 0);
  await finish(name, phone);
});

part('長押しとスワイプ', async (name) => {
  if (!REAL_TOUCH) { skip(`${name}: 指で流す`, '本物の指の入力が要る'); return; }
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  const from = await middle(cell(page, 8, 'qty'), { x: 20 });
  await hand.drag(from, { x: from.x, y: from.y - 160 }, 10);
  await settle(page, 500);
  const scrolled = await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop);
  check(`${name}: スワイプで表が流れ、バーは開かない`, scrolled > 80 && (await bar(page).count()) === 0, scrolled);
  check(`${name}: スワイプでは選ばない`, ['null', 'undefined'].includes(await selection(page)) || (await selection(page)) === 'null', await selection(page));
  // 指を置いて待ち、開く前に動かし始めたら流れる。
  const again = await middle(cell(page, 12, 'qty'), { x: 20 });
  await hand.down(again);
  await page.waitForTimeout(200);
  for (let i = 1; i <= 8; i++) { await hand.move({ x: again.x, y: again.y - i * 14 }); await page.waitForTimeout(16); }
  await settle(page, 500);
  await hand.up();
  check(`${name}: 開く前に動かせばそのまま流れる`, (await bar(page).count()) === 0 && (await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop)) > scrolled + 40);
  // 開いた後に指が動いても、表は流れずバーは残る。
  await settle(page, 500);
  const third = await middle(cell(page, 14, 'qty'), { x: 20 });
  await hand.down(third);
  await page.waitForTimeout(600);
  const before = await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop);
  for (let i = 1; i <= 8; i++) { await hand.move({ x: third.x, y: third.y - i * 10 }); await page.waitForTimeout(16); }
  await hand.up();
  await page.waitForTimeout(300);
  check(`${name}: 開いた後は指が動いても流れない`, (await bar(page).count()) === 1 && (await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop)) === before);
  await finish(name, phone);
});

part('範囲の長押し', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await hand.tap(await middle(cell(page, 3, 'name')));
  const end = (await handles(page)).end;
  await hand.drag(end, { x: end.x, y: end.y + 72 });
  await hand.press(await middle(cell(page, 4, 'name')));
  check(`${name}: 範囲の中の長押しは範囲のまま`, (await selection(page)) === '3,1-5,1' && (await bar(page).count()) === 1, await selection(page));
  await hand.tap(await middle(bar(page).getByText('消す')));
  await page.waitForTimeout(200);
  check(`${name}: 「消す」で範囲のすべてが空になる`, (await rows(page)).slice(3, 6).every((row) => row.name === '') && (await rows(page))[2].name !== '', (await rows(page)).slice(2, 7).map((row) => row.name));
  check(`${name}: 押すと閉じる`, (await bar(page).count()) === 0);
  await hand.press(await middle(cell(page, 8, 'name')));
  check(`${name}: 範囲の外の長押しはそのセルへ移る`, (await selection(page)) === '8,1-8,1', await selection(page));
  await finish(name, phone);
});

part('コピーと貼り付け', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  const { close } = phone;
  const press = async (row, key = 'name') => hand.press(await middle(cell(page, row, key)));
  const choose = async (text) => { await hand.tap(await middle(bar(page).getByText(text, { exact: true }))); await page.waitForTimeout(250); };
  await press(2);
  await choose('コピー');
  if (!REAL_TOUCH) {
    skip(`${name}: コピー・貼り付け・切り取り`, 'ページの中で作った指の操作ではクリップボードに書けない(人の操作として扱われない)');
    await close();
    openPages.clear();
    return;
  }
  check(`${name}: コピーでコピー元の点線が出る`, (await page.locator('.ssg-copy-range-overlay').count()) === 1);
  if (SUPPORTS.clipboardSeed) {
    check(`${name}: クリップボードに値が入る`, (await page.evaluate(() => navigator.clipboard.readText())) === 'item-000003', await page.evaluate(() => navigator.clipboard.readText()));
    await press(6);
    await choose('貼り付け');
    check(`${name}: 貼り付けで入る`, (await rows(page))[6].name === 'item-000003', (await rows(page))[6].name);
    await page.evaluate(() => navigator.clipboard.writeText('外の文字\n2 行目'));
    await press(7);
    await choose('貼り付け');
    check(`${name}: 外でコピーした複数行も貼れる`, (await rows(page)).slice(7, 9).map((row) => row.name).join() === '外の文字,2 行目', (await rows(page)).slice(7, 9).map((row) => row.name));
    await press(1);
    await choose('切り取り');
    await press(4);
    await choose('貼り付け');
    const after = await rows(page);
    check(`${name}: 切り取り → 貼り付けで動かす`, after[4].name === 'item-000002' && after[1].name === '', [after[1].name, after[4].name]);
  } else {
    skip(`${name}: 貼り付け`, 'テストからクリップボードの読み取りを許可できない');
  }
  await finish(name, phone);
});

part('貼り付けの失敗', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await page.evaluate(() => { navigator.clipboard.readText = () => Promise.reject(new DOMException('拒否', 'NotAllowedError')); navigator.clipboard.read = navigator.clipboard.readText; });
  await hand.press(await middle(cell(page, 4, 'name')));
  await hand.tap(await middle(bar(page).getByText('貼り付け')));
  await page.waitForTimeout(300);
  const text = await page.evaluate(() => document.querySelector('.ssg-notice, [role=status]:not(:empty), [role=alert]:not(:empty)')?.textContent ?? document.body.innerText.match(/クリップボードを読めませんでした[^\n]*/)?.[0] ?? null);
  check(`${name}: 読めなかったことを知らせる`, text?.includes('クリップボードを読めませんでした') === true, text);
  check(`${name}: 値は変わらない`, (await rows(page))[4].name === 'item-000005');
  await finish(name, phone);
});

part('シート', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await hand.press(await middle(cell(page, 9, 'name')));
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 450);
  check(`${name}: 「›」で開き、バーは閉じる`, (await sheet(page).count()) === 1 && (await bar(page).count()) === 0);
  const text = await sheet(page).innerText();
  check(`${name}: 値と場所を出す`, text.startsWith('item-000010\n名前 ・ 10 行目'), text.slice(0, 60));
  const box = await sheet(page).boundingBox();
  check(`${name}: 画面の下に付き、高さは 44% まで`, Math.abs(box.y + box.height - PHONE.height) < 1 && box.height <= PHONE.height * 0.44 + 1, box);
  const target = await cell(page, 9, 'name').boundingBox();
  check(`${name}: 選んだセルが隠れない`, target.y + target.height <= box.y, { target, box });
  check(`${name}: 表の枠の外(見出しより上)へは出ない`, await page.evaluate(() => { const root = document.querySelector('.ssg-root').getBoundingClientRect(); return document.elementFromPoint(100, Math.max(root.top - 4, 1))?.closest('.ssg-root') === null; }));
  check(`${name}: 開いた直後は「元に戻す」が無い(まだ変えていない)`, !text.includes('元に戻す'));
  await page.locator('.ssg-touch-sheet-close').boundingBox().then((close) => check(`${name}: 閉じるボタンの大きさ`, close.width >= 28 && close.height >= 28, close));
  await hand.tap(await middle(page.locator('.ssg-touch-sheet-close')));
  await settle(page, 500);
  check(`${name}: × で閉じ、表の位置が戻る`, (await sheet(page).count()) === 0 && (await page.evaluate(() => { const style = document.querySelector('.ssg-shell').style; return style.translate === '' && style.clipPath === ''; })), await page.evaluate(() => document.querySelector('.ssg-shell').style.cssText));
  const openSheet = async (row) => {
    await hand.press(await middle(cell(page, row, 'name')));
    await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
    await settle(page, 450);
  };
  await openSheet(2);
  await hand.tap(await middle(sheet(page).getByText('下に行を挿入')));
  await settle(page, 500);
  check(`${name}: 行を挿入できる`, (await rows(page)).length === 301 && (await rows(page))[3].name === '', (await rows(page)).length);
  check(`${name}: 押すと閉じる`, (await sheet(page).count()) === 0);
  await openSheet(2);
  check(`${name}: 変えた後は「元に戻す」が出る`, (await sheet(page).innerText()).includes('元に戻す'), await sheet(page).innerText());
  await hand.tap(await middle(sheet(page).getByText('元に戻す')));
  await settle(page, 400);
  check(`${name}: 元に戻る`, (await rows(page)).length === 300, (await rows(page)).length);
  if ((await sheet(page).count()) === 0) await openSheet(2);
  await hand.tap(await middle(sheet(page).getByText('やり直す')));
  await settle(page, 400);
  check(`${name}: やり直せる`, (await rows(page)).length === 301, (await rows(page)).length);
  if ((await sheet(page).count()) === 0) await openSheet(2);
  const grip = await middle(page.locator('.ssg-touch-sheet-heading'));
  await hand.drag(grip, { x: grip.x, y: grip.y + 40 });
  await page.waitForTimeout(300);
  check(`${name}: 見出しを少し下げて離すと戻る`, (await sheet(page).count()) === 1 && Math.abs((await sheet(page).boundingBox()).y - box.y) < 60);
  await hand.drag(grip, { x: grip.x, y: grip.y + 170 });
  await settle(page, 500);
  check(`${name}: 大きく下げると閉じる`, (await sheet(page).count()) === 0);
  await openSheet(3);
  await hand.tap(await middle(page.locator('.ssg-touch-sheet'), { y: -60 }));
  await settle(page, 500);
  check(`${name}: 外のタップで閉じる`, (await sheet(page).count()) === 0);
  await finish(name, phone);
});

// ── 4. 今までのタップの操作 ──
part('今までのタップ', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  const at = await middle(cell(page, 4, 'name'));
  await hand.doubleTap(at);
  await page.waitForTimeout(200);
  check(`${name}: 2 回のタップで編集が始まる`, (await page.locator('.ssg-cell-editor-input').count()) === 1);
  check(`${name}: 編集中はつまみを出さない`, Object.values(await handles(page)).every((handle) => handle === null), await handles(page));
  await page.keyboard.press('Control+a');
  await page.keyboard.type('打った名前');
  await hand.tap(await middle(cell(page, 7, 'name')));
  await page.waitForTimeout(200);
  check(`${name}: ほかのセルのタップで確定して移る`, (await rows(page))[4].name === '打った名前' && (await selection(page)) === '7,1-7,1', [(await rows(page))[4].name, await selection(page)]);
  await page.evaluate(() => window.__setColumns(window.__columns().filter((column) => ['id', 'active', 'name'].includes(column.key))));
  await waitIdle(page, 150);
  const active = (await rows(page))[5].active;
  const box = cell(page, 5, 'active').locator('input, [role=checkbox]').first();
  await hand.tap(await middle(box));
  await page.waitForTimeout(150);
  check(`${name}: チェックボックスはタップで切り替わる`, (await rows(page))[5].active === !active, (await rows(page))[5].active);
  const headerBox = await header(page, 'name').boundingBox();
  await hand.tap({ x: headerBox.x + 20, y: headerBox.y + headerBox.height / 2 });
  await page.waitForTimeout(200);
  const afterHeader = await handles(page);
  check(`${name}: 見出しのタップで列を選ぶと、つまみは出ない`, (await selection(page)) === 'col' && afterHeader.start === null && afterHeader.end === null && afterHeader.fill === null, [await selection(page), afterHeader]);
  await finish(name, phone);
});

part('編集中の長押し', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  const at = await middle(cell(page, 4, 'name'));
  await hand.doubleTap(at);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('確定した');
  await clearEvents(page);
  await hand.press(await middle(cell(page, 8, 'name')));
  check(`${name}: 打っていた値を確定してから開く`, (await rows(page))[4].name === '確定した' && (await bar(page).count()) === 1, [(await rows(page))[4].name, await bar(page).count()]);
  check(`${name}: 押したセルを選び、書き換わるのは編集していたセルだけ`, (await selection(page)) === '8,1-8,1' && (await rows(page))[8].name === 'item-000009', await selection(page));
  await hand.tap(await middle(bar(page).getByText('消す')));
  await page.waitForTimeout(200);
  check(`${name}: バーの操作は押したセルに効く`, (await rows(page))[8].name === '' && (await rows(page))[4].name === '確定した');
  // 編集しているセルの中の長押しは、入力欄のもの(文字を選ぶ OS のメニュー)。
  await hand.doubleTap(at);
  await page.waitForTimeout(150);
  await hand.press(at);
  check(`${name}: 編集しているセルの中では開かない`, (await bar(page).count()) === 0 && (await page.locator('.ssg-cell-editor-input').count()) === 1);
  await page.keyboard.press('Escape');
  await finish(name, phone);
});

part('行の編集中の長押し', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300', props: { editMode: 'row' } });
  const { page, hand } = phone;
  const at = await middle(cell(page, 3, 'name'));
  await hand.doubleTap(at);
  await page.waitForTimeout(200);
  check(`${name}: 行の編集が始まる`, (await page.locator('.ssg-cell-editor-input').count()) >= 1, await page.locator('.ssg-cell-editor-input').count());
  await page.keyboard.press('Control+a');
  await page.keyboard.type('行の値');
  await hand.press(await middle(cell(page, 8, 'name')));
  await page.waitForTimeout(150);
  check(`${name}: ほかの行の長押しで行を保存して開く`, (await rows(page))[3].name === '行の値' && (await bar(page).count()) === 1 && (await selection(page)) === '8,1-8,1', [(await rows(page))[3].name, await bar(page).count(), await selection(page)]);
  await hand.tap(await middle(bar(page).getByText('コピー')));
  await page.waitForTimeout(150);
  await page.evaluate(() => window.__setProps({ validateRow: (row) => (row.name === 'だめ' ? { name: 'その名前は使えません' } : null) }));
  await waitIdle(page, 100);
  // 混んでいる機械では 2 回のタップの間が空いてダブルタップにならないことがあるので、開くまで繰り返す(開くことは上で見ている)。
  for (let attempt = 0; attempt < 3 && (await page.locator('.ssg-cell-editor-input').count()) === 0; attempt += 1) {
    await page.waitForTimeout(400);
    await hand.doubleTap(at);
    await page.waitForTimeout(200);
  }
  await page.keyboard.press('Control+a');
  await page.keyboard.type('だめ');
  await hand.press(await middle(cell(page, 8, 'name')));
  await page.waitForTimeout(150);
  check(`${name}: 保存できない行のときは、編集に留まり開かない`, (await page.locator('.ssg-cell-editor-input').count()) >= 1 && (await bar(page).count()) === 0 && (await rows(page))[3].name === '行の値', [await page.locator('.ssg-cell-editor-input').count(), await bar(page).count(), (await rows(page))[3].name]);
  await finish(name, phone);
});

part('使えない項目', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300', props: { readOnly: true } });
  const { page, hand } = phone;
  await hand.press(await middle(cell(page, 4, 'name')));
  check(`${name}: 読み取り専用の表はコピーだけ`, (await barTexts(page)).join() === 'コピー,ほかの操作', await barTexts(page));
  check(`${name}: フィルのつまみは出ない`, (await handles(page)).fill === null && (await handles(page)).end !== null);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  check(`${name}: Esc で閉じ、フォーカスは表の中`, (await bar(page).count()) === 0 && (await page.evaluate(() => document.activeElement?.closest('.ssg-root') !== null)));
  await setProps(page, { readOnly: false });
  await page.evaluate(() => window.__setColumns(window.__columns().map((column) => (column.key === 'id' ? { ...column, editable: false } : column))));
  await hand.press(await middle(cell(page, 4, 'id')));
  check(`${name}: 編集できない列では切り取りと消すが無い(貼り付けは、右の編集できる列まで届くので出す = 右クリックと同じ)`, (await barTexts(page)).join() === 'コピー,貼り付け,ほかの操作', await barTexts(page));
  await page.keyboard.press('Escape');
  await setProps(page, { enableContextMenu: false });
  await page.waitForTimeout(200);
  await hand.press(await middle(cell(page, 6, 'name')));
  check(`${name}: enableContextMenu を書かない表でもバーは開く`, (await barTexts(page)).slice(0, 4).join() === '切り取り,コピー,貼り付け,消す', await barTexts(page));
  await page.keyboard.press('Escape');
  await setProps(page, { enableRangeSelection: false });
  await hand.tap(await middle(cell(page, 5, 'name')));
  check(`${name}: 範囲選択を使わない表は範囲のつまみを出さない`, (await handles(page)).start === null && (await handles(page)).end === null, await handles(page));
  await finish(name, phone);
});

part('自前の項目', async (name) => {
  const phone = await openPhone('basic', {
    query: 'n=300',
    props: { enableContextMenu: true },
  });
  const { page, hand } = phone;
  await page.evaluate(() => window.__setProps({
    getContextMenuItems: (params) => [{ label: '自分の項目', onSelect: () => window.__events.push({ type: 'own', payload: params.target, t: 0 }) }, { type: 'separator' }, { label: '押せない項目', disabled: true, onSelect: () => undefined }],
  }));
  await waitIdle(page, 100);
  await hand.press(await middle(cell(page, 5, 'name')));
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 400);
  const text = await sheet(page).innerText();
  check(`${name}: 自前の項目もシートに並ぶ`, text.includes('自分の項目') && text.includes('押せない項目'), text);
  await hand.tap(await middle(sheet(page).getByText('自分の項目')));
  await page.waitForTimeout(300);
  const own = await events(page, 'own');
  check(`${name}: 押すと呼ばれ、対象は長押ししたセル`, own.length === 1 && own[0].payload.rowIndex === 5 && own[0].payload.colIndex === 1, own.length);
  await finish(name, phone);
});

part('行番号の長押し', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  const gutter = page.locator('.ssg-body-row[data-row-index="4"] .ssg-row-header-cell').first();
  const box = await gutter.boundingBox();
  await hand.press({ x: box.x + box.width - 5, y: box.y + box.height / 2 });
  const texts = await barTexts(page);
  check(`${name}: 行のメニューが開く`, texts.length > 0 && (await bar(page).count()) === 1, texts);
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 400);
  const text = await sheet(page).innerText();
  check(`${name}: 行の削除がある`, text.includes('行を削除') && text.includes('5 行目'), text.slice(0, 80));
  await hand.tap(await middle(sheet(page).getByText('行を削除')));
  await settle(page, 400);
  check(`${name}: その行が消える`, (await rows(page)).length === 299 && !(await rows(page)).some((row) => row.id === 5), (await rows(page)).slice(3, 6).map((row) => row.id));
  await finish(name, phone);
});

// ── 5. 途中で行や設定が変わる ──
part('途中の変化', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  const reset = async () => { await page.evaluate((all) => window.__setRows(all), initial); await page.keyboard.press('Escape'); await waitIdle(page, 200); };
  const initial = await rows(page);
  const changes = {
    減る: () => window.__setRows(window.__rows().slice(0, 3)),
    逆の順になる: () => window.__setRows([...window.__rows()].reverse()),
    空になる: () => window.__setRows([]),
    列が消える: () => window.__setColumns(window.__columns().filter((column) => column.key !== 'name')),
  };
  const columns = await page.evaluate(() => { window.__initialColumns = window.__columns(); return window.__initialColumns.length; });
  check(`${name}: 準備`, columns > 5);
  for (const [label, change] of Object.entries(changes)) {
    // つまみを引いている途中
    await hand.tap(await middle(cell(page, 6, 'name')));
    const end = (await handles(page)).end;
    await hand.pull(end, { x: end.x, y: end.y + 40 });
    await page.evaluate(change);
    await waitIdle(page, 120);
    await hand.move({ x: end.x, y: end.y + 60 });
    await hand.up();
    await page.waitForTimeout(150);
    check(`${name}(引く): ${label}と表が残り、値は変わらない`, (await page.locator('.ssg-root').count()) === 1 && (await rows(page)).every((row) => row.name === initial.find((one) => one.id === row.id).name));
    await page.evaluate(() => window.__setColumns(window.__initialColumns));
    await reset();
    // バーを開いている途中
    await hand.press(await middle(cell(page, 6, 'name')));
    await page.evaluate(change);
    await waitIdle(page, 200);
    const clear = bar(page).getByText('消す');
    if ((await clear.count()) > 0) await hand.tap(await middle(clear));
    await page.waitForTimeout(150);
    const wrong = (await rows(page)).filter((row) => row.name !== initial.find((one) => one.id === row.id).name).map((row) => row.id);
    check(`${name}(バー): ${label}と、ほかの行を書き換えない`, (await page.locator('.ssg-root').count()) === 1 && wrong.every((id) => id === 7), wrong);
    await page.evaluate(() => window.__setColumns(window.__initialColumns));
    await reset();
    // フィルを引いている途中
    await hand.tap(await middle(cell(page, 6, 'name')));
    const fill = (await handles(page)).fill;
    await hand.pull(fill, { x: fill.x, y: fill.y + 40 }, 8, FILL_HOLD);
    await page.evaluate(change);
    await waitIdle(page, 120);
    await hand.up();
    await page.waitForTimeout(150);
    const filled = (await rows(page)).filter((row) => row.name !== initial.find((one) => one.id === row.id).name).map((row) => row.id);
    check(`${name}(フィル): ${label}と、引いていた先のほかは書き換えない`, (await page.locator('.ssg-root').count()) === 1 && filled.every((id) => id === 8), filled);
    await page.evaluate(() => window.__setColumns(window.__initialColumns));
    await reset();
  }
  await finish(name, phone);
});

part('外す・切り替える', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await hand.press(await middle(cell(page, 6, 'name')));
  await setProps(page, { touch: false });
  check(`${name}: 開いたまま touch を外すと、バーも層も消える`, (await page.locator('.ssg-touch-panel, .ssg-touch-layer').count()) === 0);
  await hand.tap(await middle(cell(page, 4, 'name')));
  check(`${name}: 外した後もタップで選べる`, (await selection(page)) === '4,1-4,1');
  await setProps(page, { touch: true });
  await hand.tap(await middle(cell(page, 5, 'name')));
  check(`${name}: 付け直すとつまみが出る`, (await handles(page)).end !== null);
  await hand.press(await middle(cell(page, 6, 'name')));
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 400);
  await setProps(page, { touch: false });
  await page.waitForTimeout(300);
  check(`${name}: シートを開いたまま外すと、表のずれも戻る`, (await sheet(page).count()) === 0 && (await page.evaluate(() => { const shell = document.querySelector('.ssg-shell'); return shell.style.translate === '' && shell.style.clipPath === '' && !shell.className.includes('touch'); })), await page.evaluate(() => { const shell = document.querySelector('.ssg-shell'); return [shell.className, shell.style.cssText]; }));
  await setProps(page, { touch: true });
  await hand.press(await middle(cell(page, 6, 'name')));
  if (await page.evaluate(() => typeof window.__mount === 'function')) {
    await page.evaluate(() => window.__mount(false));
    await page.waitForTimeout(300);
    check(`${name}: 開いたまま表を外すと何も残らない`, (await page.locator('.ssg-touch-panel, .ssg-root').count()) === 0);
    await page.evaluate(() => window.__mount(true));
    await page.waitForTimeout(300);
  }
  await finish(name, phone);
});

part('マウスと指の両方', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300', viewport: { width: 900, height: 700 } });
  const { page, hand } = phone;
  await hand.tap(await middle(cell(page, 4, 'name')));
  check(`${name}: 指ならつまみ`, (await handles(page)).end !== null);
  await cell(page, 6, 'name').click();
  check(`${name}: マウスに替えると隠れ、四角いフィルハンドルに戻る`, (await handles(page)).end === null && (await page.locator('.ssg-fill-handle').isVisible()));
  await cell(page, 6, 'name').click({ button: 'right' });
  await waitIdle(page, 200);
  check(`${name}: マウスの右クリックは今までのメニュー`, (await page.locator('.ssg-touch-panel').count()) === 0 && (await page.locator('[role=menu]').count()) === 1);
  await page.keyboard.press('Escape');
  await waitIdle(page, 100);
  await hand.press(await middle(cell(page, 8, 'name')));
  check(`${name}: 指に戻すとバー`, (await bar(page).count()) === 1 && (await page.locator('[role=menu]').count()) === 1);
  await finish(name, phone);
});

// ── 6. ほかの機能の表 ──
const cornersOfSelection = (page) => page.evaluate(() => {
  const all = [...document.querySelectorAll('.ssg-selection-overlay:not(.ssg-selection-overlay--extra), .ssg-active-cell-overlay')].map((element) => element.getBoundingClientRect()).filter((rect) => rect.width > 0);
  if (all.length === 0) return null;
  const left = Math.min(...all.map((rect) => rect.left)); const right = Math.max(...all.map((rect) => rect.right));
  const top = Math.min(...all.map((rect) => rect.top)); const bottom = Math.max(...all.map((rect) => rect.bottom));
  // 角が画面の外や固定した列の下なら、見えている端(つまみもそこへ寄せる)。
  const view = document.querySelector('.ssg-scroll-container').getBoundingClientRect();
  const pinned = [...document.querySelectorAll('[data-pane="right"]')].map((element) => element.getBoundingClientRect()).filter((rect) => rect.width > 0);
  const edge = Math.min(view.right, ...pinned.map((rect) => rect.left));
  return { topLeft: { x: left, y: top }, bottomRight: { x: Math.min(right, edge), y: bottom } };
});
for (const [scenario, query] of [['grouping', 'n=300'], ['detail', 'n=300'], ['label', 'n=300'], ['tree', 'n=300'], ['autoheight', 'n=300'], ['rowdrag', 'n=300'], ['groups', 'n=300'], ['ssrm', 'n=300'], ['big', '']]) {
  part(`表の種類 ${scenario}`, async (name) => {
    const phone = await openPhone(scenario, { query, pin: scenario !== 'grouping' && scenario !== 'autoheight' && scenario !== 'groups' });
    const { page, hand } = phone;
    await page.waitForTimeout(scenario === 'ssrm' ? 600 : 100);
    if (scenario === 'grouping') await page.evaluate(() => window.__grid.expandAllGroups?.());
    if (scenario === 'detail') await page.evaluate(() => window.__grid.setDetailRowExpanded(window.__rows()[3].id, true));
    if (scenario === 'big') await page.evaluate(() => { const box = document.querySelector('.ssg-scroll-container'); box.scrollTop = box.scrollHeight / 2; });
    await page.waitForTimeout(300);
    // 見えている本体のセル(中央のペイン)を 1 つ選ぶ。
    const points = await page.evaluate(() => {
      const box = document.querySelector('.ssg-scroll-container').getBoundingClientRect();
      return [...document.querySelectorAll('.ssg-body-cell[data-col-key="name"], .ssg-body-cell[data-ssg-col="name"], .ssg-body-cell')].map((element) => ({ element, rect: element.getBoundingClientRect() }))
        .filter(({ element, rect }) => rect.top > box.top + 90 && rect.bottom < box.bottom - 60 && rect.width > 60 && rect.left > 60 && rect.right < box.right && document.elementFromPoint(rect.left + 12, rect.top + rect.height / 2)?.closest('.ssg-body-cell') === element)
        .slice(0, 6).map(({ rect }) => ({ x: rect.left + 12, y: rect.top + rect.height / 2 }));
    });
    check(`${name}: 押せるセルがある`, points.length > 0, points.length);
    await hand.tap(points[0]);
    const compare = async (label) => {
      const shown = await handles(page);
      const at = await cornersOfSelection(page);
      check(`${name}: ${label}つまみが選択の枠の角にある`, at !== null && (shown.start === null || near(shown.start, at.topLeft)) && shown.end !== null && near(shown.end, at.bottomRight), { shown, at });
      return shown;
    };
    const shown = await compare('');
    if (shown.end !== null) {
      await hand.drag(shown.end, { x: shown.end.x, y: shown.end.y + 70 });
      check(`${name}: 引いて広げられる`, /^\d+,\d+-\d+,\d+$/.test(await selection(page)), await selection(page));
      await compare('広げた後も');
    }
    await hand.press(points[0]);
    check(`${name}: 長押しで開く`, (await bar(page).count()) === 1 && (await barTexts(page)).length > 1, await barTexts(page));
    await page.keyboard.press('Escape');
    await finish(name, phone);
  });
}

const VARIANTS = {
  固定行と合計行: { props: { pinnedTopRows: 'rows', pinnedBottomRows: 'rows', totalRow: true } },
  ページ送り: { props: { pagination: { pageSize: 20 } } },
  見出しのフィルター欄: { props: { headerFilters: true } },
  右の固定列: { pinRight: true },
  右から左のページ: { rtl: true },
  縮めた表: { scale: 0.8 },
  ダイアログの中: { scenario: 'dialog' },
  複数の範囲: { props: { multiRangeSelection: true } },
};
for (const [label, variant] of Object.entries(VARIANTS)) {
  part(`設定 ${label}`, async (name) => {
    const phone = await openPhone(variant.scenario ?? 'basic', { query: 'n=300', pin: variant.scenario === undefined });
    const { page, hand } = phone;
    const props = { ...variant.props };
    if (props.pinnedTopRows === 'rows') {
      await page.evaluate(() => window.__setProps({ pinnedTopRows: window.__rows().slice(0, 1).map((row) => ({ ...row, id: -1 })), pinnedBottomRows: window.__rows().slice(0, 1).map((row) => ({ ...row, id: -2 })), totalRow: true }));
    } else if (variant.props) {
      await setProps(page, props);
    }
    if (variant.pinRight) await page.evaluate(() => window.__setColumns(window.__columns().map((column) => ({ ...column, pinned: column.key === 'id' ? 'left' : column.key === 'active' ? 'right' : undefined }))));
    if (variant.rtl) await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
    if (variant.scale) await page.evaluate((scale) => { const box = document.querySelector('.ssg-root').parentElement; box.style.transform = `scale(${scale})`; box.style.transformOrigin = '0 0'; }, variant.scale);
    await waitIdle(page, 250);
    await hand.tap(await middle(cell(page, 4, 'name'), { x: 14 }));
    const compare = async (when) => {
      const shown = await handles(page);
      const at = await cornersOfSelection(page);
      check(`${name}: ${when}つまみが選択の枠の角にある`, at !== null && shown.start !== null && near(shown.start, at.topLeft) && (shown.end === null || near(shown.end, at.bottomRight)), { shown, at });
      return shown;
    };
    const shown = await compare('');
    const before = await selection(page);
    if (shown.end !== null) {
      await hand.drag(shown.end, { x: shown.end.x, y: shown.end.y + 40 * (variant.scale ?? 1) });
      check(`${name}: 引いて 1 行広げられる`, before !== (await selection(page)) && (await selection(page)) === before.replace(/-(\d+)/, (_, row) => `-${Number(row) + 1}`), [before, await selection(page)]);
      await compare('広げた後も');
    } else {
      check(`${name}: 右下のつまみが見えている`, false, shown);
    }
    await hand.press(await middle(cell(page, 7, 'name'), { x: 14 }));
    const box = (await bar(page).count()) === 1 ? await bar(page).boundingBox() : null;
    const target = await cell(page, 7, 'name').boundingBox();
    check(`${name}: バーが画面の中で、セルに重ならない`, box !== null && box.x >= 0 && box.x + box.width <= PHONE.width && (box.y + box.height <= target.y + 1 || box.y >= target.y + target.height - 1), { box, target });
    await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
    await settle(page, 450);
    const low = await sheet(page).boundingBox();
    const now = await cell(page, 7, 'name').boundingBox();
    check(`${name}: シートを開いても選んだセルが見えている`, low !== null && now.y + now.height <= low.y + 1, { low, now });
    await hand.tap(await middle(page.locator('.ssg-touch-sheet-close')));
    await settle(page, 450);
    check(`${name}: 閉じられる`, (await sheet(page).count()) === 0);
    await finish(name, phone);
  });
}

// ── 7. 画面の形と見た目 ──
part('一番下の行のシート', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await page.evaluate(() => window.__grid.scrollToRow(299));
  await waitIdle(page, 200);
  await hand.press(await middle(cell(page, 298, 'name')));
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 450);
  let low = await sheet(page).boundingBox();
  let now = await cell(page, 298, 'name').boundingBox();
  check(`${name}: 表が上へずれて選んだセルが見える`, now.y >= 0 && now.y + now.height <= low.y + 1, { low, now });
  const top = await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop);
  await hand.tap(await middle(page.locator('.ssg-touch-sheet-close')));
  await settle(page, 450);
  const style = await page.evaluate(() => { const shell = document.querySelector('.ssg-shell'); return [shell.style.translate, shell.style.clipPath, shell.className.includes('touch-shifted'), document.querySelector('.ssg-scroll-container').scrollTop]; });
  check(`${name}: 閉じると元の位置へ戻り、スクロールの位置も同じ`, style[0] === '' && style[1] === '' && style[2] === false && Math.abs(style[3] - top) <= 1, [style, top]);
  await finish(name, phone);
});

part('横向き', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300', viewport: { width: 740, height: 340 } });
  const { page, hand } = phone;
  await hand.press(await middle(cell(page, 3, 'name')));
  const box = await bar(page).boundingBox();
  const before = await cell(page, 3, 'name').boundingBox();
  check(`${name}: バーが画面の中`, box !== null && box.y >= 0 && box.y + box.height <= 340 && box.x >= 0 && box.x + box.width <= 740, box);
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 450);
  const low = await sheet(page).boundingBox();
  const now = await cell(page, 3, 'name').boundingBox();
  check(`${name}: シートは横の端に付き、画面いっぱいより低い`, low.x > 0 && Math.abs(low.x + low.width - 732) <= 1 && low.y >= 7 && Math.abs(low.y + low.height - 340) <= 1, low);
  check(`${name}: シートを開いても選んだセルに重ならず、表は動かない`, now.x + now.width <= low.x + 1 && Math.abs(now.y - before.y) <= 1 && Math.abs(now.x - before.x) <= 1, { low, now, before });
  await hand.tap(await middle(page.locator('.ssg-touch-sheet-close')));
  await settle(page, 450);
  // 右の列を選んでいるときは左の端に付く。
  const right = await rightmostCell(page, 3);
  await hand.press(await middle(right));
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 450);
  const other = [await sheet(page).boundingBox(), await right.boundingBox()];
  check(`${name}: 右の列を選んでいるときは左の端に付く`, Math.abs(other[0].x - 8) <= 1 && other[1].x >= other[0].x + other[0].width - 1, other);
  await page.setViewportSize(PHONE);
  await settle(page, 400);
  const turned = await sheet(page).boundingBox();
  check(`${name}: 向きを変えてもシートは下に付く`, turned !== null && Math.abs(turned.y + turned.height - PHONE.height) <= 1 && turned.width <= PHONE.width, turned);
  await finish(name, phone);
});

part('長いページの中', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await page.evaluate(() => { document.body.style.paddingTop = '500px'; document.body.style.paddingBottom = '900px'; window.scrollTo(0, 420); });
  await waitIdle(page, 200);
  await hand.press(await middle(cell(page, 5, 'name')));
  const box = await bar(page).boundingBox();
  const target = await cell(page, 5, 'name').boundingBox();
  check(`${name}: ページを流した表でもセルのすぐ上`, box !== null && Math.abs(box.y + box.height - target.y) <= 16, { box, target });
  // 開いた直後(400ms)のスクロールは、押した指の揺れとして閉じない(バーはセルに付いて動く)。その間を過ぎてから流す。
  await page.waitForTimeout(500);
  await page.evaluate(() => window.scrollTo(0, 470));
  await settle(page, 500);
  check(`${name}: ページのスクロールで閉じる`, (await bar(page).count()) === 0);
  await hand.press(await middle(cell(page, 5, 'name')));
  await settle(page, 400);
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 450);
  const low = await sheet(page).boundingBox();
  const now = await cell(page, 5, 'name').boundingBox();
  check(`${name}: シートでも選んだセルが見える`, low !== null && now.y + now.height <= low.y + 1, { low, now });
  await finish(name, phone);
});

part('英語', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300&lang=en' });
  const { page, hand } = phone;
  const hasJapanese = (text) => /[\u3000-\u30ff\u3400-\u9fff]/.test(text);
  await hand.press(await middle(cell(page, 5, 'name')));
  const inBar = await bar(page).evaluate((element) => element.outerHTML);
  check(`${name}: バーに日本語が無い`, !hasJapanese(inBar) && inBar.includes('Clear'), inBar.slice(0, 400));
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 400);
  const inSheet = await sheet(page).evaluate((element) => element.outerHTML);
  check(`${name}: シートに日本語が無い`, !hasJapanese(inSheet.replaceAll('名前', '')) && inSheet.includes('Row 6'), inSheet.match(/[^>]*[\u3000-\u9fff][^<]*/g));
  const overflow = await sheet(page).evaluate((element) => [...element.querySelectorAll('button')].filter((button) => button.textContent !== '' && button.scrollWidth > button.clientWidth + 1).map((button) => button.textContent));
  check(`${name}: ボタンの文字がはみ出さない`, overflow.length === 0, overflow);
  await finish(name, phone);
});

part('ダーク', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300', props: { theme: 'dark' } });
  const { page, hand } = phone;
  await hand.press(await middle(cell(page, 5, 'name')));
  // 文字と背景の明るさの差(コントラスト比)を、描いた色から求める。
  const contrast = (locator) => locator.evaluate((element) => {
    const parse = (text) => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1; const context = canvas.getContext('2d'); context.fillStyle = text; context.fillRect(0, 0, 1, 1); return [...context.getImageData(0, 0, 1, 1).data]; };
    const light = ([r, g, b]) => [r, g, b].map((value) => value / 255).map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    let node = element; let back = [255, 255, 255, 0];
    while (node !== null) { const color = parse(getComputedStyle(node).backgroundColor); if (color[3] > 200) { back = color; break; } node = node.parentElement; }
    const [a, b] = [light(parse(getComputedStyle(element).color)), light(back)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  const inBar = await contrast(page.locator('.ssg-touch-bar-item').first());
  check(`${name}: バーの文字が読める(4.5:1 以上)`, inBar >= 4.5, inBar);
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 400);
  const inSheet = [];
  for (const selector of ['.ssg-touch-sheet-heading', '.ssg-touch-sheet-detail', '.ssg-touch-sheet-item', '.ssg-touch-sheet-item--danger']) inSheet.push([selector, await contrast(page.locator(selector).first())]);
  check(`${name}: シートの文字が読める(4.5:1 以上)`, inSheet.every(([, value]) => value >= 4.5), inSheet);
  await finish(name, phone);
});

part('自分で描いたメニュー', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300&ps=2' });
  const { page, hand } = phone;
  await hand.press(await middle(cell(page, 5, 'name')));
  check(`${name}: バーは表のもの`, (await bar(page).count()) === 1, await barTexts(page));
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 400);
  const text = await sheet(page).evaluate((element) => element.querySelector('.ssg-touch-sheet-body').innerHTML);
  check(`${name}: シートの下の項目に renderMenu の中身が出る`, text.includes('hm-menu'), text.slice(0, 600));
  await finish(name, phone);
});

part('キーボードと読み上げ', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await hand.press(await middle(cell(page, 5, 'name')));
  const roles = await bar(page).evaluate((element) => [element.getAttribute('role'), element.getAttribute('aria-label'), [...element.children].map((child) => child.getAttribute('role'))]);
  check(`${name}: バーの役割と名前`, roles[0] === 'menu' && typeof roles[1] === 'string' && roles[1].length > 0 && roles[2].every((role) => role === 'menuitem'), roles);
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.slice(0, 20));
  await page.keyboard.press('ArrowRight');
  const first = await focused();
  await page.keyboard.press('ArrowRight');
  const second = await focused();
  check(`${name}: 矢印で項目を移る`, first !== second && (await bar(page).count()) === 1, [first, second]);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  check(`${name}: Escape で閉じて表へ戻る`, (await bar(page).count()) === 0 && (await page.evaluate(() => document.querySelector('.ssg-root').contains(document.activeElement))));
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(100);
  check(`${name}: 続けて矢印でセルが動く`, (await selection(page)) === '6,1-6,1', await selection(page));
  await finish(name, phone);
});

part('セルの結合', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await page.evaluate(() => window.__setColumns(window.__columns().filter((column) => ['id', 'status', 'name'].includes(column.key)).map((column) => (column.key === 'status' ? { ...column, pinned: undefined, spanRows: true } : { ...column, pinned: undefined }))));
  await page.evaluate(() => window.__setRows(window.__rows().map((row, index) => ({ ...row, status: ['open', 'closed'][Math.floor(index / 3) % 2] }))));
  await waitIdle(page, 250);
  await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollLeft = 60; });
  await waitIdle(page, 150);
  const box = await cell(page, 3, 'status').boundingBox();
  check(`${name}: 3 行が結合している`, box !== null && box.height > 100, box);
  await hand.tap(await middle(cell(page, 3, 'status')));
  const shown = await handles(page);
  // 画面の右端の列なら、終わりのつまみの丸は切れないように 9px 内側(幅 390 の電話)。
  const edge = await page.evaluate(() => { const scroller = document.querySelector('.ssg-scroll-container'); return scroller.getBoundingClientRect().left + scroller.clientWidth; });
  check(`${name}: つまみは結合の角`, near(shown.start, { x: box.x, y: box.y }) && near(shown.end, { x: Math.min(box.x + box.width, edge - 9), y: box.y + box.height }), { shown, box });
  await hand.press(await middle(cell(page, 3, 'status')));
  check(`${name}: 長押しで範囲を保ってバーが出る`, (await bar(page).count()) === 1 && (await selection(page)).startsWith('3,'), await selection(page));
  await finish(name, phone);
});

part('詳細のカードの中', async (name) => {
  const phone = await openPhone('detail', { query: 'n=300', pin: false });
  const { page, hand } = phone;
  await page.evaluate(() => window.__grid.setDetailRowExpanded(window.__rows()[1].id, true));
  await page.waitForTimeout(300);
  await hand.tap(await middle(cell(page, 0, 'name')));
  const before = await selection(page);
  const card = page.locator('[data-testid="detail-card"]').first();
  await clearEvents(page);
  await hand.press(await middle(card.locator('strong')));
  check(`${name}: カードの文字の長押しは表が横取りしない`, (await bar(page).count()) === 0 && (await selection(page)) === before, await selection(page));
  await hand.tap(await middle(card.locator('button')));
  check(`${name}: カードのボタンは押せる`, (await events(page, 'detail-button')).length === 1, (await events(page)).slice(0, 3));
  await hand.tap(await middle(card.locator('input')));
  check(`${name}: カードの入力欄に入れる`, await card.locator('input').evaluate((element) => element === document.activeElement));
  await hand.press(await middle(cell(page, 2, 'name')));
  check(`${name}: カードの下の行の長押しは開く`, (await bar(page).count()) === 1 && (await selection(page)).startsWith('2,'), await selection(page));
  await finish(name, phone);
});

part('表が 2 つ', async (name) => {
  const phone = await openPhone('two', { query: 'n=300', pin: false, viewport: { width: 820, height: 1040 } });
  const { page, hand } = phone;
  // 横に並んだ 2 つの表を縦に積んで、どちらも画面の中に入れる。
  await page.evaluate(() => {
    const shells = [...document.querySelectorAll('.ssg-shell')];
    let row = shells[0].parentElement;
    while (!row.contains(shells[1])) row = row.parentElement;
    row.style.flexDirection = 'column';
    for (const cellHost of row.children) Object.assign(cellHost.style, { width: '800px', flex: 'none' });
  });
  await waitIdle(page, 200);
  // ハーネスの window.__setProps は 1 つ目の表だけに効くので、2 つ目は touch を書かない表。
  const at = async (index, row) => middle(page.locator('.ssg-root').nth(index).locator(`[data-row-index="${row}"] [data-ssg-col-key="name"]`).first(), { x: 14 });
  const boxes = await page.evaluate(() => [...document.querySelectorAll('.ssg-root')].map((root) => { const box = root.getBoundingClientRect(); return [box.right, box.bottom].map(Math.round); }));
  check(`${name}: 2 つとも画面の中にある`, boxes.every(([right, bottom]) => right <= 820 && bottom <= 1040), boxes);
  await hand.press(await at(0, 3));
  check(`${name}: 1 つ目は長押しで開く`, (await bar(page).count()) === 1 && (await selection(page)).startsWith('3,'), await selection(page));
  await hand.tap(await at(1, 5));
  check(`${name}: もう片方の表を押すと閉じる`, (await page.locator('.ssg-touch-panel').count()) === 0);
  await hand.press(await at(1, 6));
  const second = page.locator('.ssg-root').nth(1);
  check(`${name}: touch を書かない表には何も出ない`, (await page.locator('.ssg-touch-panel').count()) === 0 && (await second.locator('.ssg-touch-layer').count()) === 0);
  await hand.press(await at(0, 2));
  check(`${name}: 1 つ目はまた開く`, (await bar(page).count()) === 1 && (await selection(page)).startsWith('2,'), await selection(page));
  if (SUPPORTS.clipboardSeed) {
    await hand.tap(await middle(page.locator('.ssg-touch-bar > button').nth(1)));
    check(`${name}: 1 つ目のセルをコピーする`, (await page.evaluate(() => navigator.clipboard.readText())) === 'item-000003', await page.evaluate(() => navigator.clipboard.readText()));
  }
  await finish(name, phone);
});

part('自作の入力欄', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await page.evaluate(() => window.__setColumns(window.__columns().filter((column) => ['id', 'custom', 'name'].includes(column.key))));
  await page.evaluate(() => window.__grid.scrollToCell({ row: 0, col: 0 }));
  await waitIdle(page, 200);
  const target = cell(page, 3, 'custom');
  await hand.doubleTap(await middle(target));
  const input = page.locator('.ssg-editor-overlay input, [data-testid="custom-editor"]').first();
  check(`${name}: ダブルタップで開く`, (await input.count()) === 1, await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 160)));
  await hand.press(await middle(input));
  check(`${name}: 入力欄の中の長押しは表が横取りしない`, (await bar(page).count()) === 0 && (await input.count()) === 1);
  await hand.press(await middle(cell(page, 6, 'name'), { x: 14 }));
  check(`${name}: 別のセルの長押しで編集を終えて開く`, (await input.count()) === 0 && (await bar(page).count()) === 1 && (await selection(page)).startsWith('6,'), await selection(page));
  await finish(name, phone);
});

part('StrictMode', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300&strict=1' });
  const { page, hand } = phone;
  await hand.tap(await middle(cell(page, 4, 'name')));
  const shown = await handles(page);
  check(`${name}: 層が 1 つで、つまみが出る`, (await page.locator('.ssg-touch-layer').count()) === 1 && shown.start !== null && shown.end !== null, shown);
  await hand.drag(shown.end, { x: shown.end.x, y: shown.end.y + 72 });
  check(`${name}: 引いて広げられる`, /^4,\d+-[56],\d+$/.test(await selection(page)), await selection(page));
  await hand.press(await middle(cell(page, 8, 'name')));
  check(`${name}: 長押しのバーが 1 つ`, (await page.locator('.ssg-touch-panel').count()) === 1);
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 450);
  check(`${name}: シートを開いて、選んだセルが見えている`, (await sheet(page).count()) === 1 && (await cell(page, 8, 'name').boundingBox()).y < (await sheet(page).boundingBox()).y);
  await page.evaluate(() => window.__mount(false));
  await page.waitForTimeout(200);
  check(`${name}: 外すと残らない`, (await page.locator('.ssg-touch-panel').count()) === 0);
  await page.evaluate(() => window.__mount(true));
  await page.waitForTimeout(300);
  check(`${name}: 付け直せる`, (await page.locator('.ssg-root').count()) === 1);
  await finish(name, phone);
});

part('Shadow DOM の中', async (name) => {
  const phone = await openPhone('shadow', { query: 'n=300' });
  const { page, hand } = phone;
  await hand.tap(await middle(cell(page, 4, 'name')));
  const mark = (which) => page.locator(`.ssg-touch-handle-mark--${which}`);
  check(`${name}: つまみが出る`, (await mark('start').isVisible()) && (await mark('end').isVisible()));
  const box = await cell(page, 4, 'name').boundingBox();
  check(`${name}: つまみがセルの角`, near(await middle(mark('start')), { x: box.x, y: box.y }), [await middle(mark('start')), box]);
  const from = await middle(mark('start'));
  await hand.drag(from, { x: from.x, y: from.y - 72 });
  check(`${name}: 引いて広げられる`, /^[23],\d+-4,\d+$/.test(await selection(page)), await selection(page));
  await hand.press(await middle(cell(page, 8, 'name')));
  check(`${name}: バーが出て、Shadow root の中にある`, (await bar(page).count()) === 1 && (await bar(page).evaluate((element) => element.getRootNode() !== document)));
  await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
  await settle(page, 450);
  const low = await sheet(page).boundingBox();
  const now = await cell(page, 8, 'name').boundingBox();
  check(`${name}: シートを開いても選んだセルが見えている`, low !== null && now.y + now.height <= low.y + 1, { low, now });
  await hand.tap(await middle(page.locator('.ssg-touch-sheet-close')));
  await settle(page, 450);
  check(`${name}: 閉じられる`, (await sheet(page).count()) === 0);
  await finish(name, phone);
});

// ── 見直し(2026-12-25)で見つかったものの回帰 ──

part('選んだセルのすぐ下から払う', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  const initial = await names(page);
  for (const [dx, dy] of [[4, 6], [12, 12], [24, 24]]) {
    await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollTop = 0; });
    await waitIdle(page, 150);
    await hand.tap(await middle(cell(page, 6, 'name')));
    const below = await cell(page, 7, 'name').boundingBox();
    const from = { x: below.x + dx, y: below.y + dy };
    await hand.drag(from, { x: from.x + 2, y: from.y - 160 }, 8);
    await page.waitForTimeout(250);
    check(`${name}: 左から ${dx}px・下へ ${dy}px から払っても値が変わらない`, (await names(page)) === initial, await names(page));
    check(`${name}: 左から ${dx}px・下へ ${dy}px から払っても選択は同じ`, (await selection(page)) === '6,1-6,1', await selection(page));
    if (REAL_TOUCH) check(`${name}: 左から ${dx}px・下へ ${dy}px から払うとスクロールする`, (await scrollTop(page)) > 60, await scrollTop(page));
  }
  await finish(name, phone);
});

part('つまみを引く間の別の指', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await hand.tap(await middle(cell(page, 4, 'name')));
  const end = (await handles(page)).end;
  await hand.pull(end, { x: end.x, y: end.y + 40 });
  await page.waitForTimeout(60);
  const pulled = await selection(page);
  check(`${name}: 引いて広がる`, pulled === '4,1-5,1' || pulled === '4,1-6,1', pulled);
  const other = await middle(cell(page, 1, 'name'), { x: 20 });
  if (REAL_TOUCH) {
    const first = { x: end.x, y: end.y + 40, id: 0 };
    await hand.send('touchStart', [first, { ...other, id: 1 }]);
    await page.waitForTimeout(80);
    check(`${name}: 2 本目を置いても範囲は同じ`, (await selection(page)) === pulled, await selection(page));
    for (const dx of [3, 8, 16, 30]) {
      await hand.send('touchMove', [first, { x: other.x + dx, y: other.y, id: 1 }]);
      await page.waitForTimeout(30);
    }
    check(`${name}: 2 本目が動いても範囲は同じ`, (await selection(page)) === pulled, await selection(page));
    await hand.send('touchEnd', [first]);
    await page.waitForTimeout(80);
    check(`${name}: 2 本目を離しても範囲は同じ`, (await selection(page)) === pulled, await selection(page));
    await hand.send('touchEnd', []);
  } else {
    await page.evaluate(([x, y]) => {
      const target = document.elementFromPoint(x, y);
      for (const type of ['pointerover', 'pointerdown', 'pointermove', 'pointerup']) target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 8, pointerType: 'touch', isPrimary: false, clientX: x, clientY: y }));
    }, [other.x, other.y]);
    await page.waitForTimeout(80);
    check(`${name}: 別の指が触れて離しても範囲は同じ`, (await selection(page)) === pulled, await selection(page));
    await hand.up();
  }
  await page.waitForTimeout(150);
  check(`${name}: 引いていた指を離した後も範囲は同じ`, (await selection(page)) === pulled, await selection(page));
  await hand.tap(await middle(cell(page, 9, 'name'), { x: 60 }));
  check(`${name}: 次のタップはいつもどおり`, (await selection(page)) === '9,1-9,1', await selection(page));
  await finish(name, phone);
});

part('離した合図が届かない', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  await hand.tap(await middle(cell(page, 4, 'name')));
  const end = (await handles(page)).end;
  await hand.pull(end, { x: end.x, y: end.y + 40 });
  await page.evaluate(() => {
    const block = (event) => event.stopImmediatePropagation();
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, block, true);
    window.__unblock = () => { for (const type of ['pointerup', 'pointercancel']) window.removeEventListener(type, block, true); };
  });
  await hand.up();
  await page.waitForTimeout(80);
  await page.evaluate(() => window.__unblock());
  if (REAL_TOUCH) {
    await hand.tap(await middle(cell(page, 1, 'name'), { x: 60 }));
    check(`${name}: 次の指のタップで選べる`, (await selection(page)) === '1,1-1,1', await selection(page));
    await hand.tap(await middle(cell(page, 9, 'name'), { x: 60 }));
    check(`${name}: その次のタップも選べる`, (await selection(page)) === '9,1-9,1', await selection(page));
  } else {
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await hand.tap(await middle(cell(page, 1, 'name'), { x: 60 }));
    check(`${name}: ほかのアプリから戻った後のタップで選べる`, (await selection(page)) === '1,1-1,1', await selection(page));
  }
  await finish(name, phone);
});

for (const [label, props] of [['セルの編集', {}], ['行の編集', { editMode: 'row' }], ['行に付いていく', { activeCellFollows: 'row' }]]) {
  part(`並べ替えた表の編集中の長押し(${label})`, async (name) => {
    const phone = await openPhone('basic', { query: 'n=30', props });
    const { page, hand } = phone;
    await page.evaluate(() => window.__grid.applyState({ sort: [{ columnKey: 'name', direction: 'asc' }] }));
    await waitIdle(page, 250);
    const initial = await rows(page);
    await hand.doubleTap(await middle(cell(page, 1, 'name')));
    await page.keyboard.press('Control+a');
    await page.keyboard.type('zzz');
    await hand.press(await middle(cell(page, 5, 'name')));
    await page.waitForTimeout(150);
    check(`${name}: 編集していた行だけが変わる`, (await rows(page)).filter((row, index) => row.name !== initial[index].name).map((row) => row.name).join() === 'zzz');
    // 確定で行が動いた後の、指の下のセルを指す(バーと選択が同じセルで、消えるのもそのセル)。
    const opened = await bar(page).count();
    if (opened === 1) {
      const key = await page.evaluate(() => { const active = window.__grid.getActiveCell(); return window.__grid.getRowKey(active.row); });
      const box = await cell(page, Number((await selection(page)).split(',')[0]), 'name').boundingBox();
      const panel = await bar(page).boundingBox();
      check(`${name}: バーは選んだセルのすぐ上か下`, Math.min(Math.abs(panel.y + panel.height - box.y), Math.abs(panel.y - box.y - box.height)) <= 16, { panel, box });
      await hand.tap(await middle(bar(page).getByText('消す')));
      await page.waitForTimeout(200);
      const cleared = (await rows(page)).filter((row) => row.name === '').map((row) => row.id);
      check(`${name}: 消えるのは選んでいたセル`, cleared.length === 1 && cleared[0] === key, { cleared, key });
    } else {
      // 指の下の行が別の行に替わったときは、開かない(押したつもりの無い行を指さない)。
      check(`${name}: 開かないときは何も書き換えない`, (await rows(page)).every((row) => row.name !== ''));
    }
    await finish(name, phone);
  });
}

part('押している間の変化', async (name) => {
  const changes = {
    押した行が消える: () => window.__setRows(window.__rows().filter((row) => row.id !== 7)),
    上の行が消える: () => window.__setRows(window.__rows().slice(3)),
    行が逆になる: () => window.__setRows([...window.__rows()].reverse()),
    行が無くなる: () => window.__setRows([]),
    列が消える: () => window.__setColumns(window.__columns().filter((column) => column.key !== 'name')),
    読み込み中になる: () => window.__setProps({ loading: true }),
    'touch を外す': () => window.__setProps({ touch: false }),
  };
  for (const [label, change] of Object.entries(changes)) {
    const phone = await openPhone('basic', { query: 'n=300' });
    const { page, hand } = phone;
    const at = await middle(cell(page, 6, 'name'));
    await hand.down(at);
    await page.waitForTimeout(150);
    await page.evaluate(change);
    await page.waitForTimeout(450);
    const opened = await bar(page).count();
    const key = opened === 0 ? null : await page.evaluate(() => { const active = window.__grid.getActiveCell(); return active === null ? null : window.__grid.getRowKey(active.row); });
    check(`${name}: ${label}と、別の行では開かない`, opened === 0 || key === 7, { opened, key });
    await hand.up();
    await finish(`${name}(${label})`, phone);
  }
});

part('展開行の中の表', async (name) => {
  const phone = await openPhone('detail', { query: 'n=300&nested=1', pin: false, viewport: { width: 820, height: 900 } });
  const { page, hand } = phone;
  await page.evaluate(() => window.__grid.setDetailRowExpanded(window.__rows()[0].id, true));
  await page.waitForTimeout(500);
  const nested = page.locator('[data-testid="nested"]');
  const inner = (row) => nested.locator(`[data-row-index="${row}"] [data-ssg-col-key="a"]`).first();
  const outer = await selection(page);
  await hand.tap(await middle(inner(1), { x: 12 }));
  await page.waitForTimeout(150);
  check(`${name}: 中の表のタップで、中の表だけにつまみが出る`, (await nested.locator('.ssg-touch-handle-mark--end').isVisible()) && (await selection(page)) === outer, await selection(page));
  const mark = await middle(nested.locator('.ssg-touch-handle-mark--end'));
  const target = await inner(3).boundingBox();
  await hand.drag(mark, { x: mark.x, y: target.y + target.height - 6 });
  await hand.press(await middle(inner(2), { x: 12 }));
  check(`${name}: 中の表の長押しでバーが 1 つ`, (await bar(page).count()) === 1 && (await selection(page)) === outer, [await bar(page).count(), await selection(page)]);
  await hand.tap(await middle(bar(page).getByText('消す')));
  await page.waitForTimeout(200);
  const texts = await nested.locator('.ssg-body-row [data-ssg-col-key="a"]').allTextContents();
  check(`${name}: 中の表の選んだ 3 行だけが消える`, texts.join() === 'a0,,,,a4', texts);
  await hand.press(await middle(cell(page, 1, 'name'), { x: 14 }));
  check(`${name}: 外の表の長押しは外の表で開く`, (await bar(page).count()) === 1 && (await selection(page)).startsWith('1,'), await selection(page));
  await finish(name, phone);
});

part('チェックボックスの列', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300', viewport: { width: 1100, height: 780 } });
  const { page, hand } = phone;
  const values = async () => (await rows(page)).slice(0, 12).map((row) => row.active).join();
  const before = await values();
  const at = await middle(cell(page, 5, 'active'));
  await hand.press(at);
  check(`${name}: 印の上の長押しで開き、値は切り替わらない`, (await bar(page).count()) === 1 && (await values()) === before, [await bar(page).count(), await values()]);
  await page.keyboard.press('Escape');
  await settle(page, 250);
  await hand.tap(at);
  await page.waitForTimeout(150);
  check(`${name}: タップは今までどおり切り替わる`, (await values()) !== before);
  await finish(name, phone);
});

part('長押しの直後のマウス', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300', viewport: { width: 820, height: 780 } });
  const { page, hand } = phone;
  await hand.press(await middle(cell(page, 4, 'name')), 520);
  const other = await middle(cell(page, 9, 'name'));
  await page.mouse.click(other.x, other.y, { button: 'right' });
  await page.waitForTimeout(250);
  check(`${name}: 右クリックで、いつものメニューに替わる`, (await page.locator('.ssg-menu-panel').count()) === 1 && (await bar(page).count()) === 0 && (await selection(page)) === '9,1-9,1', [await page.locator('.ssg-menu-panel').count(), await bar(page).count(), await selection(page)]);
  await finish(name, phone);
});

part('アプリの button の CSS', async (name) => {
  const phone = await openPhone('basic', { query: 'n=300' });
  const { page, hand } = phone;
  const look = (selector) => page.evaluate((query) => [...document.querySelectorAll(query)].map((element) => { const style = getComputedStyle(element); return [style.backgroundColor, style.color, style.borderTopWidth, style.fontSize, style.fontWeight, style.marginTop, style.padding, style.borderRadius, style.textTransform].join('|'); }), selector);
  const open = async () => {
    await hand.press(await middle(cell(page, 6, 'name'), { x: 40 }));
    const inBar = await look('.ssg-touch-bar button');
    await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
    await settle(page, 450);
    const inSheet = await look('.ssg-touch-sheet button');
    await hand.tap(await middle(page.locator('.ssg-touch-sheet-close')));
    await settle(page, 450);
    return { inBar, inSheet };
  };
  const plain = await open();
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.textContent = 'button { background-color: rgb(37, 99, 235); color: white; border: 2px solid red; font-size: 20px; font-weight: 700; margin: 9px; padding: 3px 21px; border-radius: 9px; }';
    document.head.append(style);
  });
  const styled = await open();
  check(`${name}: バーの見た目が変わらない`, plain.inBar.length >= 4 && JSON.stringify(plain.inBar) === JSON.stringify(styled.inBar), [plain.inBar[0], styled.inBar[0]]);
  check(`${name}: シートの見た目が変わらない`, plain.inSheet.length >= 5 && JSON.stringify(plain.inSheet) === JSON.stringify(styled.inSheet), plain.inSheet.map((one, index) => [one, styled.inSheet[index]]).find(([a, b]) => a !== b));
  await finish(name, phone);
});

part('細い画面と右から左', async (name) => {
  if (!REAL_TOUCH) return skip(name, '幅 500px 未満の窓を作れない');
  const phone = await openPhone('basic', { query: 'n=300', viewport: { width: 320, height: 560 } });
  const { page, hand } = phone;
  for (const dir of ['ltr', 'rtl']) {
    await page.evaluate((value) => { document.documentElement.dir = value; }, dir);
    await waitIdle(page, 200);
    const at = await page.evaluate(() => {
      const box = document.querySelector('[data-row-index="6"] [data-ssg-col-key="name"]').getBoundingClientRect();
      const left = Math.max(box.left, 60);
      return { x: (left + Math.min(box.right, innerWidth)) / 2, y: box.y + box.height / 2 };
    });
    await hand.press(at);
    const panel = await bar(page).boundingBox().catch(() => null);
    const more = await page.locator('.ssg-touch-bar-more').boundingBox().catch(() => null);
    check(`${name}(${dir}): バーが画面の中で、「›」が見えて押せる`, panel !== null && more !== null && panel.x >= 0 && panel.x + panel.width <= 320 && more.x >= panel.x && more.x + more.width <= panel.x + panel.width + 1, { panel, more });
    if (more === null) continue;
    await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
    await settle(page, 450);
    const low = await sheet(page).boundingBox().catch(() => null);
    check(`${name}(${dir}): シートが画面の幅いっぱいに出る`, low !== null && Math.abs(low.x) <= 1 && Math.abs(low.width - 320) <= 1 && Math.abs(low.y + low.height - 560) <= 1, low);
    await hand.tap(await middle(page.locator('.ssg-touch-sheet-close')));
    await settle(page, 450);
  }
  await finish(name, phone);
});

for (const host of ['native', 'radixlike', 'mantinelike']) {
  part(`ダイアログの中(${host})`, async (name) => {
    const phone = await openPhone('dialog', { query: `n=60&host=${host}`, pin: false });
    const { page, hand } = phone;
    const at = await page.evaluate(() => {
      const box = [...document.querySelectorAll('.ssg-body-cell')].filter((element) => /item-/.test(element.textContent)).map((element) => element.getBoundingClientRect())[2];
      return { x: box.x + 30, y: box.y + box.height / 2 };
    });
    await hand.press(at);
    check(`${name}: バーが出る`, (await bar(page).count()) === 1);
    await hand.tap(await middle(page.locator('.ssg-touch-bar-more')));
    await settle(page, 600);
    const box = await sheet(page).boundingBox().catch(() => null);
    const size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    check(`${name}: シートが画面の一番下にある`, box !== null && Math.abs(box.x) <= 1 && Math.abs(box.width - size.width) <= 1 && Math.abs(box.y + box.height - size.height) <= 1, { box, size });
    const hit = box === null ? null : await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.ssg-touch-sheet') !== null, [box.x + box.width / 2, box.y + 60]);
    check(`${name}: シートがダイアログの上にあり触れる`, hit === true);
    await page.keyboard.press('Escape');
    await settle(page, 450);
    check(`${name}: Esc でシートだけが閉じる`, (await sheet(page).count()) === 0 && (await page.locator('.ssg-root').count()) === 1);
    await finish(name, phone);
  });
}

// ── ほかの表の形 ──
// どの形の表でも同じ流れ(タップ → つまみ → 引いて広げる → 長押し → バー → シート → 閉じる)がそのまま通るか。
const shapes = [
  { name: '100 万行の末尾', scenario: 'big', query: 'n=1000000', settle: 600, ready: (page) => page.evaluate(() => window.__grid.scrollToBottom()) },
  { name: '行のグループ', scenario: 'grouping', query: 'n=300' },
  { name: '展開行', scenario: 'detail', query: 'n=300' },
  { name: 'ラベル行', scenario: 'label', query: 'n=300' },
  { name: '行のドラッグの列', scenario: 'rowdrag', query: 'n=300' },
  { name: '中身に合わせた行の高さ', scenario: 'autoheight', query: 'n=300', settle: 600 },
  { name: '列のグループと見出しのフィルター欄', scenario: 'groups', query: 'n=300', props: { headerFilters: true } },
  { name: 'ツリー', scenario: 'tree', query: 'n=300' },
  { name: 'サーバーから読む表', scenario: 'ssrm', query: 'n=2000', settle: 900 },
  { name: 'ページ送り', scenario: 'basic', query: 'n=230', props: { pagination: { pageSize: 20 } }, ready: (page) => page.evaluate(() => window.__grid.setPage(2)) },
  { name: '固定行と合計行', scenario: 'basic', query: 'n=300', props: { totalRow: true }, ready: (page) => page.evaluate(() => window.__setProps({ pinnedTopRows: window.__rows().slice(0, 1), pinnedBottomRows: window.__rows().slice(1, 2) })) },
  { name: '行ごとの高さ', scenario: 'basic', query: 'n=300', props: {}, ready: (page) => page.evaluate(() => window.__setProps({ getRowHeight: (row, ctx) => (ctx.rowIndex % 3 === 0 ? 64 : undefined) })) },
  { name: '右から左のページ', scenario: 'basic', query: 'n=300', ready: (page) => page.evaluate(() => { document.documentElement.dir = 'rtl'; }) },
  { name: '縮めて出した表', scenario: 'basic', query: 'n=300', ready: (page) => page.evaluate(() => { const host = document.querySelector('.ssg-shell').parentElement; host.style.transform = 'scale(0.8)'; host.style.transformOrigin = '0 0'; }) },
];

// 見えているデータ行のうち、上から順に name の列のセルが描かれているもの(行の番号と画面の箱)。
const visibleNames = (page) =>
  page.evaluate(() => {
    const view = document.querySelector('.ssg-scroll-container').getBoundingClientRect();
    return [...document.querySelectorAll('.ssg-body-cell[data-ssg-col-key="name"][data-ssg-row-index], .ssg-body-cell[data-ssg-col-key="name"]')]
      .map((element) => ({ rect: element.getBoundingClientRect(), row: Number(element.closest('[data-row-index]')?.getAttribute('data-row-index') ?? element.getAttribute('data-ssg-row-index') ?? NaN) }))
      .filter(({ rect }) => rect.top >= view.top + 60 && rect.bottom <= view.bottom - 60 && rect.height > 0)
      .map(({ rect, row }) => ({ row, x: rect.x, y: rect.y, width: rect.width, height: rect.height }))
      .sort((a, b) => a.y - b.y);
  });

for (const shape of shapes) {
  part(`表の形: ${shape.name}`, async (name) => {
    const phone = await openPhone(shape.scenario, { query: shape.query, props: { ...shape.props }, pin: false });
    const { page, hand } = phone;
    await page.evaluate(() => window.__setColumns(window.__columns().map((column) => (column.pinned === undefined ? column : { ...column, pinned: undefined }))));
    await shape.ready?.(page);
    await settle(page, shape.settle ?? 250);
    let cells = await visibleNames(page);
    // name の列が画面の外にある形(グループの列が先頭に入る表など)では、見える所まで横に流す。
    if (cells.length > 0 && cells[0].x + cells[0].width > PHONE.width) {
      await page.evaluate((by) => { document.querySelector('.ssg-scroll-container').scrollLeft += by; }, cells[0].x - 120);
      await waitIdle(page, 200);
      cells = await visibleNames(page);
    }
    check(`${name}: name の列のセルが見えている`, cells.length >= 4, cells.length);
    const from = cells[0];
    const to = cells[2];
    const mid = (box) => ({ x: box.x + Math.min(box.width / 2, 60), y: box.y + box.height / 2 });
    await hand.tap(mid(from));
    await waitIdle(page, 150);
    const state = () => page.evaluate(() => { const value = window.__grid.getSelection(); return value?.range ? { top: Math.min(value.range.start.row, value.range.end.row), bottom: Math.max(value.range.start.row, value.range.end.row), left: value.range.start.col, right: value.range.end.col, name: window.__grid.getColIndex('name') } : null; });
    const tapped = await state();
    check(`${name}: タップした 1 セルを選ぶ`, tapped !== null && tapped.top === tapped.bottom && tapped.left === tapped.right && tapped.left === tapped.name, tapped);
    let shown = await handles(page);
    check(`${name}: つまみがセルの角にある`, near(shown.start, { x: from.x, y: from.y }, 3) && shown.end !== null && Math.abs(shown.end.y - (from.y + from.height)) <= 3, { shown, from });
    if (shown.end === null) return finish(name, phone);
    await hand.drag(shown.end, { x: to.x + Math.min(to.width / 2, 60), y: to.y + to.height / 2 });
    const pulled = await state();
    check(`${name}: 引いた先のセルまで広がる`, pulled !== null && pulled.top === tapped.top && pulled.bottom > tapped.top && pulled.right === tapped.right, { tapped, pulled });
    shown = await handles(page);
    check(`${name}: 離した後のつまみは引いた先のセルの角`, shown.end !== null && Math.abs(shown.end.y - (to.y + to.height)) <= 3, { shown, to });
    await hand.press(mid(cells[1]));
    const box = await bar(page).boundingBox().catch(() => null);
    check(`${name}: 範囲の中の長押しで範囲のままバーが出る`, box !== null && JSON.stringify(await state()) === JSON.stringify(pulled), { box, now: await state(), pulled });
    if (box === null) return finish(name, phone);
    check(`${name}: バーは画面の中で、範囲に重ならない`, box.x >= 0 && box.x + box.width <= PHONE.width && (box.y + box.height <= from.y + 1 || box.y >= to.y + to.height - 1), { box, from, to });
    await hand.tap(await middle(bar(page).locator('button').last()));
    await settle(page, 400);
    const panel = await sheet(page).boundingBox().catch(() => null);
    check(`${name}: シートが画面の下に出る`, panel !== null && Math.abs(panel.y + panel.height - PHONE.height) <= 2 && panel.x >= 0 && panel.width <= PHONE.width, panel);
    if (panel !== null) {
      await hand.tap(await middle(page.locator('.ssg-touch-sheet-close')));
      await settle(page, 400);
      check(`${name}: シートを閉じると選択は残る`, (await sheet(page).count()) === 0 && JSON.stringify(await state()) === JSON.stringify(pulled), await state());
    }
    await finish(name, phone);
  });
}

await runParts();
summary();