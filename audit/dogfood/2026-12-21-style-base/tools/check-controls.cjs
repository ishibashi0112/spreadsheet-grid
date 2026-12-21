// 実アプリでの確かめ(style.base.css)の続き: D1 の ?controls=1(見出しのフィルター欄・条件のボタン・ページ送り)で、
// 見た目なしの CSS が入力欄と select を透明の線と背景にし、フォーカスと条件の印は残すかを Chromium で確かめる。
const { chromium } = require('playwright');
const OUT = '/tmp/df-base/shots';
const url = process.argv[2] ?? 'http://127.0.0.1:4361/';
let fails = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) fails += 1; };
const ACCENT = { light: 'rgb(180, 83, 9)', dark: 'rgb(245, 158, 11)' };
const TRANSPARENT_LINE = '1px solid rgba(0, 0, 0, 0)';
(async () => {
  const b = await chromium.launch();
  for (const dark of [false, true]) {
    const tag = `D1-controls-${dark ? 'dark' : 'light'}`;
    const accent = ACCENT[dark ? 'dark' : 'light'];
    const p = await b.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
    const logs = [];
    p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
    p.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
    await p.goto(`${url}?controls=1${dark ? '&dark=1' : ''}`);
    await p.waitForSelector('.ssg-header-filter-input');
    await p.waitForTimeout(400);
    await p.screenshot({ path: `${OUT}/${tag}-0.png` });

    // 入力欄・条件のボタン・ページ送りの select は透明の線と背景(ブラウザの既定の枠に戻らない)
    const faces = await p.evaluate(() => {
      const st = (sel) => { const e = document.querySelector(sel); if (!e) return null; const cs = getComputedStyle(e); return { border: `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`, bg: cs.backgroundColor }; };
      return { input: st('.ssg-header-filter-input'), operator: st('.ssg-header-filter-operator'), pager: st('.ssg-pager-size-select') };
    });
    ok(`${tag}: 見出しの欄・条件のボタン・ページ送りの select は透明の線と背景`,
      ['input', 'operator', 'pager'].every((k) => faces[k] && faces[k].border === TRANSPARENT_LINE && faces[k].bg === 'rgba(0, 0, 0, 0)'), JSON.stringify(faces));

    // 欄の文字は見出しの地に対して読める(4.5 以上)
    const contrast = await p.evaluate(() => {
      const rgb = (c) => { const m = c.match(/[\d.]+/g).map(Number); return m.slice(0, 3); };
      const lum = ([r, g, bl]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl); };
      const ratio = (a, c) => { const [x, y] = [lum(rgb(a)), lum(rgb(c))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      const input = document.querySelector('.ssg-header-filter-input');
      const cell = input.closest('.ssg-header-filter-cell');
      const pager = document.querySelector('.ssg-pager-size-select');
      // 透明な地は親をたどって、実際に見える地の色と比べる
      const shownBg = (e) => { for (let n = e; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (!/rgba\(.*, 0\)$/.test(c) && c !== 'transparent') return c; } return 'rgb(255, 255, 255)'; };
      return {
        input: ratio(getComputedStyle(input).color, shownBg(cell)).toFixed(2),
        pager: ratio(getComputedStyle(pager).color, shownBg(pager)).toFixed(2),
      };
    });
    ok(`${tag}: 欄とページ送りの文字のコントラストが 4.5 以上`, Number(contrast.input) >= 4.5 && Number(contrast.pager) >= 4.5, JSON.stringify(contrast));

    // フォーカスの印(内側のアクセント色の影)が残り、ブラウザの既定の outline は出ない
    const input = p.locator('.ssg-header-filter-cell[data-ssg-header-filter-key="name"] .ssg-header-filter-input');
    await input.click();
    const focus = await input.evaluate((e) => { const cs = getComputedStyle(e); return { shadow: cs.boxShadow, outline: cs.outlineStyle, border: cs.borderTopColor }; });
    ok(`${tag}: 欄のフォーカスの印(アクセント色の内側の影)・outline なし`, focus.shadow.includes(accent) && focus.shadow.includes('inset') && focus.outline === 'none', JSON.stringify(focus));
    await p.screenshot({ path: `${OUT}/${tag}-1-focus.png` });

    // 条件が掛かっている欄の印(アクセント色の枠)
    await p.keyboard.type('a');
    await p.waitForTimeout(500);
    await p.locator('h1').click();
    await p.waitForTimeout(200);
    const active = await p.evaluate(() => {
      const cell = document.querySelector('.ssg-header-filter-cell[data-ssg-header-filter-key="name"]');
      const inp = cell.querySelector('.ssg-header-filter-input');
      return { active: cell.hasAttribute('data-ssg-filter-active'), border: getComputedStyle(inp).borderTopColor, width: getComputedStyle(inp).borderTopWidth };
    });
    ok(`${tag}: 条件が掛かっている欄はアクセント色の枠`, active.active && active.border === accent && active.width === '1px', JSON.stringify(active));
    await p.screenshot({ path: `${OUT}/${tag}-2-active.png` });

    // 条件のボタン(数の列)は中の select にフォーカスすると枠と影
    const opFocus = await p.evaluate(() => {
      const op = document.querySelector('.ssg-header-filter-cell[data-ssg-header-filter-key="qty"] .ssg-header-filter-operator');
      if (!op) return null;
      op.querySelector('select').focus();
      const cs = getComputedStyle(op);
      return { border: cs.borderTopColor, shadow: cs.boxShadow };
    });
    ok(`${tag}: 条件のボタンのフォーカスの印`, opFocus && opFocus.border === accent && opFocus.shadow.includes('inset'), JSON.stringify(opFocus));

    // ページ送りの select はキーボードのフォーカスで outline が出る
    await p.locator('h1').click();
    await p.keyboard.press('Shift');
    const pagerFocus = await p.evaluate(() => {
      const s = document.querySelector('.ssg-pager-size-select');
      s.focus();
      const cs = getComputedStyle(s);
      return { visible: s.matches(':focus-visible'), outline: `${cs.outlineStyle} ${cs.outlineWidth}` };
    });
    ok(`${tag}: ページ送りの select のキーボードのフォーカスの印`, pagerFocus.visible && !pagerFocus.outline.startsWith('none'), JSON.stringify(pagerFocus));
    await p.screenshot({ path: `${OUT}/${tag}-3-pager.png` });

    // 上のバーの検索欄: 自分のテーマの :focus-within の枠が出て、入力欄の outline は出ない
    await p.locator('.ssg-bar-input').first().click();
    const bar = await p.evaluate(() => {
      const g = document.querySelector('.ssg-bar-input-group');
      const i = document.querySelector('.ssg-bar-input');
      return { group: getComputedStyle(g).borderTopColor, outline: getComputedStyle(i).outlineStyle };
    });
    ok(`${tag}: 検索欄は自分のテーマの枠・outline なし`, bar.group === accent && bar.outline === 'none', JSON.stringify(bar));

    // 自分のテーマの `.ssg-header-row > .ssg-header-cell` は角と列の見出しにだけ効き、グループと欄の段には効かない
    const lines = await p.evaluate(() => {
      const w = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e).borderBottomWidth : null; };
      return {
        corner: w('.ssg-header-row > .ssg-corner-cell'),
        column: w('.ssg-header-row > .ssg-header-cell[data-ssg-col-key="name"]'),
        group: w('.ssg-col-group-cell'),
        filter: w('.ssg-header-filter-cell'),
      };
    });
    ok(`${tag}: 見出しの 2px の線は角と列の見出しだけ`, lines.corner === '2px' && lines.column === '2px' && lines.group === '1px' && lines.filter !== '2px', JSON.stringify(lines));

    ok(`${tag}: console のエラー・警告なし`, logs.length === 0, logs.join(' / '));
    await p.close();
  }
  await b.close();
  console.log(fails === 0 ? 'ALL PASS' : `${fails} FAIL`);
  process.exit(fails === 0 ? 0 : 1);
})();