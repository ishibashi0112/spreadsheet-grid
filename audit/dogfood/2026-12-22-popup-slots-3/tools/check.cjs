// 実アプリでの確かめ(列の自前のフィルター画面): 3 本のアプリを開き、描いたフィルター画面がライト / ダークで見た目と動きを保つかを見る。
//   使い方: node check.cjs S1=http://localhost:5301 S2=http://localhost:5302 S3=http://localhost:5303
const { chromium } = require('playwright');
const OUT = process.env.SHOTS ?? '/tmp/df3/shots';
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
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const helpers = (p) => ({
  panel: () =>
    p.evaluate(() => {
      const el = document.querySelector('.ssg-filter-popover');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
        scrollX: el.scrollWidth > el.clientWidth + 1,
        width: Math.round(r.width),
        focusInside: el.contains(document.activeElement),
        focus: document.activeElement?.tagName,
        app: el.querySelector('[data-app-filter]')?.getAttribute('data-app-filter') ?? null,
        text: el.textContent,
      };
    }),
  field: (key) => p.locator(`[data-ssg-header-filter-key="${key}"]`).innerText(),
  inGrid: () => p.evaluate(() => document.activeElement !== document.body && document.activeElement?.closest('.ssg-root') !== null),
  state: () => p.evaluate(() => JSON.parse(document.querySelector('[data-app-state]').textContent || '{}')),
  calls: () => p.evaluate(() => Number(document.querySelector('[data-app-state]').dataset.calls)),
  contrast: (selector) =>
    p.evaluate((sel) => {
      const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
      const parse = (value) => {
        g.clearRect(0, 0, 1, 1);
        g.fillStyle = value;
        g.fillRect(0, 0, 1, 1);
        const d = g.getImageData(0, 0, 1, 1).data;
        return [d[0], d[1], d[2], d[3] / 255];
      };
      const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
      const lum = (c) => {
        const f = c.slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
      };
      const layers = [];
      const element = document.querySelector(sel);
      for (let e = element; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] === 1) break;
      }
      let bg = [255, 255, 255, 1];
      for (const layer of layers.reverse()) bg = over(layer, bg);
      const [a, b] = [lum(over(parse(getComputedStyle(element).color), bg)), lum(bg)].sort((x, y) => y - x);
      return Math.round(((a + 0.05) / (b + 0.05)) * 10) / 10;
    }, selector),
});

const openFilter = async (p, h, key, app) => {
  await p.locator(`[data-ssg-header-filter-key="${key}"] button`).first().click();
  return until(h.panel, (v) => v !== null && v.app === app && v.focusInside);
};
const frame = (tag, name, v) => ok(`${tag} ${name}: 開いて画面に収まり、横にはみ出さず、フォーカスが中へ`, v && v.inside && !v.scrollX && v.focusInside, v && { width: v.width, focus: v.focus });

const APPS = {
  async S1(p, h, tag) {
    const { state, panel, field, inGrid, calls } = h;
    let v = await openFilter(p, h, 'status', 'status');
    frame(tag, '状態', v);
    ok(`${tag} 状態: 文字の明るさの比`, (await h.contrast('[data-app-filter="status"] strong')) >= 4.5, await h.contrast('[data-app-filter="status"] strong'));
    const before = await calls();
    await p.locator('[data-app-chip="open"]').click();
    let s = await until(state, (x) => x.shown === 100);
    ok(`${tag} 状態: 押すとすぐ効く(通知 1 回)`, s.shown === 100 && (await calls()) - before === 1, { s, calls: (await calls()) - before });
    await p.locator('[data-app-chip="hold"]').click();
    s = await until(state, (x) => x.shown === 200);
    ok(`${tag} 状態: 2 つ目も足せ、画面は開いたまま`, s.shown === 200 && (await panel()) !== null, s);
    ok(`${tag} 状態: 見出しの欄は自分の名前の文字`, (await field('status')).includes('受付・保留'), await field('status'));
    await p.screenshot({ path: `${OUT}/${tag}-1-status.png` });
    await p.keyboard.press('Escape');
    ok(`${tag} 状態: Escape で閉じてグリッドへ戻る`, (await until(panel, (x) => x === null)) === null && (await until(inGrid, Boolean)));

    v = await openFilter(p, h, 'price', 'price');
    frame(tag, '単価', v);
    await p.locator('[data-app-slider="min"]').focus();
    for (let i = 0; i < 50; i += 1) await p.keyboard.press('ArrowRight');
    ok(`${tag} 単価: スライダーを動かす間フォーカスが残り、表は変わらない`, (await p.locator('[data-app-number="min"]').inputValue()) === '500' && (await state()).shown === 200, await p.locator('[data-app-number="min"]').inputValue());
    const box = await p.locator('[data-app-slider="max"]').boundingBox();
    await p.mouse.move(box.x + box.width - 8, box.y + box.height / 2);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width * 0.8, box.y + 200, { steps: 8 });
    await p.mouse.move(box.x + box.width * 0.8, box.y - 100, { steps: 8 });
    await p.mouse.up();
    const max = Number(await p.locator('[data-app-number="max"]').inputValue());
    ok(`${tag} 単価: マウスで画面の外まで引いて離しても閉じない`, (await panel())?.app === 'price' && max > 700 && max < 900, max);
    await p.screenshot({ path: `${OUT}/${tag}-2-price.png` });
    await p.locator('[data-app-number="max"]').focus();
    await p.keyboard.press('Enter');
    s = await until(state, (x) => x.shown < 200);
    ok(`${tag} 単価: 入力欄の Enter で効く`, same(s.filters.price, { kind: 'custom', value: { min: 500, max } }) && (await panel()) !== null, s);
    await p.locator('.ssg-filter-popover').getByRole('button', { name: '適用' }).click();
    ok(`${tag} 単価: 「適用」で閉じる`, (await until(panel, (x) => x === null)) === null);

    v = await openFilter(p, h, 'customer', 'customer');
    frame(tag, '取引先', v);
    await p.keyboard.type('東雲');
    ok(`${tag} 取引先: 自分の検索欄で一覧が縮む(部品の状態が残る)`, (await p.locator('[data-app-check]').count()) === 1, await p.locator('[data-app-check]').count());
    await p.locator('[data-app-check="東雲フーズ"]').check();
    await p.locator('[data-app-search]').fill('');
    await p.locator('[data-app-check="青葉商事"]').check();
    ok(`${tag} 取引先: 打ちかけの件数`, (await p.locator('[data-app-picked]').innerText()) === '2 件' && (await p.locator('[data-app-search]').inputValue()) === '');
    await p.screenshot({ path: `${OUT}/${tag}-3-customer.png` });
    await p.locator('[data-app-apply]').click();
    s = await until(state, (x) => x.filters?.customer !== undefined);
    ok(`${tag} 取引先: 自分の「適用」で効いて閉じる`, same(s.filters.customer.value, ['東雲フーズ', '青葉商事']) && (await panel()) === null, s);

    // 見え方を保存して読み直す
    await p.locator('[data-app-save]').click();
    const saved = await state();
    await p.reload();
    await p.waitForSelector('.ssg-body-cell');
    const restored = await until(state, (x) => x.shown !== undefined);
    ok(`${tag} 保存: 読み直しても同じ条件と件数`, restored.shown === saved.shown && same(restored.filters, saved.filters), { saved, restored });
    v = await openFilter(p, h, 'price', 'price');
    ok(`${tag} 保存: 画面は効いている値から始まる`, (await p.locator('[data-app-number="min"]').inputValue()) === '500');
    await p.mouse.click(1200, 780);
    ok(`${tag} 単価: 外側を押すと閉じる`, (await until(panel, (x) => x === null)) === null);

    // 行のセルを直しても、効いている条件のまま
    const first = p.locator('.ssg-body-cell[data-ssg-col-key="price"]').first();
    await first.click();
    await p.keyboard.type('1');
    await p.keyboard.press('Enter');
    s = await until(async () => p.evaluate(() => document.querySelectorAll('.ssg-body-row[data-row-index]').length), (n) => n > 0);
    ok(`${tag} 編集: 絞り込んだまま値を直せる`, s > 0, s);
    await p.evaluate(() => localStorage.clear());
  },
  async S2(p, h, tag) {
    const { state, panel, field, calls } = h;
    let v = await openFilter(p, h, 'machine', 'machine');
    frame(tag, '機械', v);
    await until(() => p.locator('[data-app-check]').count(), (n) => n === 5);
    ok(`${tag} 機械: 文字の明るさの比`, (await h.contrast('[data-app-filter="machine"] strong')) >= 4.5, await h.contrast('[data-app-filter="machine"] strong'));
    await p.locator('[data-app-check="旋盤 A"]').focus();
    await p.keyboard.press('Space');
    await p.keyboard.press('Tab');
    await p.keyboard.press('Space');
    ok(`${tag} 機械: キーだけで 2 つ選べる(フォーカスが外れない)`, (await p.locator('[data-app-picked]').innerText()) === '2 件' && (await p.locator('[data-app-check]:checked').count()) === 2 && (await calls()) === 0, await p.locator('[data-app-picked]').innerText());
    await p.screenshot({ path: `${OUT}/${tag}-1-machine.png` });
    await p.locator('[data-app-apply]').click();
    let s = await until(state, (x) => x.shown !== undefined);
    ok(`${tag} 機械: 「適用」で効いて閉じる(通知 1 回)`, s.shown === 120 && (await panel()) === null && (await calls()) === 1, s);
    ok(`${tag} 機械: 見出しの欄の文字`, (await field('machine')).includes('旋盤 A・'), await field('machine'));

    v = await openFilter(p, h, 'hours', 'hours');
    frame(tag, '稼働時間', v);
    await p.locator('[data-app-slider]').focus();
    for (let i = 0; i < 10; i += 1) await p.keyboard.press('ArrowRight');
    s = await until(state, (x) => x.filters?.hours?.value === 100);
    ok(`${tag} 稼働時間: 続けて動かしてもスライダーが作り直されない`, s.filters.hours?.value === 100 && (await p.evaluate(() => document.activeElement?.hasAttribute('data-app-slider'))) && (await p.locator('[data-app-hours]').innerText()) === '100 時間以上', s);
    await p.screenshot({ path: `${OUT}/${tag}-2-hours.png` });
    for (let i = 0; i < 10; i += 1) await p.keyboard.press('ArrowLeft');
    s = await until(state, (x) => x.filters?.hours === undefined);
    ok(`${tag} 稼働時間: 0 に戻すと条件が外れる`, s.shown === 120 && s.filters.hours === undefined, s);
    await p.keyboard.press('Escape');

    v = await openFilter(p, h, 'stars', 'stars');
    frame(tag, '評価', v);
    await p.locator('[data-app-star="4"]').click();
    s = await until(state, (x) => x.filters?.stars !== undefined);
    ok(`${tag} 評価: 星 4 以上`, s.filters.stars.value === 4 && (await p.locator('[data-app-star][aria-pressed="true"]').count()) === 4, s);
    await p.screenshot({ path: `${OUT}/${tag}-3-stars.png` });
    await p.locator('[data-app-star="4"]').click();
    await until(state, (x) => x.filters?.stars === undefined);
    await p.keyboard.press('Escape');

    v = await openFilter(p, h, 'day', 'day');
    frame(tag, '点検日', v);
    await p.locator('[data-app-from]').fill('2026-03-01');
    await p.locator('[data-app-to]').fill('2026-06-30');
    await p.screenshot({ path: `${OUT}/${tag}-4-day.png` });
    await p.locator('[data-app-apply]').click();
    s = await until(state, (x) => x.filters?.day !== undefined);
    ok(`${tag} 点検日: form の送信で効いて閉じる`, same(s.filters.day.value, { from: '2026-03-01', to: '2026-06-30' }) && (await until(panel, (x) => x === null)) === null, s);
    ok(`${tag} 点検日: 見出しの欄の文字`, (await field('day')).includes('2026-03-01'), await field('day'));
    v = await openFilter(p, h, 'machine', 'machine');
    await p.locator('[data-app-clear]').click();
    s = await until(state, (x) => x.filters?.machine === undefined);
    ok(`${tag} 機械: 「クリア」はこの列だけ外す`, s.filters.machine === undefined && s.filters.day !== undefined, s);
  },
  async S3(p, h, tag) {
    const { panel, field } = h;
    const last = () => p.evaluate(() => window.__queries.at(-1));
    await p.evaluate(() => { window.__failOwners = 1; });
    let v = await openFilter(p, h, 'owner', 'owner');
    ok(`${tag} Owner: 取得の失敗を描ける`, v?.text.includes('Could not load'), v);
    await p.screenshot({ path: `${OUT}/${tag}-1-owner-error.png` });
    await p.locator('[data-app-retry]').click();
    const input = p.locator('.ssg-filter-popover input:not([type="hidden"])').first();
    await input.waitFor();
    await sleep(100);
    v = await panel();
    frame(tag, 'Owner(取り直した後)', v);
    await input.click();
    await p.keyboard.type('da');
    await until(() => p.locator('[role="option"]:visible').count(), (n) => n === 1);
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter');
    await p.keyboard.type('fay');
    await p.locator('[role="option"]:visible', { hasText: 'Fay' }).click();
    ok(`${tag} Owner: 一覧の Enter は候補を選ぶだけで、条件はまだ`, same(await last(), {}) && (await panel())?.text.includes('Dana'), await last());
    await p.screenshot({ path: `${OUT}/${tag}-2-owner.png` });
    await p.keyboard.press('Escape');
    await until(() => p.locator('[role="option"]:visible').count(), (n) => n === 0);
    ok(`${tag} Owner: 一覧を開いたままの Escape は一覧だけを閉じ、打ちかけは残る`, (await panel())?.text.includes('Fay') === true, await panel());
    await p.locator('.ssg-filter-popover').getByRole('button', { name: 'Apply' }).click();
    let q = await until(last, (x) => x.owner !== undefined);
    ok(`${tag} Owner: 「Apply」でサーバーの query に値がそのまま入る`, same(q.owner, { kind: 'custom', value: ['Dana', 'Fay'] }) && (await until(panel, (x) => x === null)) === null, q);
    ok(`${tag} Owner: 見出しの欄の文字`, (await field('owner')).includes('Dana, Fay'), await field('owner'));

    v = await openFilter(p, h, 'hours', 'hours');
    frame(tag, 'Hours', v);
    ok(`${tag} Hours: 文字の明るさの比`, (await h.contrast('[data-app-filter="hours"] p')) >= 4.5, await h.contrast('[data-app-filter="hours"] p'));
    const thumb = await p.locator('.ssg-filter-popover [role="slider"]').first().boundingBox();
    const sent = await p.evaluate(() => window.__queries.length);
    await p.mouse.move(thumb.x + thumb.width / 2, thumb.y + thumb.height / 2);
    await p.mouse.down();
    await p.mouse.move(thumb.x + 110, thumb.y + 120, { steps: 10 });
    await p.mouse.up();
    q = await until(last, (x) => x.hours !== undefined);
    await sleep(200);
    const now = await p.evaluate(() => window.__queries.length);
    ok(`${tag} Hours: Mantine のスライダーを画面の外まで引けて、離したとき 1 回だけ効く`, q.hours?.value[0] > 20 && (await panel()) !== null && now - sent <= 2, { q, sent: now - sent });
    await p.screenshot({ path: `${OUT}/${tag}-3-hours.png` });
    await p.keyboard.press('Escape');
    ok(`${tag} Hours: Escape で閉じる`, (await until(panel, (x) => x === null)) === null);

    v = await openFilter(p, h, 'opened', 'opened');
    frame(tag, 'Opened', v);
    await p.locator('.ssg-filter-popover button').first().click();
    const calendar = p.locator('.mantine-Popover-dropdown, [data-dates-dropdown]').last();
    await calendar.waitFor();
    await sleep(250);
    ok(`${tag} Opened: カレンダーは body の下で、画面より前に出る`, await p.evaluate(() => {
      const day = [...document.querySelectorAll('.mantine-DatePickerInput-day')].find((b) => b.textContent === '3' && !b.closest('.ssg-filter-popover'));
      const r = day?.getBoundingClientRect();
      return day !== undefined && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === day;
    }));
    await p.screenshot({ path: `${OUT}/${tag}-4-opened.png` });
    await p.locator('.mantine-DatePickerInput-day', { hasText: /^3$/ }).first().click();
    ok(`${tag} Opened: 1 つ目の日を押しても閉じない`, (await panel())?.app === 'opened');
    await p.locator('.mantine-DatePickerInput-day', { hasText: /^20$/ }).first().click();
    q = await until(last, (x) => x.opened !== undefined);
    ok(`${tag} Opened: 2 つ目の日で効く`, same(q.opened?.value, ['2026-03-03', '2026-03-20']) && (await panel())?.app === 'opened', q);
    await p.locator('[data-app-close]').click();
    ok(`${tag} Opened: 自分の「Close」で閉じる`, (await until(panel, (x) => x === null)) === null);
    ok(`${tag} 3 つの条件が 1 つの query に`, same(Object.keys(await last()).sort(), ['hours', 'opened', 'owner']), await last());
  },
};

async function run(browser, label, url) {
  for (const dark of [false, true]) {
    const tag = `${label}-${dark ? 'dark' : 'light'}`;
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    p.setDefaultTimeout(8000);
    const logs = [];
    p.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text().slice(0, 300)}`);
    });
    p.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
    await p.goto(url + (dark ? '?dark=1' : ''));
    await p.waitForSelector('.ssg-body-cell');
    await sleep(500);
    try {
      await APPS[label](p, helpers(p), tag);
    } catch (error) {
      ok(`${tag} 台本が最後まで動く`, false, String(error));
      await p.screenshot({ path: `${OUT}/${tag}-error.png` });
    }
    ok(`${tag} コンソールのエラー・警告なし`, logs.length === 0, logs);
    await p.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  await Promise.all(
    process.argv.slice(2).map((arg) => {
      const i = arg.indexOf('=');
      return run(browser, arg.slice(0, i), arg.slice(i + 1) + '/');
    }),
  );
  await browser.close();
  console.log(`\n${total - fails}/${total} passed; ${fails} failed`);
})();