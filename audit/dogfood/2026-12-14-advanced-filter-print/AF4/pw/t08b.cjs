const { open, sleep, waitIdle } = require('./helpers.cjs')
;(async () => {
  const { browser, page } = await open()
  await sleep(2000)
  await page.click('[data-testid=open-adv]'); await sleep(500)
  console.log(await page.evaluate(() => { let e = document.querySelector('.ssg-advanced-filter'); const out = []; while (e && e !== document.body) { out.push(e.tagName + '.' + e.className + (e.getAttribute('role') ? '[role=' + e.getAttribute('role') + ']' : '')); e = e.parentElement } return out.join('\n') }))
  console.log(await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.textContent.trim() === 'すべてクリア').map(b => b.className + ' disabled=' + b.disabled).join('\n')))
  await browser.close()
})()
