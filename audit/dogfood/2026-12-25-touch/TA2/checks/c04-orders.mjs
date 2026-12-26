// 受注の表: 自前の項目・書き戻し・失敗・自分の部品
import { chromium, devices, open, sleep, done, check } from './lib.mjs';
const b = await chromium.launch();
const t = await open(b, devices['Pixel 7'], '/', { delay: [100, 400] });
const cellText = async (k, c) => (await t.cell('orders', k, c))?.text;
const longOn = async (k, col) => { const c = await t.show('orders', k, col); await t.long(c.x, c.y); };
await longOn('J10004', '得意先'); 
check('長押しは onCellClick を呼ばない', !(await t.log()).some((l) => l.startsWith('click')), await t.log());
await t.press('bar', 'ほかの操作'); await sleep(400);
await t.press('sheet', '北斗工業 へ電話する'); check('電話する', (await t.log()).some((l) => l.startsWith('call 03-')), (await t.log()).slice(-1)); check('項目を押すとシートが閉じる', !(await t.sheet()));
await sleep(200);
await longOn('J10004', '状態'); await t.press('bar', 'ほかの操作'); await sleep(400); await t.press('sheet', '出荷済みにする'); await sleep(100);
check('楽観更新', (await cellText('J10004', '状態')) ?.startsWith('出荷済み'), await cellText('J10004', '状態')); await sleep(700);
check('サーバーに届いた', (await t.page.evaluate(() => window.__app.db[3].status)) === 'shipped');
await longOn('J10004', '状態'); await t.press('bar', 'ほかの操作'); await sleep(400); let sh = await t.sheet(); check('出荷済みは押せない', sh.items.find((i) => i.t === '出荷済みにする')?.dis === true); await t.press('sheet', '閉じる'); check('閉じる', !(await t.sheet()));
// サーバーの失敗
await t.page.evaluate(() => { window.__app.server.failNextWrite = true; }); const prev = await cellText('J10002', '状態');
await longOn('J10002', '状態'); await t.press('bar', 'ほかの操作'); await sleep(400); await t.press('sheet', '出荷済みにする'); await sleep(900); check('失敗で元の値', (await cellText('J10002', '状態')) ?.startsWith(prev), [prev, await cellText('J10002', '状態')]); await t.shot('04-fail');
// 絞り込み
await longOn('J10003', '得意先'); await t.press('bar', 'ほかの操作'); await sleep(400); await t.press('sheet', 'この得意先で絞り込む'); await sleep(1200); await t.shot('04-filtered');
check('絞り込み', (await t.page.evaluate(() => [...document.querySelectorAll('#orders [data-row-key]')].map((r) => r.textContent).filter((x) => x.includes('株式') || x.includes('丸山')).length)) === 0 && (await t.page.evaluate(() => window.__app.orders.current.getRowCounts()))?.shown === 200, await t.page.evaluate(() => window.__app.orders.current.getRowCounts()));
console.log('つまみの数', (await t.handles()).filter((h) => /handle--(start|end)/.test(h.c)).length, await t.sel('orders'));
await t.page.evaluate(() => window.__app.orders.current.applyState({ filters: { globalText: '', columnFilters: {} } })); await sleep(1200);
// コピー → 貼り付け(2 x 1) → サーバー
let c = await t.cell('orders', 'J10003', '担当') ?? null; if (!c) { await t.page.evaluate(() => document.querySelector('#orders .ssg-scroll-container').scrollBy(260, 0)); await sleep(300); }
c = await t.cell('orders', 'J10003', '備考') ?? await t.cell('orders', 'J10003', '担当'); console.log('c', c);
await longOn('J10003', '担当'); await t.press('bar', 'コピー'); await longOn('J10006', '担当'); await t.press('bar', '貼り付け'); await sleep(800);
check('貼り付けがサーバーへ', (await t.page.evaluate(() => [window.__app.db[2].rep, window.__app.db[5].rep])).join() === '高橋,高橋', await t.page.evaluate(() => [window.__app.db[2].rep, window.__app.db[5].rep]));
// serverSide に元に戻すは並ぶか
await longOn('J10006', '担当'); await t.press('bar', 'ほかの操作'); await sleep(400); sh = await t.sheet(); console.log(sh.items.map((i) => i.t + (i.dis ? '(x)' : '')).join(' | ')); await t.shot('04-ss-sheet'); await t.tap(200, 60); await sleep(300); check('外側で閉じる', !(await t.sheet()));
// 固定列・編集できない列
await longOn('J10006', '受注番号'); console.log('編集できない列のバー', (await t.bar())?.items.map((i) => i.t + (i.dis ? '(x)' : ''))); await t.shot('04-ro-bar'); await t.tap(200, 60); await sleep(200);
// 保存のダイアログ / 検索欄 / タブ
await longOn('J10006', '担当'); check('バー', !!(await t.bar())); const sv = await t.page.locator('#save').boundingBox(); await t.tap(sv.x + sv.width / 2, sv.y + sv.height / 2); check('バーを開いたまま保存ボタン', await t.page.locator('#dialog').count() === 1); check('バーは閉じた', !(await t.bar())); await t.shot('04-dialog'); console.log('ダイアログの後ろのつまみ', (await t.handles()).filter((h) => /handle--(start|end)/.test(h.c)).length);
const dc = await t.page.locator('#dialog-close').boundingBox(); await t.tap(dc.x + 20, dc.y + 20);
await longOn('J10006', '担当'); await t.press('bar', 'ほかの操作'); await sleep(300); const sb = await t.page.locator('#search').boundingBox(); await t.tap(sb.x + 40, sb.y + 20); await sleep(300); console.log('シート中に検索欄: sheet', !!(await t.sheet()), 'focus', await t.page.evaluate(() => document.activeElement.id));
await t.tap(sb.x + 40, sb.y + 20); await t.page.keyboard.type('みなと'); await sleep(1300); console.log(await t.page.evaluate(() => window.__app.orders.current.getRowCounts())); 
const tb = await t.page.locator('#tab-summary').boundingBox(); await t.tap(tb.x + 20, tb.y + 20); await sleep(200); check('タブで表が外れる', await t.page.locator('#summary').count() === 1 && !(await t.bar()) && !(await t.sheet()));
console.log(t.page.logs); await done(b);
