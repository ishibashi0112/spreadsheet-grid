import { launch, BASE, doOp } from './run.mjs';
const { browser, context } = await launch();
const page = await context.newPage();
await page.goto(`${BASE}?cfg=${encodeURIComponent(process.argv[2])}`);
await page.waitForFunction(() => window.__ready === true && window.__v3.grid());
for (const op of JSON.parse(process.argv[3] ?? '[]')) { console.log(JSON.stringify(await doOp(page, op))); await page.waitForTimeout(80); }
console.log(await page.evaluate(process.argv[4] ?? '1'));
await page.screenshot({ path: '/tmp/audit28/v3-peek.png' });
await browser.close();