import { open } from './lib.mjs';
const mod = 'Control';
const t = await open(process.env.URL ?? 'http://127.0.0.1:7412/', { colorScheme: process.env.DARK ? 'dark' : 'light' });
const { page, press, type, say, live, ok, wait, axe } = t;
const JA = /[\u3000-\u30ff\u4e00-\u9fff]/;
// 支援技術に伝わる言葉の中に日本語が残っていないか(名前・説明・値の全部)。
const cdp = await page.context().newCDPSession(page);
const jaIn = async () => { const { nodes } = await cdp.send('Accessibility.getFullAXTree'); return [...new Set(nodes.flatMap((n) => [n.name?.value, n.description?.value, ...(n.properties ?? []).map((p) => p.value.value)]).filter((x) => typeof x === 'string' && JA.test(x)))].slice(0, 8); };
const english = async (label) => { const found = await jaIn(); ok(`English only: ${label}`, found.length === 0, found); };
const row = (id) => page.evaluate((k) => window.rows().find((r) => r.id === k), id);
const until = async (re, key, max = 30) => { for (let i = 0; i < max; i += 1) { const s = await say(); if (re.test(s.name)) return s; await press(key); } return say(); };
await axe('start'); await english('start');
await press('Tab'); let s; for (let i = 0; i < 6; i += 1) { await press('Tab'); s = await say(); if (s.inGrid && s.role === 'group') break; }
ok('Tab enters "Work plan"', s.name === 'Work plan', s);
await press('ArrowRight'); s = await say(); ok('tree cell: name, open state', /Survey/.test(s.name) && s.role === 'gridcell', s);
await press('Alt+Shift+ArrowUp'); await wait(150); s = await say(); ok('closed state is read', /collapsed|closed/i.test(`${s.name} ${s.description} ${s.expanded}`) || s.expanded === false, s);
await press('ArrowDown'); s = await say(); ok('next is Design', /Design/.test(s.name), s);
await press('ArrowUp', 'Alt+Shift+ArrowDown', 'ArrowDown'); await wait(150); s = await say(); ok('opened, level 2 is read', /Survey step 1/.test(s.name) && /2/.test(s.name + s.description), s);
// hours
await press('ArrowRight'); await type('7'); await press('Enter'); await wait(200); await press('ArrowUp'); s = await say();
ok('unsaved mark with the old value', (await row('Survey-1')).hours === 7 && /not saved|unsaved|before/i.test(s.description), s);
ok('app status', (await live()).some((x) => /1 cells are not saved/.test(x)));
// time list
await press('ArrowRight', 'Enter'); await wait(300); s = await say(); ok('time editor name', /Start/.test(s.name) || s.role === 'option', s);
await english('time list'); await axe('time list', { rules: { 'aria-required-children': { enabled: false } } }); await press('ArrowDown', 'Enter'); await wait(200); ok('time changed', (await row('Survey-1')).start !== '10:30', await row('Survey-1'));
// people
await press('ArrowUp'); s = await say(); if (!/Survey-1|Ann|People/.test(s.text)) await press('ArrowRight');
s = await say(); await press('Enter'); await wait(300); s = await say(); ok('people editor: the box has the column name, the option is read', s.role === 'option' && /People/.test(await page.evaluate(() => document.activeElement.getAttribute('aria-label') ?? '')), s);
await english('people'); await axe('people', { rules: { 'aria-required-children': { enabled: false } } }); await type('Dan'); await wait(150); await press('Enter', 'Enter'); await wait(250);
ok('Dan is added', (await row('Survey-1')).people.includes('Dan'), await row('Survey-1'));
await press('ArrowUp'); s = await say(); ok('chips are read as names', /Ann.*Dan|Dan.*Ann/.test(s.name), s);
// check box
await press('ArrowRight'); s = await say(); ok('check state is read', /checked/i.test(s.name), s);
await press('Space'); await wait(120); const s2 = await say(); ok('Space changes it and it is read', s2.name !== s.name, s2);
// note by Shift+F2
await press('Shift+F2'); await wait(400); s = await say(); ok('note editor', s.role === 'textbox' && s.name !== '', s);
await english('note'); await axe('note'); await type('Ask Ben first'); await press(`${mod}+Enter`); await wait(250); s = await say();
ok('note is in the description', /Ask Ben first/.test(s.description), s);
// row check + column move
await press('Shift+Space', 'Space'); await wait(120); ok('row check is read', (await live()).some((x) => /checked/i.test(x)));
await press(`${mod}+Home`, 'ArrowRight', 'Alt+Shift+ArrowRight'); await wait(300); ok('column moved', (await live()).some((x) => /Hours/.test(x)), await page.evaluate(() => window.columns().map((c) => c.key)));
// revert by the menu (Hours of Survey step 1, now one column to the right)
await press('ArrowDown'); s = await say(); if (!/^7/.test(s.text)) await press('ArrowRight'); if (!/^7/.test((await say()).text)) await press('ArrowLeft', 'ArrowLeft'); await press('Shift+F10'); await wait(250); await english('context menu'); await axe('context menu'); s = await until(/Revert|Undo change|Discard/i, 'ArrowDown'); ok('menu has a way back', /Revert/i.test(s.name), s); await press('Enter'); await wait(200); ok('hours are back', (await row('Survey-1')).hours === 2, await row('Survey-1'));
// Orders
for (let i = 0; i < 30; i += 1) { await press('Tab'); s = await say(); if (s.role === 'group' && s.name === 'Orders') break; }
ok('Tab goes on to "Orders"', s.name === 'Orders', s);
await press('ArrowRight'); s = await say(); ok('group row: name, count, state', /East/.test(s.name) && /\d/.test(s.name), s);
await press('Enter'); await wait(200); s = await say(); ok('Enter toggles the group', s.role === 'gridcell', s);
await press(`${mod}+Home`, 'ArrowRight', 'ArrowUp'); await wait(100); s = await say(); ok('↑ goes to the filter row', /textbox|button|searchbox/.test(s.role) && /ilter/.test(s.name), s);
s = await until(/Amount/, 'Tab', 12); await live(); if (s.role !== 'textbox') { await press('Tab'); s = await say(); if (s.role !== 'textbox') { await press('Shift+Tab', 'Shift+Tab'); s = await say(); } }
ok('amount filter box', s.role === 'textbox' && /Amount/.test(s.name), s);
await type('abc'); await wait(500); s = await say(); ok('unreadable text: invalid and an example', (s.invalid === 'true' || s.invalid === true) && s.description !== '', s);
await press(`${mod}+a`); await type('>500'); await press('Enter'); await wait(900); ok('row count is read', (await live()).some((x) => /of/.test(x)));
await english('orders'); await axe('orders');
// pager
s = await until(/next page/i, 'Tab', 40); ok('pager button by Tab', /next page/i.test(s.name), s); await press('Enter'); await wait(300); ok('page range is read', (await live()).some((x) => /\d+.*\d+/.test(x)));
await axe('end'); await t.end();