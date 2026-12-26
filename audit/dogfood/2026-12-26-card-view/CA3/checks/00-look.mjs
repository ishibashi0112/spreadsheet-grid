import { launch, open, sleep } from './lib.mjs'
const b = await launch()
const s = await open(b)
await s.shot('00-list'); 
await s.tapEl(s.card('送風機 01')); await sleep(500); await s.shot('00-form')
console.log(await s.form())
console.log(await s.page.evaluate(() => document.querySelector('.ssg-card-form').outerHTML.slice(0, 7000)))
console.log(s.errors)
await b.close()