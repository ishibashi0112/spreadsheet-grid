import { launch, open, done } from './lib.mjs'
const b = await launch()
const { page } = await open('tab=shift')
console.log(await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row')].slice(0,3).map(e=>e.outerHTML.slice(0,300)).join('\n')))
await done(b)
