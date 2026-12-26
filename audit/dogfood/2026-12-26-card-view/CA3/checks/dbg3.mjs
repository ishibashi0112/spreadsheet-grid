import { launch, open } from './lib.mjs'
const b = await launch()
for (const base of ['http://localhost:7231/', 'http://localhost:7230/']) { const s = await open(b, { s: 'c', base, query: process.argv[2] ?? '' }).catch((e) => console.log(base, e.message.slice(0, 80))); if (!s) continue; console.log(base, s.errors.map((x) => x.slice(0, 900)), await s.page.evaluate(() => [document.querySelectorAll('.ssg-card').length, document.getElementById('root').innerHTML.length])); await s.context.close() }
await b.close()