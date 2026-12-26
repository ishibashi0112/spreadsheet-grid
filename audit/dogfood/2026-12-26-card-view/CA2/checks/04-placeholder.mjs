import { run, open } from './lib.mjs'
await run('04', async (b) => {
  for (const q of ['?screen=quotes&view=cards', '?screen=quotes&view=table']) {
    const S = await open(b, q)
    console.log(q, await S.page.evaluate(() => [...document.querySelectorAll('.ssg-root input, .ssg-shell input')].filter((i) => i.placeholder).map((i) => [i.className, i.placeholder, i.value, getComputedStyle(i).color, getComputedStyle(i, '::placeholder').color, getComputedStyle(i, '::placeholder').opacity])))
    await S.context.close()
  }
})