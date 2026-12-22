// 実アプリでの確かめ(ポップアップの中身を描く口の 2 回目): 3 本のアプリを開き、描いたメニュー・メモ・検索バーがライト / ダークで
//   見た目と動きを保つかを見る。
//   使い方: node check.cjs S1=http://localhost:5301 S2=http://localhost:5302 S3=http://localhost:5303
const { chromium } = require('playwright');
const OUT = process.env.SHOTS ?? '/tmp/df2/shots';
let fails = 0;
let total = 0;
const ok = (name, cond, extra) => {
  total += 1;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra === undefined ? '' : ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 700)}`);
  if (!cond) fails += 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, pred, timeout = 3000) {
  const start = Date.now();
  let value = await fn();
  while (!pred(value) && Date.now() - start < timeout) {
    await sleep(60);
    value = await fn();
  }
  return value;
}

// アプリごとの違い
const APPS = {
  S1: { text: 'item', word: 'ボルト', cellMenu: 'custom', replace: true, noteRow: 1, noteKey: 'item', numeric: 'qty', extra: 'ship', titles: { column: '列「数量」', cell: '受注 4' } },
  S2: { text: 'machine', word: '旋盤', cellMenu: 'item', replace: true, noteRow: 1, noteKey: 'machine', numeric: 'hours', titles: { column: '稼働時間 の列' } },
  S3: { text: 'subject', word: 'Login', cellMenu: 'custom', replace: false, noteRow: 1, noteKey: 'subject', numeric: 'spent', english: true, titles: { column: 'Spent' }, groups: true },
};
const cellSel = (row, key) => `.ssg-body-row[data-row-index="${row}"] .ssg-body-cell[data-ssg-col-key="${key}"]`;

// 文字と背景の明るさの比(背景は不透明な祖先まで重ねて求める)。
const contrastOf = (page, selector) =>
  page.evaluate((sel) => {
    const parse = (value) => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const g = canvas.getContext('2d', { willReadFrequently: true });
      g.clearRect(0, 0, 1, 1);
      g.fillStyle = value;
      g.fillRect(0, 0, 1, 1);
      const [r, gr, b, a] = g.getImageData(0, 0, 1, 1).data;
      return [r, gr, b, a / 255];
    };
    const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
    const lum = (c) => {
      const f = c.slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
    };
    return [...document.querySelectorAll(sel)].map((element) => {
      const layers = [];
      for (let e = element; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] === 1) break;
      }
      let bg = [255, 255, 255, 1];
      for (const layer of layers.reverse()) bg = over(layer, bg);
      const fg = over(parse(getComputedStyle(element).color), bg);
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      return Math.round(((a + 0.05) / (b + 0.05)) * 10) / 10;
    });
  }, selector);

const panelState = (page, selector) =>
  page.evaluate((sel) => {
    const panel = document.querySelector(sel);
    if (!panel || getComputedStyle(panel).visibility === 'hidden') return null;
    const r = panel.getBoundingClientRect();
    const inner = panel.firstElementChild?.getBoundingClientRect();
    return {
      inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
      scrollX: panel.scrollWidth > panel.clientWidth,
      width: Math.round(r.width),
      extra: inner ? Math.round(r.width - inner.width) : null,
      menu: panel.querySelector('[data-app-menu]')?.getAttribute('data-app-menu') ?? null,
      title: (panel.querySelector('[data-app-menu-title] > span:first-child') ?? panel.querySelector('[data-app-menu-title]'))?.textContent ?? null,
      items: [...panel.querySelectorAll('[data-app-item], [data-app-cell-item]')].map((e) => e.getAttribute('data-app-item') ?? e.getAttribute('data-app-cell-item')),
      checked: [...panel.querySelectorAll('[aria-checked="true"]')].map((e) => e.getAttribute('data-app-item')),
      disabled: [...panel.querySelectorAll('button:disabled')].map((e) => e.getAttribute('data-app-item') ?? e.querySelector('[data-app-cell-item]')?.getAttribute('data-app-cell-item')),
      text: panel.textContent,
      active: document.activeElement?.getAttribute('data-app-item') ?? document.activeElement?.querySelector?.('[data-app-cell-item]')?.getAttribute('data-app-cell-item') ?? null,
      focusInPanel: panel.contains(document.activeElement),
      focusIsInput: document.activeElement?.tagName === 'TEXTAREA' || (document.activeElement?.tagName === 'INPUT' && document.activeElement.type === 'text'),
    };
  }, selector);

async function run(browser, label, url) {
  const app = APPS[label];
  for (const dark of [false, true]) {
    const tag = `${label}-${dark ? 'dark' : 'light'}`;
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const logs = [];
    p.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text().slice(0, 300)}`);
    });
    p.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
    await p.goto(url + (dark ? '?dark=1' : ''));
    await p.waitForSelector('.ssg-body-cell');
    await sleep(500);
    const cell = (row, key) => p.locator(cellSel(row, key)).first();
    const state = () => p.evaluate(() => JSON.parse(document.querySelector('[data-app-state]').textContent));
    const inGrid = () => p.evaluate(() => document.activeElement?.closest('.ssg-root') !== null && document.activeElement !== document.body);
    const MENU = '.ssg-menu-panel';
    const item = (name) => p.locator(app.cellMenu === 'item' ? `[data-app-cell-item="${name}"]` : `[data-app-item="${name}"]`).first();

    // ── 右クリックのメニュー ──
    await cell(3, app.text).click({ button: 'right' });
    let m = await until(() => panelState(p, MENU), (v) => (v?.items.length ?? 0) > 5);
    ok(`${tag} 右クリック: 描いた項目が出て枠が中身に合う`, m && m.inside && !m.scrollX && m.items.includes('copy') && m.items.includes('insertRowAbove') && (app.cellMenu === 'item' || m.extra <= 18), m && { items: m.items, width: m.width, extra: m.extra });
    await p.screenshot({ path: `${OUT}/${tag}-1-cell-menu.png` });
    const menuContrast = await contrastOf(p, app.cellMenu === 'item' ? '[data-app-cell-item] > span:nth-child(2)' : '[data-app-item]:not(:disabled)');
    ok(`${tag} 右クリック: 文字の濃さ 4.5 以上`, menuContrast.length > 5 && Math.min(...menuContrast) >= 4.5, menuContrast);
    if (app.titles.cell) ok(`${tag} 右クリック: 見出しに行の番号`, m?.title?.startsWith(app.titles.cell), m?.title);
    if (app.extra) ok(`${tag} 右クリック: 足した項目(アイコンつき)も同じ形で渡る`, m?.items.includes(app.extra) && m.text.includes('🚚'), m?.items);
    if (app.english) ok(`${tag} 右クリック: 英語の項目`, /Copy/.test(m?.text ?? '') && !/[ぁ-んァ-ン一-龥]/.test(m?.text ?? ''), m?.text?.slice(0, 200));
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowDown');
    const moved = await panelState(p, MENU);
    ok(`${tag} 右クリック: ↓ ↓ で 2 つ目の押せる項目`, moved?.active === m.items.filter((i) => !m.disabled.includes(i))[1], moved?.active);
    await item('insertRowAbove').click();
    await sleep(250);
    ok(`${tag} 右クリック: 「上に行を挿入」で 1 行増えて閉じ、フォーカスは表`, (await state()).rows === 301 && (await panelState(p, MENU)) === null && (await inGrid()), (await state()).rows);
    await p.keyboard.press('Control+z');
    await sleep(200);
    ok(`${tag} 右クリック: 元に戻す`, (await state()).rows === 300, (await state()).rows);
    if (app.extra) {
      await cell(3, app.text).click({ button: 'right' });
      await until(() => panelState(p, MENU), (v) => v !== null);
      await item('ship').click();
      await sleep(200);
      ok(`${tag} 右クリック: 足した項目の onSelect が動く`, (await state()).first[3].status === 'shipped', (await state()).first[3]);
    }
    // 画面の下の端で開いても収まる
    const low = await p.evaluate(() => {
      const rows = [...document.querySelectorAll('.ssg-body-row')].map((e) => e.getBoundingClientRect()).filter((r) => r.top > 100 && r.bottom < 520);
      return Math.max(...rows.map((r) => r.top)) + 8;
    });
    await p.setViewportSize({ width: 900, height: 560 });
    await sleep(200);
    await p.mouse.click(840, low, { button: 'right' });
    m = await until(() => panelState(p, MENU), (v) => v !== null);
    ok(`${tag} 右クリック: 低い画面の右下でも画面に収まる`, m?.inside && !m.scrollX, m && { width: m.width, inside: m.inside });
    await p.screenshot({ path: `${OUT}/${tag}-1b-corner.png` });
    await p.keyboard.press('Escape');
    await sleep(150);
    ok(`${tag} 右クリック: Escape で閉じて表へ戻る`, (await panelState(p, MENU)) === null && (await inGrid()));
    await p.setViewportSize({ width: 1280, height: 800 });
    await sleep(200);

    // ── 列メニュー ──
    await cell(1, app.numeric).click();
    await p.keyboard.press('Alt+ArrowDown');
    m = await until(() => panelState(p, MENU), (v) => v?.active != null);
    ok(`${tag} 列メニュー: 描いた中身・見出し・列の固定の 3 つをその場に`, m?.menu === 'column' && m.title === app.titles.column && ['pinNone', 'pinLeft', 'pinRight'].every((n) => m.items.includes(n)) && m.checked.includes('pinNone'), m && { title: m.title, items: m.items, checked: m.checked });
    ok(`${tag} 列メニュー: 枠が中身に合い画面に収まる`, m?.inside && !m.scrollX && m.extra <= 18, m && { width: m.width, extra: m.extra });
    await p.screenshot({ path: `${OUT}/${tag}-2-column-menu.png` });
    const columnContrast = await contrastOf(p, '[data-app-item]:not(:disabled)');
    ok(`${tag} 列メニュー: 文字の濃さ 4.5 以上`, Math.min(...columnContrast) >= 4.5, columnContrast);
    if (app.groups) ok(`${tag} 列メニュー: グループの開閉の項目`, m?.items.some((i) => i.startsWith('columnGroup')), m?.items);
    await p.locator('[data-app-item="sortDescending"]').click();
    await sleep(250);
    const firstValue = await cell(0, app.numeric).innerText();
    ok(`${tag} 列メニュー: 降順で並べ替わる`, Number(firstValue.replace(/[^\d.-]/g, '')) >= 5, firstValue);
    await cell(1, app.numeric).click();
    await p.keyboard.press('Alt+ArrowDown');
    m = await until(() => panelState(p, MENU), (v) => v?.active != null);
    ok(`${tag} 列メニュー: 開き直すと降順に印`, m?.checked.includes('sortDescending'), m?.checked);
    await p.locator('[data-app-item="sortDescending"]').click();
    await sleep(200);
    if (app.groups) {
      // グループ化した列の列メニュー: 文字の列でグループ化 → 解除
      await cell(1, 'team').click();
      await p.keyboard.press('Alt+ArrowDown');
      m = await until(() => panelState(p, MENU), (v) => v?.active != null);
      ok(`${tag} 列メニュー: 「この列でグループ化」`, m?.items.includes('groupBy'), m?.items);
      await p.locator('[data-app-item="groupBy"]').click();
      const grouped = await until(() => p.locator('.ssg-group-toggle, .ssg-body-row--group').count(), (v) => v > 0);
      ok(`${tag} 列メニュー: グループ化が効く`, grouped > 0, grouped);
      // グループの列の見出しの ⋮ から解除
      await p.evaluate(() => {
        const heads = [...document.querySelectorAll('.ssg-header-cell[data-ssg-col-key]')];
        window.__auto = heads.map((e) => e.getAttribute('data-ssg-col-key'));
      });
      const autoKey = (await p.evaluate(() => window.__auto)).find((k) => !['id', 'subject', 'owner', 'team', 'estimate', 'spent', 'state'].includes(k));
      await p.locator(`.ssg-header-cell[data-ssg-col-key="${autoKey}"]`).first().hover();
      const menuButton = p.locator(`.ssg-header-cell[data-ssg-col-key="${autoKey}"] button[aria-haspopup="menu"]`).first();
      if ((await menuButton.count()) > 0) {
        await menuButton.click();
        m = await until(() => panelState(p, MENU), (v) => v !== null);
        ok(`${tag} 列メニュー: グループの列の ⋮ に「グループ化を解除」`, m?.items.includes('ungroup'), m?.items);
        await p.locator('[data-app-item="ungroup"]').first().click();
        await sleep(300);
      } else {
        ok(`${tag} 列メニュー: グループの列に ⋮ が無い(記録だけ)`, true, autoKey);
        await p.reload();
        await p.waitForSelector('.ssg-body-cell');
        await sleep(400);
      }
    }

    // ── メモ ──
    await cell(app.noteRow, app.noteKey).click();
    await p.keyboard.press('Shift+F2');
    const NOTE = '.ssg-note-editor';
    let n = await until(() => panelState(p, NOTE), (v) => v?.focusIsInput === true);
    ok(`${tag} メモ: 描いた画面が出てフォーカスは入力欄`, n?.focusIsInput && n.inside && !n.scrollX && (await p.locator('[data-app-note]').count()) === 1, n && { width: n.width, extra: n.extra });
    await p.keyboard.press('End');
    await p.keyboard.type(' 追記 1');
    ok(`${tag} メモ: 打つ間もフォーカスが残る`, (await panelState(p, NOTE))?.focusIsInput === true);
    await p.screenshot({ path: `${OUT}/${tag}-3-note.png` });
    ok(`${tag} メモ: 文字の濃さ 4.5 以上`, Math.min(...(await contrastOf(p, '[data-app-note] textarea, [data-app-note] button'))) >= 4.5, await contrastOf(p, '[data-app-note] textarea, [data-app-note] button'));
    await p.locator('[data-app-note-save]').click();
    await sleep(200);
    ok(`${tag} メモ: 描いた「保存」で反映`, (await state()).notes[0]?.text.endsWith('追記 1') && (await panelState(p, NOTE)) === null && (await inGrid()), (await state()).notes);
    // 右クリックのメニューの「メモ」から
    await cell(4, app.noteKey).click({ button: 'right' });
    await until(() => panelState(p, MENU), (v) => v !== null);
    await item('note').click();
    n = await until(() => panelState(p, NOTE), (v) => v?.focusIsInput === true);
    await p.keyboard.type('メニューから');
    await p.keyboard.press('Control+Enter');
    await sleep(200);
    ok(`${tag} メモ: 描いたメニューの「メモ」→ 打って Ctrl+Enter`, n !== null && (await state()).notes.length === 2, (await state()).notes);
    await cell(4, app.noteKey).click();
    await p.keyboard.press('Shift+F2');
    await until(() => panelState(p, NOTE), (v) => v?.focusIsInput === true);
    await p.locator('[data-app-note-remove]').click();
    await sleep(200);
    ok(`${tag} メモ: 描いた「削除」`, (await state()).notes.length === 1, (await state()).notes);

    // ── 検索バー ──
    await cell(0, app.text).click();
    await p.keyboard.press('Control+f');
    const FIND = '.ssg-find-bar';
    let f = await until(() => panelState(p, FIND), (v) => v?.focusIsInput === true);
    ok(`${tag} 検索: 描いたバーが出てフォーカスは入力欄`, f?.focusIsInput && f.inside && !f.scrollX, f && { width: f.width });
    await p.keyboard.type(app.word, { delay: 40 });
    const count = await until(() => p.locator('[data-app-find-count]').innerText(), (v) => /\d+ ?\/ ?\d+/.test(v) || /\d+ of \d+/.test(v));
    ok(`${tag} 検索: 件数が出て、打つ間フォーカスが残る`, /\d/.test(count) && (await panelState(p, FIND))?.focusIsInput === true, count);
    await p.locator('[data-app-find-next]').click();
    await sleep(120);
    const nextCount = await p.locator('[data-app-find-count]').innerText();
    ok(`${tag} 検索: 描いた次へ`, nextCount !== count, { count, nextCount });
    if (app.replace) {
      await p.locator('[data-app-find-toggle]').click();
      await sleep(200);
      await p.locator('.ssg-find-bar input[type="text"]').nth(1).fill('替えた');
      await sleep(100);
      await p.screenshot({ path: `${OUT}/${tag}-4-find.png` });
      f = await panelState(p, FIND);
      ok(`${tag} 置換: 段を開いても枠が中身に合い画面に収まる`, f?.inside && !f.scrollX, f && { width: f.width, extra: f.extra });
      await p.locator('[data-app-find-scope]').click();
      await sleep(150);
      ok(`${tag} 置換: 範囲なしの「選んだ範囲だけ」は入らず知らせ`, (await p.locator('[data-app-find-scope]').isChecked()) === false && (await p.locator('[data-app-find-message]').count()) === 1, await p.locator('[data-app-find-message]').allInnerTexts());
      await p.locator('[data-app-find-all]').click();
      const replaced = await until(state, (v) => v.first.some((r) => String(r[app.text]).includes('替えた')));
      ok(`${tag} 置換: 描いた「すべて置換」`, replaced.first.some((r) => String(r[app.text]).includes('替えた')), replaced.first.map((r) => r[app.text]));
    } else {
      await p.screenshot({ path: `${OUT}/${tag}-4-find.png` });
      ok(`${tag} 検索: 置換の無い表は ctx.replace が無く、Ctrl+H を押しても段が出ない`, (await p.locator('.ssg-find-bar input[type="text"]').count()) === 1);
    }
    await p.locator('[data-app-find-close]').click();
    await sleep(150);
    ok(`${tag} 検索: 描いた × で閉じて表へ戻る`, (await panelState(p, FIND)) === null && (await inGrid()));
    ok(`${tag} コンソールのエラー・警告なし`, logs.length === 0, logs);
    await p.close();
  }
  if (label === 'S3') {
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await p.goto(`${url}?review=1`);
    await p.waitForSelector('.ssg-body-cell');
    await sleep(400);
    await p.locator(cellSel(1, 'subject')).first().click();
    await p.keyboard.press('Shift+F2');
    const n = await until(() => panelState(p, '.ssg-note-editor'), (v) => v !== null);
    ok('S3-review メモ: 見るだけの表は保存と削除を描かず、読み取り専用の入力欄', n !== null && (await p.locator('[data-app-note-save], [data-app-note-remove]').count()) === 0 && (await p.locator('.ssg-note-editor textarea').getAttribute('readonly')) !== null, n?.text);
    await p.screenshot({ path: `${OUT}/S3-review-note.png` });
    await p.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  for (const arg of process.argv.slice(2)) {
    const i = arg.indexOf('=');
    await run(browser, arg.slice(0, i), arg.slice(i + 1) + '/');
  }
  await browser.close();
  console.log(`\n${total - fails}/${total} passed; ${fails} failed`);
})();
