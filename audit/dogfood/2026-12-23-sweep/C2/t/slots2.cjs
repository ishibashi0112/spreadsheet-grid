const { boot } = require('./lib2.cjs')
;(async () => { const view = process.argv[2] ?? 'signal', prod = process.argv[3] === 'prod'
 const h = await boot('view=' + view, { prod }); const { page } = h
 const S = (s) => h.setStep(s); const acc = (sel) => h.ev((s) => [...document.querySelectorAll(s + ' [data-my-accent]')].map((e) => e.textContent).slice(0, 2), sel)
 const flip = async () => { await h.ev(() => { t.setAccent((a) => (a === '赤' ? '青' : '赤')); t.flush() }); await h.wait(60); return h.ev(() => t.accent()) }
 const pc = async (l) => console.log('  PIN', l, await h.ev(() => t.cols().slice(0, 3).map((c) => c.key + ':' + (c.pinned ?? '-')).join(' ') + ' dom=' + document.querySelector('[data-row-key=E0001] [data-ssg-col-key=code]')?.closest('[data-pane]')?.dataset.pane))
 await h.check('最初')
 // 日付: マウスで選ぶ
 await pc('date前');  S('date'); await h.dbl('E0001', 'nextDate'); await page.waitForSelector('[data-my=calendar]'); h.is('カレンダーの見出し', await page.textContent('[data-my-title]'), '2027年 1月')
 let a = await flip(); h.is('カレンダーが外の signal に追従', await acc('[data-my=calendar]'), [a])
 await page.screenshot({ path: '/tmp/sweep/apps/C2/s-cal.png' })
 await page.click('[data-my=calendar] header button:last-child'); h.is('次の月', await page.textContent('[data-my-title]'), '2027年 2月')
 await page.click('[data-day="2027-02-10"]'); await h.wait(100); h.is('日付', (await h.row('E0001')).nextDate, '2027-02-10'); await h.check('日付の確定')
 await h.key('F2'); await h.wait(200); await h.key('ArrowDown', 'Enter'); await h.wait(100); console.log('  キー', (await h.row('E0001')).nextDate); await h.check('日付のキー')
 await h.key('Control+z'); await h.key('Control+z'); await h.wait(100); h.is('元に戻す', (await h.row('E0001')).nextDate, '2027-01-01')
 // 月年の段
 await h.dbl('E0002', 'nextDate'); await page.waitForSelector('[data-my=calendar]'); await page.click('[data-my-title]'); await page.click('[data-my=calendar] .my-cells button:nth-child(5)'); h.is('月の段', await page.textContent('[data-my-title]'), '2027年 5月'); await page.click('[data-my-title]'); await page.click('[data-my-title]'); await page.click('.my-cells button:nth-child(2)'); console.log('  年', await page.textContent('[data-my-title]')); await h.key('Escape'); await h.wait(100); h.is('Esc で変わらない', (await h.row('E0002')).nextDate, '2027-02-08')
 // 日時
 await pc('datetime前');  S('datetime'); await h.dbl('E0002', 'visitAt'); await page.waitForSelector('[data-my=calendar]'); await page.click('[data-day="2027-01-20"]'); await h.wait(100); await h.key('Enter'); await h.wait(100); h.is('日時', (await h.row('E0002')).visitAt, '2027-01-20T09:30')
 // 時刻
 await pc('time前');  S('time'); await h.dbl('E0002', 'startAt'); await page.waitForSelector('[data-my=time]'); await h.key('ArrowDown', 'Enter'); await h.wait(100); h.is('時刻', (await h.row('E0002')).startAt, '10:00')
 // 検索つき select
 await pc('owner前');  S('owner'); await h.dbl('E0003', 'owner'); await page.waitForSelector('[data-my=option]'); a = await flip(); h.is('候補が追従', await acc('[data-my=option]'), [a, a]); await page.screenshot({ path: '/tmp/sweep/apps/C2/s-opt.png' })
 await h.key('Control+a'); await page.keyboard.type('佐藤'); await h.wait(200); h.is('絞り込み', await h.ev(() => [...document.querySelectorAll('[data-my=option] small')].map((e) => e.textContent)), ['第二保全' + a, '電気' + a]); await h.key('ArrowDown', 'Enter'); await h.wait(100); h.is('同姓の 2 人目', (await h.row('E0003')).owner, { id: 4, name: '佐藤' })
 await pc('site前');  S('site'); await h.dbl('E0003', 'site'); await page.waitForSelector('[data-my=option]'); await page.click('[data-my=option]:has-text("福岡")'); await h.wait(100); h.is('拠点', (await h.row('E0003')).site, '福岡')
 await pc('tags前');  S('tags'); await h.dbl('E0003', 'tags'); await page.waitForSelector('[data-my=option]'); await page.click('[data-my=option]:has-text("油圧")'); await flip(); await h.key('Enter'); await h.wait(100); h.is('複数', (await h.row('E0003')).tags, ['油圧', '電気', '冷却'])
 await pc('status前');  S('status'); await h.dbl('E0003', 'status'); await h.wait(200); await h.show('E0003', 'status'); await h.dbl('E0003', 'status'); await page.waitForSelector('[data-my=option]'); await page.click('[data-my=option]:has-text("停止中")'); await h.wait(100); h.is('状態', (await h.row('E0003')).status, 'down')
 await h.check('エディタ一通り')
 await page.evaluate(() => t.grid.scrollToCell(0, 0)); await h.wait(200)
 // メニュー
 await pc('menu-cell前');  S('menu-cell'); await h.click('E0004', 'name', { button: 'right' }); await page.waitForSelector('[data-my=menu]'); a = await flip(); h.is('メニューが追従', await acc('[data-my=menu]'), [a]); await page.screenshot({ path: '/tmp/sweep/apps/C2/s-menu.png' })
 console.log('  項目', await h.ev(() => [...document.querySelectorAll('[data-my=menu] [data-item]')].map((e) => e.dataset.item + (e.disabled ? '×' : '')).join(' ')))
 await page.click('[data-item=insertRowBelow]'); await h.wait(150); h.is('行の挿入', await h.ev(() => t.rows().length), 121); await h.check('行の挿入')
 await h.click('E0005', 'name', { button: 'right' }); await page.waitForSelector('[data-my=menu]'); await h.key('ArrowDown', 'ArrowDown', 'Home', 'End'); console.log('  フォーカス', await h.ev(() => document.activeElement?.dataset?.item)); await page.click('[data-item=deleteRows]'); await h.wait(150); h.is('行の削除', await h.ev(() => !!P.row('E0005')), false); await h.check('行の削除')
 // 列メニュー
 await pc('menu-col前');  S('menu-col'); await h.click('E0001', 'name'); await h.key('Alt+ArrowDown'); await page.waitForSelector('[data-my=menu]'); console.log('  列の項目', await h.ev(() => [...document.querySelectorAll('[data-my=menu] [data-item]')].map((e) => e.dataset.item + (e.disabled ? '×' : '')).join(' '))); await page.click('[data-item=pinLeft]'); await h.wait(200); await h.check('左に固定'); await h.click('E0001', 'name'); await h.key('Alt+ArrowDown'); await page.waitForSelector('[data-my=menu]'); await page.click('[data-item=pinNone]'); await h.wait(200)
 // 項目の中だけ
 await pc('menuItem前');  S('menuItem'); await h.ev(() => { t.setSlotMode('item'); t.flush() }); await h.click('E0004', 'name', { button: 'right' }); await page.waitForSelector('[data-my=menuitem]'); a = await flip(); h.is('項目が追従', (await acc('[data-my=menuitem]')).slice(0, 1), [a]); await page.screenshot({ path: '/tmp/sweep/apps/C2/s-mi.png' }); await h.ev(() => { t.setSlotMode('full'); t.flush() }); await h.wait(100); console.log('  開いたまま切り替え', await h.ev(() => [!!document.querySelector('[data-my=menu]'), !!document.querySelector('[data-my=menuitem]')])); await h.key('Escape'); await h.wait(100)
 // メモ
 await pc('note前');  S('note'); await h.click('E0004', 'name'); await h.key('Shift+F2'); await page.waitForSelector('[data-my=note]'); await page.keyboard.type('油もれ'); a = await flip(); h.is('メモが追従', await acc('[data-my=note]'), [a]); h.is('打ちかけが残る', await h.ev(() => document.querySelector('[data-my=note] textarea').value), '油もれ'); await page.keyboard.type('あり'); await page.screenshot({ path: '/tmp/sweep/apps/C2/s-note.png' }); await page.click('[data-note=save]'); await h.wait(100); h.is('メモ', await h.ev(() => t.notes().find((n) => n.rowKey === 'E0004')?.text), '油もれあり')
 await h.click('E0004', 'name'); await h.key('Shift+F2'); await page.waitForSelector('[data-note=del]'); await page.click('[data-note=del]'); await h.wait(100); h.is('メモの削除', await h.ev(() => t.notes().length), 1)
 // 検索と置換
 await pc('find前');  S('find'); await h.click('E0001', 'name'); await h.key('Control+h'); await page.waitForSelector('.my-rep'); await page.keyboard.type('プレス機'); await h.wait(400); console.log('  件数', await page.textContent('[data-find=count]')); a = await flip(); h.is('検索バーが追従', await acc('[data-my=find]'), [a]); h.is('検索の文字が残る', await h.ev(() => document.querySelector('[data-my=find] input').value), 'プレス機')
 const reps = page.locator('.my-rep input:not([type=checkbox])'); await reps.click(); await page.keyboard.type('PRESS'); await page.click('[data-find=rep]'); await h.wait(300); await page.click('[data-find=repall]'); await h.wait(600); console.log('  置換', await page.textContent('[data-find=msg]').catch(() => null), await h.ev(() => t.rows().filter((r) => r.name.includes('PRESS')).length)); await page.screenshot({ path: '/tmp/sweep/apps/C2/s-find.png' }); await h.check('置換')
 await pc('find-scope前');  S('find-scope'); await page.click('[data-find=scope]'); await h.wait(150); console.log('  範囲なしのチェック', await h.ev(() => document.querySelector('[data-find=scope]').checked), await page.textContent('[data-find=msg]').catch(() => null)); await page.click('[data-find=close]'); await h.wait(100); await h.key('Control+z'); await h.key('Control+z'); await h.wait(200); h.is('置換を戻す', await h.ev(() => t.rows().filter((r) => r.name.includes('PRESS')).length), 0); await h.check('置換を戻す')
 // フィルター
 await pc('filter前');  S('filter'); await h.show('E0001', 'status'); const openF = async (ck) => { await h.ev((k) => { t.grid.scrollToCell(0, t.grid.getColIndex(k)) }, ck); await h.wait(150); await h.click('E0001', ck); await h.key('Alt+ArrowDown'); await page.waitForSelector('[data-my=menu]'); await page.click('[data-item=filter]'); await h.wait(300) }
 await openF('status'); await page.waitForSelector('[data-chip]'); a = await flip(); h.is('フィルターが追従', await acc('[data-my=statusFilter]'), [a]); await page.click('[data-chip=down]'); await h.wait(200); console.log('  件数', await h.ev(() => t.grid.getRowCounts())); await page.screenshot({ path: '/tmp/sweep/apps/C2/s-flt.png' })
 // 開いたまま行を外から変える → 候補が追従
 await h.ev(() => { t.setRows?.((r) => r.map((x) => (x.id === 'E0007' ? { ...x, status: 'down' } : x))); t.flush() }); await h.wait(200); console.log('  外から変えた後', await h.ev(() => t.grid.getRowCounts()), await h.ev(() => [...document.querySelectorAll('[data-chip]')].map((e) => e.dataset.chip + e.getAttribute('aria-pressed'))))
 await page.click('[data-chip=down]'); await h.key('Escape'); await h.wait(100)
 await pc('costFilter前');  S('costFilter'); await openF('cost'); await page.waitForSelector('[data-my=costFilter]'); await page.locator('[data-my=costFilter] input').focus(); await h.key('ArrowRight', 'ArrowRight', 'ArrowRight'); h.is('打ちかけ', await page.textContent('[data-my=costFilter] output'), '30000'); await page.click('[data-my=costFilter] >> text=適用'); await h.wait(200); console.log('  件数', await h.ev(() => t.grid.getRowCounts())); await h.ev(() => { t.grid.clearFilters?.(); t.grid.applyState({ filters: { columnFilters: {}, globalText: '' } }); t.flush() }); await h.wait(200)
 console.log('  最後の件数', await h.ev(() => t.grid.getRowCounts()))
 await pc('dateSet前');  S('dateSet'); await openF('nextDate'); await page.screenshot({ path: '/tmp/sweep/apps/C2/s-dset.png' }); await h.key('Escape')
 await pc('unmount前');  S('unmount'); await page.click('[data-toggle]'); await h.wait(200); await page.click('[data-toggle]'); await h.wait(400)
 console.log('知らせ'); h.diag(); await h.close() })().catch((e) => { console.error('失敗', e); process.exit(1) })
