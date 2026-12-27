// BOM のテンプレート(packages/bom/templates/react の正展開・逆展開・比較)の実ブラウザでの確かめ。数え方は packages/bom の単体テストの担当で、
//   ここでは、写したままの画面が使えるか(字下げ・開閉・段数・台数・行き来・検索・CSV・大きさ・ダーク・行の多い構成)を見ます。
//   ONLY=<部の名前,…> で、書いた部だけを回せます(部はどれも独立なので、分けて同時に回せます)。
import { BROWSER, OUT, check, open, summary, unexpectedPageErrors } from './pw.mjs';

const only = process.env.ONLY?.split(',');
const part = async (name, options, body) => {
  if (only && !only.includes(name)) return;
  const { page, close, pageErrors } = await open(options.scenario ?? 'fan', { path: 'bom/', viewport: { width: 1200, height: 760 }, ...options });
  try {
    await body(page);
    check(`${name}: エラーと警告が出ない`, unexpectedPageErrors(pageErrors).length === 0, unexpectedPageErrors(pageErrors));
  } catch (error) {
    check(`${name}: 最後まで進む`, false, String(error).slice(0, 400));
  } finally {
    await close();
  }
};
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 5000 }).then(() => true, () => false);
const cellOf = (key, column) => `.ssg-body-row[data-row-key="${key}"] [data-ssg-col-key="${column}"]`;
const textOf = (page, key, column) => page.evaluate((selector) => document.querySelector(selector)?.textContent ?? null, cellOf(key, column));
const press = async (page, name) => {
  const box = await page.evaluate((label) => {
    const found = [...document.querySelectorAll('.bom-bar button')].find((element) => element.textContent.trim() === label);
    const rect = found?.getBoundingClientRect();
    return rect && { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }, name);
  if (!box) throw new Error(`ボタンがありません: ${name}`);
  await page.mouse.click(box.x, box.y);
};
const pick = (page, value) =>
  page.evaluate((next) => {
    const select = document.querySelector('.bom-bar select');
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, next);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
const rowKeys = (page) => page.evaluate(() => [...new Set([...document.querySelectorAll('.ssg-body-row')].map((row) => row.dataset.rowKey))]);
const screen = (page) => page.evaluate(() => document.querySelector('#screen').textContent);

await part('explosion', {}, async (page) => {
  const lefts = await page.evaluate(
    (keys) =>
      keys.map((key) => {
        const cell = document.querySelector(`.ssg-body-row[data-row-key="${key}"] [data-ssg-col-key="code"]`);
        const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node && !/[A-Z]/.test(node.textContent)) node = walker.nextNode(); // 開閉の印(▾)を飛ばす
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getBoundingClientRect().left;
      }),
    ['TF-100', 'TF-100/A100', 'TF-100/A100/A300'],
  );
  check('explosion: 階層が 1 つ深くなるごとに、品番が右へ下がる', lefts[0] < lefts[1] && lefts[1] < lefts[2], lefts);
  check('explosion: 階層・員数・累積数', JSON.stringify([await textOf(page, 'TF-100/A100/A300', 'level'), await textOf(page, 'TF-100/A100/A300', 'totalQty')]) === '["2","1"]');

  const before = (await rowKeys(page)).length;
  await page.click(`${cellOf('TF-100/A100', 'code')} .ssg-tree-toggle`);
  check('explosion: 組立を閉じると下の行が消える', await until(page, () => !document.querySelector('.ssg-body-row[data-row-key^="TF-100/A100/"]')));
  await page.click(`${cellOf('TF-100/A100', 'code')} .ssg-tree-toggle`);
  check('explosion: もう一度押すと戻る', await until(page, () => !!document.querySelector('.ssg-body-row[data-row-key="TF-100/A100/A300"]')), before);

  await pick(page, '1');
  check('explosion: 1 段下までに絞ると、続きのある組立に印が付く', await until(page, () => !document.querySelector('.ssg-body-row[data-row-key="TF-100/A100/A300"]') && document.querySelector('.bom-more')?.textContent === '続きあり'));
  await pick(page, '0');

  const units = page.locator('.bom-bar input');
  await units.fill('20');
  check('explosion: 台数を打つと、見出しと累積数が変わる', await until(page, (selector) => document.querySelector(selector)?.textContent === '20' && document.body.textContent.includes('累積数(20 台分)'), cellOf('TF-100', 'totalQty')), await units.inputValue());
  await units.click();
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Backspace');
  check('explosion: 台数の欄は空にできる', (await units.inputValue()) === '');
  await page.keyboard.press('Tab');
  check('explosion: 欄を離れると 1 に戻る', await until(page, () => document.querySelector('.bom-bar input').value === '1'));

  await press(page, '部品ごとの合計');
  check('explosion: 部品ごとの合計に替わる', await until(page, () => document.body.textContent.includes('必要数') && !document.querySelector('.bom-bar select')));
});

await part('links', {}, async (page) => {
  await page.click(`${cellOf('TF-100/A100/A300', 'usedIn')} .bom-link`);
  check('links: 「使われている所」を押すと逆展開へ移る', (await until(page, () => document.querySelector('#screen').textContent === 'whereUsed A300')) && (await textOf(page, 'A300', 'kind')) === '探す品目', await screen(page));
  check('links: 探した品目が一番上に来る', (await rowKeys(page))[0] === 'A300', await rowKeys(page));
  await press(page, 'すぐ上の親だけ');
  check('links: すぐ上の親だけ', await until(page, () => [...document.querySelectorAll('.ssg-body-row [data-ssg-col-key="level"]')].every((cell) => Number(cell.textContent) <= 1)), await rowKeys(page));
  await press(page, '製品だけ');
  check('links: 製品だけ', await until(page, () => document.body.textContent.includes('製品の品番')), await rowKeys(page));
  await page.click(`${cellOf('TF-100', 'open')} .bom-link`);
  check('links: 「開く」で正展開へ戻る', await until(page, () => document.querySelector('#screen').textContent === 'explosion TF-100'), await screen(page));
});

await part('keyboard', {}, async (page) => {
  await page.click(cellOf('TF-100/A100', 'name'));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.type('x');
  check('keyboard: 読むだけの表なので、打っても編集は始まらない', (await page.evaluate(() => document.querySelectorAll('.ssg-body-row input, .ssg-body-row textarea').length)) === 0);
  await page.keyboard.press('Control+f');
  check('keyboard: Ctrl+F で検索の欄が開く', await until(page, () => !!document.querySelector('.ssg-find-bar input')));
  await page.keyboard.type('S900');
  check('keyboard: 品番を探すと印が付く', await until(page, () => document.querySelectorAll('.ssg-find-mark').length > 0));
});

// 「CSV で保存」を押して、ファイルの名前と行を返す(本当に保存はしない)。
const saveCsv = async (page) => {
  const saved = await page.evaluate(async () => {
    const blobs = [];
    const names = [];
    const create = URL.createObjectURL;
    URL.createObjectURL = (blob) => {
      blobs.push(blob);
      return create.call(URL, blob);
    };
    HTMLAnchorElement.prototype.click = function () {
      names.push(this.download);
    };
    [...document.querySelectorAll('.bom-bar button')].find((element) => element.textContent.trim() === 'CSV で保存').click();
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { names, text: await blobs[0]?.text() };
  });
  return { names: saved.names, lines: (saved.text ?? '').replace(/^\ufeff/, '').trim().split(/\r?\n/) };
};

await part('csv', {}, async (page) => {
  const { names, lines } = await saveCsv(page);
  check('csv: 画面と同じ列と、全部の行が入る', names[0] === 'TF-100-正展開.csv' && lines[0].includes('品番') && lines[0].includes('累積数') && lines.length > 20, { names, first: lines.slice(0, 3), count: lines.length });
});

// WebDriver の Firefox / WebKitGTK は窓を 390px まで狭くできないので 500px で見る。
await part('narrow', { viewport: { width: BROWSER === 'chromium' ? 390 : 500, height: 760 } }, async (page) => {
  const size = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - innerWidth,
    bar: [...document.querySelectorAll('.bom-bar button, .bom-bar input, .bom-bar select')].map((element) => element.getBoundingClientRect()).filter((rect) => rect.right > innerWidth || rect.width < 40).length,
    heights: [...new Set([...document.querySelectorAll('.bom-bar button, .bom-bar input, .bom-bar select')].map((element) => Math.round(element.getBoundingClientRect().height)))],
  }));
  check('narrow: 狭い画面で、ページが横にはみ出さず、操作の欄が切れない', size.page <= 0 && size.bar === 0 && size.heights.length === 1, size);
  await page.screenshot({ path: `${OUT}bom-narrow-${BROWSER}.png` });
});

// 文字と地の色の比(WCAG)。テンプレートは文字の色から作るので、ページの地の色のままで読めるはずです。
const contrast = (page, selector) =>
  page.evaluate((target) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgb = (...colors) => {
      canvas.clearRect(0, 0, 1, 1);
      for (const color of colors) {
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
      }
      return [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const light = (color) => color.map((value) => value / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    const element = document.querySelector(target);
    const grounds = [];
    for (let node = element; node; node = node.parentElement) grounds.unshift(getComputedStyle(node).backgroundColor);
    const ground = light(rgb('#fff', ...grounds));
    const [r, g, b] = rgb('#fff', ...grounds, getComputedStyle(element).color);
    const faded = rgb('#fff', ...grounds).map((value, index) => value + ([r, g, b][index] - value) * Number(getComputedStyle(element).opacity)); // 薄くした文字
    const ink = light(faded);
    return Math.round(((Math.max(ground, ink) + 0.05) / (Math.min(ground, ink) + 0.05)) * 10) / 10;
  }, selector);
for (const [name, className, style] of [
  ['light', '', ''],
  ['dark', 'dark', 'body { background: #0b0f19; color: #e6e8ee; } :root { color-scheme: dark; }'],
  ['dark-class', 'dark', 'body { background: #0b0f19; color: #e6e8ee; }'], // color-scheme を書いていないアプリ
]) {
  const setTheme = (page) =>
    page.evaluate(
      ([classes, css]) => {
        document.documentElement.className = classes;
        document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
      },
      [className, style],
    );
  await part(name, {}, async (page) => {
    await setTheme(page);
    await pick(page, '1');
    await until(page, () => !!document.querySelector('.bom-more'));
    await page.waitForTimeout(300);
    const ratios = {};
    for (const selector of ['.bom-link', '.bom-more', '.bom-bar label', '.bom-bar input', '.bom-seg button[aria-pressed="true"]']) ratios[selector] = await contrast(page, selector);
    check(`${name}: 文字が読める濃さ(4.5 以上)`, Object.values(ratios).every((ratio) => ratio >= 4.5), ratios);
    await page.screenshot({ path: `${OUT}bom-${name}-${BROWSER}.png` });
  });
  await part(`${name}-loop`, { scenario: 'loop' }, async (page) => {
    await setTheme(page);
    await page.waitForTimeout(300);
    const ratios = { warning: await contrast(page, '.bom-warning'), row: await contrast(page, '.bom-bad') };
    check(`${name}-loop: 輪になっている品番の知らせが読める濃さ(4.5 以上)`, Object.values(ratios).every((ratio) => ratio >= 4.5), ratios);
  });
}

await part('big', { scenario: 'big', query: 'rows=80000' }, async (page) => {
  const measure = (action) =>
    page.evaluate(async (source) => {
      const start = performance.now();
      new Function(source)();
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
      return Math.round(performance.now() - start);
    }, action);
  const count = () => page.evaluate(() => Number(document.querySelector('[role="treegrid"], [role="grid"]').getAttribute('aria-rowcount')));
  const rows = await count();
  const times = {
    close: await measure(`document.querySelectorAll('.ssg-tree-toggle')[1].click()`),
    end: await measure(`const box = document.querySelector('.ssg-scroll-container'); box.scrollTop = box.scrollHeight`),
    totals: await measure(`[...document.querySelectorAll('.bom-bar button')].find((element) => element.textContent.trim() === '部品ごとの合計').click()`),
    back: await measure(`[...document.querySelectorAll('.bom-bar button')].find((element) => element.textContent.trim() === '階層のまま').click()`),
  };
  check('big: 8 万行の構成を開いて、開閉・末尾への移動・見方の切り替えができる', rows > 75000 && Object.values(times).every((time) => time < 3000), { rows, times });
});

const place = (page) => page.evaluate(() => document.querySelector('.bom-move output').textContent);
// 今の違いの行が、表の見えている所に全部入っているか(列見出しの下・下のバーの上)。
const activeInView = (page) =>
  page.evaluate(() => {
    const cell = document.getElementById(document.querySelector('.ssg-root [aria-activedescendant]')?.getAttribute('aria-activedescendant') ?? '');
    const box = document.querySelector('.ssg-scroll-container').getBoundingClientRect();
    const head = document.querySelector('.ssg-header-row').getBoundingClientRect();
    const rect = cell?.getBoundingClientRect();
    return !!rect && rect.top >= head.bottom - 1 && rect.bottom <= box.bottom + 1 && rect.left >= box.left - 1 && rect.right <= box.right + 1;
  });

await part('compare', { scenario: 'compare', viewport: { width: 1280, height: 860 } }, async (page) => {
  const lines = await page.evaluate(() =>
    ['TF-100', 'TF-100/A100', 'TF-100/A100/A300/P330'].map((key) => {
      const text = (column) => {
        const cell = document.querySelector(`.ssg-body-row[data-row-key="${key}"] [data-ssg-col-key="${column}"]`);
        const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node && !/[A-Z]/.test(node.textContent)) node = walker.nextNode();
        const range = document.createRange();
        range.selectNodeContents(node);
        return Math.round((range.getBoundingClientRect().left - cell.getBoundingClientRect().left) * 10) / 10;
      };
      return [text('before.code'), text('after.code')];
    }),
  );
  check('compare: 左右の品番の字下げが同じ', lines.every(([left, right]) => Math.abs(left - right) <= 1) && lines[0][0] < lines[1][0] && lines[1][0] < lines[2][0], lines);
  const wide = await page.evaluate(() => {
    const box = document.querySelector('.ssg-scroll-container');
    return { over: box.scrollWidth - box.clientWidth, page: document.documentElement.scrollWidth - innerWidth };
  });
  check('compare: 幅 1,280px の画面に左右が収まる', wide.over <= 0 && wide.page <= 0, wide);

  const seen = [];
  for (let index = 0; index < 10; index += 1) {
    await press(page, '次の違い');
    await page.waitForTimeout(60);
    seen.push([await place(page), await activeInView(page)]);
  }
  check('compare: 「次の違い」で 9 か所を順に回り、最初へ戻る。どれも見える所に出る', seen.map(([text]) => text).join() === '1 / 9,2 / 9,3 / 9,4 / 9,5 / 9,6 / 9,7 / 9,8 / 9,9 / 9,1 / 9' && seen.every(([, visible]) => visible), seen);

  await press(page, '次の違い');
  await press(page, '全部');
  await page.waitForTimeout(150);
  const kept = await place(page);
  await press(page, '次の違い');
  await page.waitForTimeout(100);
  check('compare: 見せる行を替えても、今の違いから続けられる', kept === '2 / 9' && (await place(page)) === '3 / 9' && (await activeInView(page)), [kept, await place(page)]);
  await press(page, '1 つにまとめる');
  await page.waitForTimeout(150);
  const merged = await place(page);
  await press(page, '次の違い');
  await page.waitForTimeout(100);
  check('compare: 見方を替えても、今の違いから続けられる', merged === '3 / 9' && (await place(page)) === '4 / 9' && (await activeInView(page)), [merged, await place(page)]);
  const joined = await saveCsv(page);
  check('compare: まとめた形の CSV には「2 → 3」と入る', joined.lines[0].startsWith('品番') && joined.lines.some((line) => line.includes('P352') && line.includes('2 → 3') && line.includes('4 → 9')), joined.lines.slice(0, 3));
  await press(page, '左右に並べる');

  const sides = await saveCsv(page);
  check('compare: 左右の CSV は、変更前と変更後の見出しが付き、左右の値が 1 行に入る', sides.names[0] === 'TF-100-比較.csv' && /変更前.*変更後/.test(sides.lines[0]) && sides.lines.some((line) => line.includes('P330') && line.includes('P331')), sides.lines.slice(0, 3));

  await page.click(`${cellOf('TF-100/A100', 'after.code')} button`);
  check('compare: 右側の印で閉じると、左右とも閉じる', await until(page, () => !document.querySelector('.ssg-body-row[data-row-key^="TF-100/A100/"]')));
  await press(page, '次の違い');
  check('compare: 閉じた組立の中の違いへ移ると、開いて見せる', await until(page, () => !!document.querySelector('.ssg-body-row[data-row-key^="TF-100/A100/"]')), await place(page));
  await page.screenshot({ path: `${OUT}bom-compare-${BROWSER}.png` });

  await page.click('.bom-affected .bom-link');
  check('compare: ほかの製品を押すと正展開へ移る', await until(page, () => document.querySelector('#screen').textContent === 'explosion CF-300'), await screen(page));
});

await part('compare-narrow', { scenario: 'compare', viewport: { width: BROWSER === 'chromium' ? 390 : 500, height: 860 } }, async (page) => {
  await press(page, '1 つにまとめる');
  await press(page, '次の違い');
  await page.waitForTimeout(150);
  const size = await page.evaluate(() => ({ page: document.documentElement.scrollWidth - innerWidth, cut: [...document.querySelectorAll('.bom-bar button')].filter((element) => element.getBoundingClientRect().right > innerWidth).length }));
  check('compare-narrow: 狭い画面で、ページが横にはみ出さず、違いの列が見える所に出る', size.page <= 0 && size.cut === 0 && (await activeInView(page)), size);
  await page.screenshot({ path: `${OUT}bom-compare-narrow-${BROWSER}.png` });
});

for (const [name, className, style] of [
  ['compare-light', '', ''],
  ['compare-dark', 'dark', 'body { background: #0b0f19; color: #e6e8ee; } :root { color-scheme: dark; }'],
]) {
  await part(name, { scenario: 'compare', viewport: { width: 1280, height: 860 } }, async (page) => {
    await page.evaluate(
      ([classes, css]) => {
        document.documentElement.className = classes;
        document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
      },
      [className, style],
    );
    await page.waitForTimeout(300);
    const ratios = {};
    for (const selector of ['.bom-soft .ssg-cell-value, .bom-soft', '.bom-kind', '.bom-changed', '.bom-row-removed .ssg-body-cell', '.bom-row-added .bom-kind', '.bom-affected .bom-link']) ratios[selector] = await contrast(page, selector);
    await press(page, '1 つにまとめる');
    await until(page, () => !!document.querySelector('.bom-changed del'));
    ratios.del = await contrast(page, '.bom-changed del');
    check(`${name}: 色を塗った行の文字が読める濃さ(4.5 以上)`, Object.values(ratios).every((ratio) => ratio >= 4.5), ratios);
    await page.screenshot({ path: `${OUT}bom-${name}-${BROWSER}.png` });
  });
}

await part('compare-same', { scenario: 'compare-same' }, async (page) => {
  check('compare-same: 違いが無ければそう書く', await until(page, () => document.querySelector('.bom-note').textContent === '違いはありません。' && document.querySelector('.ssg-root').textContent.includes('違いはありません')));
});

await part('compare-big', { scenario: 'compare-big', query: 'rows=80000', viewport: { width: 1280, height: 860 } }, async (page) => {
  const measure = (name) =>
    page.evaluate(async (label) => {
      const start = performance.now();
      [...document.querySelectorAll('.bom-bar button')].find((element) => element.textContent.trim() === label).click();
      await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
      return Math.round(performance.now() - start);
    }, name);
  const times = { all: await measure('全部'), next: await measure('次の違い'), next2: await measure('次の違い'), merged: await measure('1 つにまとめる'), changes: await measure('違いだけ') };
  const note = await page.evaluate(() => document.querySelector('.bom-note').textContent);
  check('compare-big: 8 万行どうしの比較で、全部の行・次の違い・見方の切り替えができる', /違い \d+ か所/.test(note) && Object.values(times).every((time) => time < 3000), { note, times });
});

summary();