const { open } = require('./lib.cjs');
(async () => { const g = await open(); const { page } = g; const thr = Number(process.argv[2] ?? 1);
 if (thr > 1) { const c = await page.context().newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate: thr }); }
 const L = ['D-0001', 'D-0002', 'D-0003', 'D-0004', 'D-0005', 'D-0006']; let n = 0, miss = 0;
 for (let i = 0; i < 40; i++) { const a = L[i % 5], b = L[i % 5 + (i % 2)]; const c = i % 2 ? ['status', 'rank'] : ['due', 'done']; await g.range(a, c[0], b, c[1]); await g.key(i % 3 ? 'Control+c' : 'Control+x');
  const imm = await g.readClip(); await g.wait(300); const later = await g.readClip(); n++; const r = (await g.rows()).find((r) => r.id === a); const exp = c[0] === 'due' ? r.due : { lead: '引合', quote: '見積', won: '受注', lost: '失注' }[r.status];
  if (!later.startsWith(exp ?? '')) { miss++; const sel = await page.evaluate(() => [window.__app.grid.current.getSelectionRanges?.(), document.activeElement?.className]); console.log('古いまま', i, a, b, c, JSON.stringify(later.slice(0, 30)), exp, JSON.stringify(sel)); } else if (imm !== later) console.log('遅れて届く', i); }
 console.log('回数', n, '失敗', miss, g.logs); await g.browser.close(); })();
