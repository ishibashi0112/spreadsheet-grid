// 同じ操作を流して、各手順の後の状態を JSON に書く(1.18.0 と候補の比較用)
// 使い方: node record.cjs <baseUrl> <out.json> [scenarioFilter] [--mac] [--motion]
const { chromium } = require('playwright');
const fs = require('fs');

const [, , BASE, OUT, FILTER] = process.argv;
const MAC = process.argv.includes('--mac');
const MOTION = process.argv.includes('--motion');
const SHOTS = process.argv.includes('--shots');

const META = process.argv.includes('--meta');
const MOD = META ? 'Meta' : 'Control';

// ---- ページの中で使う関数 ----
async function snap(page, label) {
  // 2 フレーム待つ
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForTimeout(120);
  return page.evaluate((label) => {
    const g = window.__grid;
    const round = (r) => [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
    const aria = new Set();
    document.querySelectorAll('[aria-selected="true"]').forEach((el) => {
      const row = el.closest('[data-row-index]');
      const k = el.getAttribute('data-ssg-col-key') ?? el.getAttribute('role');
      aria.add(`${row ? row.getAttribute('data-row-index') : 'h'}:${k}`);
    });
    const overlays = [];
    document
      .querySelectorAll('[class*="ssg-selection"], [class*="ssg-active-cell"], .ssg-copy-range-overlay, [class*="ssg-fill-handle"], [class*="ssg-find-scope"]')
      .forEach((el) => {
        const r = el.getBoundingClientRect();
        overlays.push({ cls: el.getAttribute('class'), rect: round(r), pane: el.closest('[data-pane]')?.getAttribute('data-pane') ?? null });
      });
    const bottom = document.querySelector('.ssg-bar--bottom')?.innerText ?? null;
    const notices = [...document.querySelectorAll('[role="status"], [role="alert"], [aria-live]')]
      .map((e) => (e.innerText || '').trim())
      .filter(Boolean);
    const ae = document.activeElement;
    const focus = ae ? `${ae.tagName.toLowerCase()}${ae.getAttribute('role') ? '[role=' + ae.getAttribute('role') + ']' : ''}.${(ae.getAttribute('class') || '').split(' ')[0]}` : null;
    const menu = [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].map(
      (e) => `${(e.innerText || '').replace(/\s+/g, ' ').trim()}${e.getAttribute('aria-disabled') === 'true' ? '(無効)' : ''}`,
    );
    // DOM 全体(時間で変わる印を除く)
    const root = document.querySelector('.ssg-root');
    let html = root ? root.outerHTML : '';
    html = html.replace(/ ssg-body-row--enter/g, '').replace(/ data-ssg-reused="[^"]*"/g, '');
    const sr = g ? g.getSelectedRows() : [];
    return {
      label,
      selection: g ? g.getSelection() : null,
      ranges: g && g.getSelectionRanges ? g.getSelectionRanges() : undefined,
      active: g ? g.getActiveCell() : null,
      selectedRows: { n: sr.length, ids: sr.slice(0, 8).map((r) => r.id) },
      state: g ? g.getState() : null,
      aria: [...aria].sort(),
      overlays,
      bottom,
      notices,
      focus,
      menu,
      log: window.__log.splice(0),
      html,
    };
  }, label);
}

async function cellPoint(page, r, key, where = 'center') {
  const box = await page.evaluate(
    ({ r, key }) => {
      const els = [...document.querySelectorAll(`.ssg-body-row[data-row-index="${r}"] [data-ssg-col-key="${key}"]`)];
      const el = els[0];
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: b.left, y: b.top, w: b.width, h: b.height };
    },
    { r, key },
  );
  if (!box) throw new Error(`cell not found ${r}/${key}`);
  if (where === 'left') return { x: box.x + 8, y: box.y + box.h / 2 };
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}
async function rowHeaderPoint(page, r) {
  const box = await page.evaluate((r) => {
    const el = document.querySelector(`.ssg-body-row[data-row-index="${r}"] .ssg-row-header-cell`);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  }, r);
  if (!box) throw new Error(`row header not found ${r}`);
  return box;
}
async function colHeaderPoint(page, key) {
  const box = await page.evaluate((key) => {
    let el = document.querySelector(`[role="columnheader"][data-ssg-col-key="${key}"]`);
    if (!el) {
      el = [...document.querySelectorAll('[role="columnheader"]')].find((e) => e.getAttribute('data-ssg-col-key') === key);
    }
    if (!el) return null;
    const lab = el.querySelector('.ssg-header-label') || el;
    const b = lab.getBoundingClientRect();
    return { x: b.left + Math.min(b.width / 2, 20), y: b.top + b.height / 2 };
  }, key);
  if (!box) throw new Error(`col header not found ${key}`);
  return box;
}
async function groupHeaderPoint(page, groupKey) {
  const box = await page.evaluate((k) => {
    const el = document.querySelector(`[data-ssg-col-group="${k}"]`);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { x: b.left + 14, y: b.top + b.height / 2 };
  }, groupKey);
  if (!box) throw new Error(`group header not found ${groupKey}`);
  return box;
}

async function withMods(page, mods, fn) {
  for (const m of mods) await page.keyboard.down(m);
  try {
    await fn();
  } finally {
    for (const m of [...mods].reverse()) await page.keyboard.up(m);
  }
}
async function click(page, p, mods = [], opts = {}) {
  await withMods(page, mods, async () => {
    await page.mouse.click(p.x, p.y, opts);
  });
}
async function drag(page, a, b, mods = []) {
  await withMods(page, mods, async () => {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps);
    }
    await page.mouse.up();
  });
}
async function press(page, key) {
  await page.keyboard.press(META ? key.replace(/^Control\+/, 'Meta+') : key);
}
async function setClip(page, text) {
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
}
async function readClip(page) {
  return page.evaluate(() => navigator.clipboard.readText());
}

// ---- 場面 ----
const C = (r, k, w) => async (page) => cellPoint(page, r, k, w);
const scenarios = {
  // 範囲の選び方(マウスと修飾キー)
  async pointer(page, step) {
    await click(page, await cellPoint(page, 2, 'customer'));
    await step('click r2 customer');
    await drag(page, await cellPoint(page, 2, 'rep'), await cellPoint(page, 5, 'qty'));
    await step('drag r2 rep → r5 qty');
    await click(page, await cellPoint(page, 8, 'price'), ['Shift']);
    await step('shift+click r8 price');
    await click(page, await cellPoint(page, 10, 'item'), [MOD]);
    await step('ctrl+click r10 item');
    await drag(page, await cellPoint(page, 12, 'qty'), await cellPoint(page, 14, 'discount'), [MOD]);
    await step('ctrl+drag r12 qty → r14 discount');
    await click(page, await rowHeaderPoint(page, 3), [MOD]);
    await step('ctrl+click row header r3');
    await click(page, await colHeaderPoint(page, 'price'), [MOD]);
    await step('ctrl+click col header price');
    await click(page, await cellPoint(page, 6, 'status'), [MOD, 'Shift']);
    await step('ctrl+shift+click r6 status');
    await click(page, await cellPoint(page, 4, 'customer'), ['Meta']);
    await step('meta+click r4 customer');
    await click(page, await rowHeaderPoint(page, 6));
    await step('click row header r6');
    await click(page, await rowHeaderPoint(page, 9), ['Shift']);
    await step('shift+click row header r9');
    await click(page, await rowHeaderPoint(page, 11), [MOD]);
    await step('ctrl+click row header r11');
    await drag(page, await rowHeaderPoint(page, 12), await rowHeaderPoint(page, 14), [MOD]);
    await step('ctrl+drag row header r12 → r14');
    await click(page, await colHeaderPoint(page, 'qty'));
    await step('click col header qty');
    await click(page, await colHeaderPoint(page, 'discount'), [MOD]);
    await step('ctrl+click col header discount');
    await drag(page, await colHeaderPoint(page, 'customer'), await colHeaderPoint(page, 'item'), [MOD]);
    await step('ctrl+drag col header customer → item');
    await click(page, await cellPoint(page, 3, 'qty'));
    await drag(page, await cellPoint(page, 3, 'qty'), await cellPoint(page, 6, 'discount'));
    await step('drag r3 qty → r6 discount');
    await click(page, await cellPoint(page, 4, 'price'), [MOD]);
    await step('ctrl+click inside selection r4 price');
    await drag(page, await cellPoint(page, 5, 'qty'), await cellPoint(page, 7, 'price'), [MOD]);
    await step('ctrl+drag from inside selection r5 qty → r7 price');
    await click(page, await cellPoint(page, 2, 'orderNo'), [MOD]);
    await step('ctrl+click pinned left r2 orderNo');
    await click(page, await cellPoint(page, 2, 'memo'), [MOD]);
    await step('ctrl+click pinned right r2 memo');
    await page.mouse.dblclick((await cellPoint(page, 9, 'item')).x, (await cellPoint(page, 9, 'item')).y);
    await step('dblclick r9 item (編集開始)');
    await press(page, 'Escape');
    await step('Escape (編集やめ)');
    await withMods(page, [MOD], async () => {
      const p = await cellPoint(page, 10, 'customer');
      await page.mouse.dblclick(p.x, p.y);
    });
    await step('ctrl+dblclick r10 customer');
    await press(page, 'Escape');
    await step('Escape');
  },
  // キーボード
  async keyboard(page, step) {
    await click(page, await cellPoint(page, 4, 'qty'));
    await step('click r4 qty');
    await press(page, 'Shift+ArrowDown');
    await press(page, 'Shift+ArrowRight');
    await step('shift+down, shift+right');
    await press(page, 'Control+Shift+ArrowDown');
    await step('ctrl+shift+down');
    await press(page, 'Shift+PageUp');
    await step('shift+pageup');
    await press(page, 'Escape');
    await step('Escape');
    await press(page, 'Control+Home');
    await page.waitForTimeout(200);
    await step('ctrl+home after escape');
    await click(page, await cellPoint(page, 4, 'qty'));
    await press(page, 'Control+a');
    await step('ctrl+a');
    await press(page, 'Escape');
    await step('Escape after ctrl+a');
    await press(page, 'Tab');
    await press(page, 'Shift+Tab');
    await step('tab, shift+tab');
    await press(page, 'Shift+Space');
    await step('shift+space');
    await press(page, 'Control+Space');
    await step('ctrl+space');
    await press(page, 'Control+ArrowRight');
    await step('ctrl+right');
    await press(page, 'Control+Home');
    await step('ctrl+home');
  },
  // コピー・切り取り・貼り付け・Delete
  async clipboard(page, step) {
    await drag(page, await cellPoint(page, 1, 'qty'), await cellPoint(page, 3, 'discount'));
    await setClip(page, '<sentinel>');
    await press(page, 'Control+c');
    await page.waitForTimeout(100);
    await step('copy r1-3 qty..discount :: ' + JSON.stringify(await readClip(page)));
    await click(page, await cellPoint(page, 10, 'qty'));
    await press(page, 'Control+v');
    await page.waitForTimeout(150);
    await step('paste at r10 qty');
    await press(page, 'Control+z');
    await step('undo');
    await press(page, 'Control+y');
    await step('redo');
    await drag(page, await cellPoint(page, 5, 'customer'), await cellPoint(page, 6, 'item'));
    await setClip(page, '<sentinel>');
    await press(page, 'Control+x');
    await page.waitForTimeout(100);
    await step('cut r5-6 customer..item :: ' + JSON.stringify(await readClip(page)));
    await click(page, await cellPoint(page, 12, 'customer'));
    await press(page, 'Control+v');
    await page.waitForTimeout(150);
    await step('paste cut at r12 customer');
    await click(page, await cellPoint(page, 2, 'rep'));
    await setClip(page, '<sentinel>');
    await press(page, 'Control+c');
    await page.waitForTimeout(100);
    await step('copy single r2 rep :: ' + JSON.stringify(await readClip(page)));
    await drag(page, await cellPoint(page, 7, 'rep'), await cellPoint(page, 9, 'rep'));
    await press(page, 'Control+v');
    await page.waitForTimeout(150);
    await step('paste single into r7-9 rep');
    await drag(page, await cellPoint(page, 7, 'rep'), await cellPoint(page, 9, 'qty'));
    await press(page, 'Delete');
    await step('Delete r7-9 rep..qty');
    await press(page, 'Control+z');
    await step('undo delete');
    // Ctrl+クリックの後のコピーと Delete
    await click(page, await cellPoint(page, 1, 'qty'));
    await click(page, await cellPoint(page, 3, 'price'), [MOD]);
    await setClip(page, '<sentinel>');
    await press(page, 'Control+c');
    await page.waitForTimeout(100);
    await step('click r1 qty, ctrl+click r3 price, copy :: ' + JSON.stringify(await readClip(page)));
    await press(page, 'Delete');
    await step('Delete after ctrl+click');
    await press(page, 'Control+z');
    await step('undo');
    await click(page, await cellPoint(page, 2, 'qty'));
    await drag(page, await cellPoint(page, 2, 'qty'), await cellPoint(page, 3, 'qty'), [MOD]);
    await press(page, 'Backspace');
    await step('ctrl+drag r2-3 qty, Backspace');
    // 外部のテキストを貼る(複数セル)
    await click(page, await cellPoint(page, 13, 'qty'));
    await setClip(page, '5\t6\n7\t8');
    await press(page, 'Control+v');
    await page.waitForTimeout(150);
    await step('paste 2x2 text at r13 qty');
    await drag(page, await cellPoint(page, 13, 'qty'), await cellPoint(page, 14, 'price'), [MOD]);
    await setClip(page, '9');
    await press(page, 'Control+v');
    await page.waitForTimeout(150);
    await step('ctrl+drag r13-14 qty..price, paste 9');
  },
  async fill(page, step) {
    await drag(page, await cellPoint(page, 2, 'qty'), await cellPoint(page, 3, 'qty'));
    await step('select r2-3 qty');
    const h = await page.evaluate(() => {
      const el = document.querySelector('[class*="ssg-fill-handle"]');
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    });
    if (h) {
      const to = await cellPoint(page, 7, 'qty');
      await drag(page, h, { x: h.x, y: to.y });
      await page.waitForTimeout(150);
    }
    await step('fill to r7 :: handle=' + !!h);
    await press(page, 'Control+z');
    await step('undo fill');
    await drag(page, await cellPoint(page, 2, 'qty'), await cellPoint(page, 3, 'qty'), [MOD]);
    await step('ctrl+drag r2-3 qty');
    const h2 = await page.evaluate(() => {
      const el = document.querySelector('[class*="ssg-fill-handle"]');
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    });
    if (h2) {
      const to = await cellPoint(page, 6, 'qty');
      await drag(page, h2, { x: h2.x, y: to.y }, [MOD]);
      await page.waitForTimeout(150);
    }
    await step('ctrl+fill to r6 :: handle=' + !!h2);
  },
  async contextmenu(page, step) {
    await drag(page, await cellPoint(page, 2, 'qty'), await cellPoint(page, 4, 'price'));
    await click(page, await cellPoint(page, 3, 'qty'), [], { button: 'right' });
    await page.waitForTimeout(200);
    await step('right-click inside selection');
    const item = page.getByRole('menuitem', { name: '内容を消す' });
    if (await item.count()) await item.click();
    await page.waitForTimeout(150);
    await step('内容を消す');
    await press(page, 'Control+z');
    await step('undo');
    await click(page, await cellPoint(page, 9, 'item'), [], { button: 'right' });
    await page.waitForTimeout(200);
    await step('right-click outside selection');
    await press(page, 'Escape');
    await step('Escape menu');
    await click(page, await cellPoint(page, 9, 'item'), [MOD], { button: 'right' });
    await page.waitForTimeout(200);
    await step('ctrl+right-click r9 item');
    await press(page, 'Escape');
    await click(page, await rowHeaderPoint(page, 5), [], { button: 'right' });
    await page.waitForTimeout(200);
    await step('right-click row header r5');
    const del = page.getByRole('menuitem', { name: '行を削除' });
    if (await del.count()) await del.click();
    await page.waitForTimeout(150);
    await step('行を削除');
    await press(page, 'Control+z');
    await step('undo delete row');
    await press(page, 'Shift+F10');
    await page.waitForTimeout(200);
    await step('shift+F10');
    await press(page, 'Escape');
  },
  async find(page, step) {
    await drag(page, await cellPoint(page, 1, 'customer'), await cellPoint(page, 6, 'item'));
    await step('select r1-6 customer..item');
    await press(page, 'Control+h');
    await page.waitForTimeout(250);
    await step('ctrl+h');
    await page.keyboard.type('株式会社');
    await page.waitForTimeout(400);
    await step('type 株式会社');
    const scope = page.getByRole('checkbox', { name: /選んだ範囲/ });
    if (await scope.count()) await scope.check();
    await page.waitForTimeout(300);
    await step('選んだ範囲だけ :: ' + (await scope.count()));
    const rep = page.getByRole('textbox', { name: /置換後/ });
    if (await rep.count()) await rep.fill('(株)');
    const all = page.getByRole('button', { name: /すべて置換/ });
    if (await all.count()) await all.click();
    await page.waitForTimeout(600);
    await step('すべて置換');
    await press(page, 'Escape');
    await step('Escape find');
  },
  async exportsel(page, step) {
    await drag(page, await cellPoint(page, 2, 'customer'), await cellPoint(page, 4, 'qty'));
    await page.getByTestId('export-sel').click();
    await step('export selection');
    await click(page, await cellPoint(page, 2, 'customer'));
    await click(page, await cellPoint(page, 6, 'qty'), [MOD]);
    await page.getByTestId('export-sel').click();
    await step('ctrl+click then export selection');
  },
  async sortfilter(page, step) {
    await drag(page, await cellPoint(page, 2, 'qty'), await cellPoint(page, 4, 'price'));
    await step('select r2-4 qty..price');
    await click(page, await colHeaderPoint(page, 'qty'), ['Shift']);
    await page.waitForTimeout(300);
    await step('shift+click header qty (並べ替え)');
    await click(page, await colHeaderPoint(page, 'qty'), ['Shift']);
    await page.waitForTimeout(300);
    await step('shift+click header qty 2 回目');
    await click(page, await colHeaderPoint(page, 'qty'), [MOD, 'Shift']);
    await page.waitForTimeout(300);
    await step('ctrl+shift+click header qty');
    await page.evaluate(() => window.__grid.applyState({ filters: { globalText: '至急' } }));
    await page.waitForTimeout(400);
    await step('global filter 至急');
    await page.evaluate(() => window.__grid.applyState({ filters: { globalText: '' }, sort: [] }));
    await page.waitForTimeout(400);
    await step('clear');
  },
  async handleapi(page, step) {
    await page.evaluate(() => window.__grid.selectRange({ start: { row: 2, col: 2 }, end: { row: 5, col: 4 } }));
    await step('selectRange');
    await page.evaluate(() => window.__grid.selectCell(7, 3));
    await step('selectCell');
    await page.evaluate(() => window.__grid.clearSelection());
    await step('clearSelection');
    await page.evaluate(() => window.__grid.setActiveCell({ row: 3, col: 5 }));
    await step('setActiveCell');
  },
};

const modeScenarios = {
  page: {
    async pager(page, step) {
      await click(page, await cellPoint(page, 2, 'qty'));
      await click(page, await cellPoint(page, 5, 'price'), ['Shift']);
      await step('page: click + shift-click');
      await click(page, await cellPoint(page, 8, 'item'), [MOD]);
      await step('page: ctrl+click');
      await page.evaluate(() => window.__grid.setPage(1));
      await page.waitForTimeout(300);
      await step('page: setPage(1)');
      const firstIdx = await page.evaluate(() => Number(document.querySelector('[data-pane="center"].ssg-body-row')?.getAttribute('data-row-index')));
      await click(page, await cellPoint(page, firstIdx + 2, 'qty'));
      await click(page, await cellPoint(page, firstIdx + 4, 'price'), [MOD]);
      await step('page2: click + ctrl+click :: firstIdx=' + firstIdx);
      await press(page, 'Shift+ArrowDown');
      await step('page2: click + shift+down');
      const next = page.getByRole('button', { name: 'ページ 3' });
      if (await next.count()) await next.click();
      await page.waitForTimeout(300);
      await step('page: ページ 3');
    },
  },
  excel: {
    async excel(page, step) {
      await drag(page, await cellPoint(page, 2, 'qty'), await cellPoint(page, 5, 'discount'));
      await page.keyboard.type('7');
      await page.waitForTimeout(100);
      await press(page, 'Control+Enter');
      await page.waitForTimeout(150);
      await step('excel: type 7, ctrl+enter');
      await press(page, 'Control+z');
      await step('excel: undo');
      await drag(page, await cellPoint(page, 2, 'qty'), await cellPoint(page, 5, 'qty'));
      await press(page, 'Control+d');
      await step('excel: ctrl+d');
      await press(page, 'Control+z');
      await click(page, await cellPoint(page, 2, 'qty'));
      await click(page, await cellPoint(page, 5, 'price'), [MOD]);
      await press(page, 'Control+d');
      await step('excel: click + ctrl+click + ctrl+d');
      await press(page, 'Shift+Space');
      await step('excel: shift+space');
      await press(page, 'Control+Space');
      await step('excel: ctrl+space');
      await press(page, 'Escape');
      await click(page, await cellPoint(page, 2, 'qty'));
      await press(page, 'Control+;');
      await step('excel: ctrl+;');
    },
  },
  groups: {
    async groups(page, step) {
      await click(page, await groupHeaderPoint(page, 'money'));
      await step('groups: click group money');
      await click(page, await groupHeaderPoint(page, 'who'), [MOD]);
      await step('groups: ctrl+click group who');
      await click(page, await groupHeaderPoint(page, 'who'), ['Shift']);
      await step('groups: shift+click group who');
      await click(page, await cellPoint(page, 3, 'qty'));
      await click(page, await colHeaderPoint(page, 'price'), [MOD]);
      await step('groups: ctrl+click header price');
    },
  },
  rowsel: {
    async rowsel(page, step) {
      await click(page, await rowHeaderPoint(page, 2));
      await step('rowsel: click row header r2');
      await click(page, await rowHeaderPoint(page, 5), [MOD]);
      await step('rowsel: ctrl+click row header r5');
      await click(page, await rowHeaderPoint(page, 8), ['Shift']);
      await step('rowsel: shift+click row header r8');
      await click(page, await cellPoint(page, 3, 'qty'));
      await click(page, await cellPoint(page, 6, 'price'), [MOD]);
      await step('rowsel: click + ctrl+click cells');
    },
  },
};

(async () => {
  const browser = await chromium.launch();
  const results = {};
  const todo = [];
  const modeArg = (process.argv.find((a) => a.startsWith('--mode=')) || '--mode=default').slice(7);
  for (const [name, fn] of Object.entries(scenarios)) todo.push({ name, mode: modeArg, fn });
  for (const [mode, s] of Object.entries(modeScenarios)) for (const [name, fn] of Object.entries(s)) todo.push({ name, mode, fn });
  for (const { name, mode, fn } of todo) {
    if (FILTER && FILTER !== '-' && !FILTER.split(',').includes(name)) continue;
    const ctxOpts = { viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, reducedMotion: MOTION ? 'no-preference' : 'reduce' };
    if (MAC) {
      ctxOpts.userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
    }
    const context = await browser.newContext(ctxOpts);
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
    if (MAC) {
      await context.addInitScript(() => {
        Object.defineProperty(navigator, 'platform', { get: () => 'MacIntel' });
        Object.defineProperty(navigator, 'userAgentData', { get: () => ({ platform: 'macOS', mobile: false, brands: [] }) });
      });
    }
    const page = await context.newPage();
    const consoleMsgs = [];
    page.on('console', (m) => {
      if (['debug'].includes(m.type())) return;
      const t = m.text();
      if (t.includes('React DevTools')) return;
      consoleMsgs.push(`${m.type()}: ${t}`);
    });
    page.on('pageerror', (e) => consoleMsgs.push(`pageerror: ${e.message}`));
    await page.goto(`${BASE}/?mode=${mode}`);
    await page.waitForSelector('[role="gridcell"]');
    await page.waitForTimeout(600);
    await page.evaluate(() => window.__log.splice(0));
    const steps = [];
    let i = 0;
    const step = async (label) => {
      const s = await snap(page, label);
      s.console = consoleMsgs.splice(0);
      steps.push(s);
      if (SHOTS) await page.screenshot({ path: `${OUT.replace(/\.json$/, '')}-${name}-${String(i).padStart(2, '0')}.png` });
      i++;
    };
    try {
      await fn(page, step);
    } catch (e) {
      steps.push({ label: 'ERROR', error: String(e && e.stack || e), console: consoleMsgs.splice(0) });
    }
    results[`${mode === modeArg ? 'default' : mode}/${name}`] = steps;
    await context.close();
  }
  await browser.close();
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  console.log('wrote', OUT, Object.keys(results).length, 'scenarios');
})();
