const { open } = require('./lib.cjs')
;(async () => {
  const { browser, page } = await open('n=200&f=find')
  await page.mouse.click(600, 300)
  await page.keyboard.press('Control+h'); await page.waitForTimeout(400)
  console.log(await page.evaluate(() => document.querySelector('.ssg-find-bar').outerHTML.replace(/class="[^"]*"/g, (m) => m).slice(0, 3000)))
  await browser.close()
})()
