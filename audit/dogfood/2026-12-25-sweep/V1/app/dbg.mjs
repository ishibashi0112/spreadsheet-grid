import { chromium } from 'playwright-core';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
for (const u of ['http://127.0.0.1:5300/','http://127.0.0.1:5301/']) {
const p = await b.newPage();
p.on('console', m => console.log('C', m.text().slice(0,300))); p.on('pageerror', e => console.log('P', e.message.slice(0,300))); p.on('requestfailed', r => console.log('F', r.url(), r.failure()?.errorText)); p.on('response', r => { if (r.status()>=400) console.log('R', r.status(), r.url()); });
await p.goto(u); await p.waitForTimeout(12000); console.log(u, await p.evaluate(() => window.ready));
}
await b.close();