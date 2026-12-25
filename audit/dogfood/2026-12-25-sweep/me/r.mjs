// 高の所見を自分で再現する(audit/harness の basic / ssrm シナリオの上で)
import { open, unexpectedPageErrors, cell, waitIdle } from '/home/user/spreadsheet-grid/audit/harness/pw.mjs';
const names = (p, n = 8) => p.evaluate((k) => window.__rows().slice(0, k).map((r) => `${r.id}:${r.name}`), n);
const root = (p) => p.locator('.ssg-root').count();
const only = process.argv[2]?.split(',');
const run = async (id, q, sc, fn) => { if (only && !only.includes(id)) return; const { page, pageErrors, close } = await open(sc, { query: q }); try { await fn(page); } catch (e) { console.log(id, 'SCRIPT', e.message.split('\n')[0]); } console.log(id, 'root', await root(page).catch(() => '?'), 'errors', [...new Set(unexpectedPageErrors(pageErrors).map((s) => s.slice(0, 140)))].slice(0, 3)); await close(); };
const std = { enableContextMenu: 'standard', getContextMenuItems: undefined };

await run('R1', 'n=30', 'basic', async (p) => { await p.evaluate((s) => window.__setProps(s), std); await waitIdle(p, 200);
  await cell(p, 8, 'name').click({ button: 'right' }); await p.locator('[role=menuitem]').first().waitFor();
  await p.evaluate(() => window.__setRows(window.__rows().slice(0, 5))); await waitIdle(p, 400); });

await run('H1', 'n=30', 'basic', async (p) => { console.log('H1 前', await names(p, 4));
  await cell(p, 1, 'name').click(); await p.keyboard.type('ab'); await p.evaluate(() => { const r = window.__rows(); window.__setRows(r.filter((_, i) => i !== 1)); }); await waitIdle(p, 150);
  await p.keyboard.type('cd'); await p.keyboard.press('Enter'); await waitIdle(p, 200); console.log('H1 後', await names(p, 4)); });

await run('H3', 'n=30', 'basic', async (p) => { await p.evaluate(() => window.__setProps({ fillHandle: true })); await waitIdle(p, 200);
  await cell(p, 2, 'name').click(); await waitIdle(p, 200); const h = await p.locator('.ssg-fill-handle').first().boundingBox(); const t = await cell(p, 4, 'name').boundingBox();
  console.log('H3 前', await names(p, 7));
  await p.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await p.mouse.down(); await p.mouse.move(t.x + 20, t.y + 5, { steps: 5 }); await p.mouse.move(t.x + 20, t.y + 12, { steps: 3 });
  await p.evaluate(() => { const r = window.__rows(); window.__setRows([{ ...r[0], id: 9001, name: '追加A' }, { ...r[0], id: 9002, name: '追加B' }, ...r]); }); await waitIdle(p, 200); await p.mouse.up(); await waitIdle(p, 300); console.log('H3 後', await names(p, 9)); });

await run('H9', 'n=30', 'basic', async (p) => { await p.evaluate(() => window.__setProps({ enableRangeSelection: false })); await waitIdle(p, 200);
  await p.locator('.ssg-root').first().focus().catch(() => {}); await cell(p, 0, 'name').click(); await p.keyboard.press('Control+A'); await waitIdle(p, 100); await cell(p, 3, 'name').click(); await waitIdle(p, 100); console.log('H9 選択', await p.evaluate(() => JSON.stringify(window.__grid.getSelection())));
  await p.keyboard.press('Delete'); await waitIdle(p, 200); console.log('H9 後', await names(p, 6)); });

await run('H10', 'n=30&tc=1', 'basic', async (p) => { await p.evaluate((s) => window.__setProps(s), std); await waitIdle(p, 200);
  for (const [r, t] of [[0, 'AAA'], [1, 'BBB'], [6, 'ZZZ']]) { await cell(p, r, 'name').click(); await p.keyboard.type(t); await p.keyboard.press('Enter'); await waitIdle(p, 100); }
  await cell(p, 0, 'name').click(); await cell(p, 1, 'name').click({ modifiers: ['Shift'] }); await cell(p, 6, 'name').click({ button: 'right' }); await waitIdle(p, 250);
  const it = p.locator('[role=menuitem]', { hasText: '選択範囲の変更を取り消す' }); console.log('H10 項目', await p.locator('[role=menuitem]').allTextContents()); if (await it.count()) await it.click(); await waitIdle(p, 200); console.log('H10 後', await names(p, 8)); });

await run('H12', 'n=10', 'basic', async (p) => { await p.evaluate(() => window.__setColumns([{ key: 'name', title: '名前', width: 100 }, { key: 'constructor', title: 'C', width: 100 }, { key: 'price', title: '単価', width: 100 }])); await waitIdle(p, 300);
  console.log('H12 見えている見出し', await p.evaluate(() => [...document.querySelectorAll('[role=columnheader]')].map((e) => { const r = e.getBoundingClientRect(); return `${e.textContent.trim()}@${Math.round(r.x)}+${Math.round(r.width)}`; }))); });

await run('H2', '', 'ssrm', async (p) => { await p.evaluate((s) => window.__setProps(s), std); await waitIdle(p, 400);
  const at = await p.evaluate(() => [window.__ssrm.server[4], window.__ssrm.server[3]].map((r) => `${r.id}:${r.name}`)); console.log('H2 右クリックするのは', at[0]);
  await cell(p, 4, 'name').click({ button: 'right' }); await p.locator('[role=menuitem]').first().waitFor();
  await p.evaluate(() => { const s = window.__ssrm.server; s.unshift({ ...s[0], id: 99001, name: '新しい行' }); window.__grid.refreshServerSide(); }); await waitIdle(p, 500);
  const it = p.locator('[role=menuitem]', { hasText: '内容を消す' }); console.log('H2 メニュー', await it.count()); if (await it.count()) await it.click(); await waitIdle(p, 300);
  console.log('H2 保存', await p.evaluate(() => JSON.stringify(window.__ssrm.updates.flat().map((u) => ({ id: u.row.id, c: u.changes }))))); });

await run('H4', 'n=30', 'basic', async (p) => { await p.evaluate(() => window.__setProps({ imeDirectInput: true })); await waitIdle(p, 200); await cell(p, 3, 'name').click(); await waitIdle(p, 100); console.log('H4 前', await names(p, 6));
  const cdp = await p.context().newCDPSession(p); await cdp.send('Input.imeSetComposition', { text: 'か', selectionStart: 1, selectionEnd: 1 }); await waitIdle(p, 100);
  await p.evaluate(() => { const r = window.__rows(); window.__setRows([{ ...r[0], id: 9001, name: '追加' }, ...r]); }); await waitIdle(p, 150); await cdp.send('Input.insertText', { text: '漢' }); await waitIdle(p, 200); await p.keyboard.press('Enter'); await waitIdle(p, 200); console.log('H4 後', await names(p, 6)); });

await run('V2-01', 'n=30', 'basic', async (p) => { await p.evaluate(() => { const r = window.__rows(); window.__setRows(r.map((x, i) => ({ ...x, price: i === 0 ? 0.1 : i === 1 ? 0.2 : 0 }))); window.__setProps({ fillHandle: true }); }); await waitIdle(p, 200);
  await cell(p, 0, 'price').click(); await cell(p, 1, 'price').click({ modifiers: ['Shift'] }); await waitIdle(p, 200); const h = await p.locator('.ssg-fill-handle').first().boundingBox(); const t = await cell(p, 8, 'price').boundingBox();
  await p.mouse.move(h.x + 3, h.y + 3); await p.mouse.down(); await p.mouse.move(t.x + 20, t.y + 12, { steps: 8 }); await p.mouse.up(); await waitIdle(p, 200); console.log('V2-01', await p.evaluate(() => window.__rows().slice(0, 10).map((r) => r.price))); });

await run('V1-08', 'n=60', 'basic', async (p) => { await cell(p, 5, 'qty').dblclick(); const i = p.locator('input[type=number]'); await i.waitFor(); const b = await i.boundingBox(); await p.mouse.move(b.x + 9, b.y + 9); await p.keyboard.press('Control+A');
  const cdp = await p.context().newCDPSession(p); let s = ''; const jobs = []; for (const d of '123456') { jobs.push(cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: b.x + 9, y: b.y + 9, deltaX: 0, deltaY: 5 })); jobs.push(p.keyboard.press(d)); await new Promise((r) => setTimeout(r, 30)); } await Promise.all(jobs); await waitIdle(p, 200); console.log('V1-08 打った 123456 →', await i.inputValue().catch(() => 'なし')); });