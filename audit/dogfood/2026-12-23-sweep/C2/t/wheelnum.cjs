const { boot } = require('./lib2.cjs')
;(async () => { for (const prod of [false, true]) { const h = await boot('view=signal', { prod }); const { page } = h
 for (const w of [100, 100, -100, 300]) { await h.dbl('E0004', 'hours'); await h.key('Control+a'); await page.keyboard.type('500'); await h.wait(100); await page.mouse.wheel(0, w); await h.wait(250); const v = await h.ev(() => { const a = document.activeElement; return [a.type, a.value] }); await h.key('Enter'); await h.wait(150); console.log(prod, 'ホイール', w, '欄', v, '→ データ', (await h.row('E0004')).hours); await h.key('Control+z'); await h.wait(100) }
 // 打たずに開いただけで回す
 await h.show('E0004', 'hours'); await h.dbl('E0004', 'hours'); await h.wait(100); await page.mouse.wheel(0, 200); await h.wait(250); await h.key('Enter'); await h.wait(150); console.log(prod, '開いただけ 111 →', (await h.row('E0004')).hours, await h.ev(() => t.grid.getChanges().cellCount)); await h.close() } })()
