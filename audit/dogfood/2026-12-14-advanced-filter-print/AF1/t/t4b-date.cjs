const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<input type="date" id="d"><script>d.addEventListener("input",()=>console.log("input",d.value));d.addEventListener("change",()=>console.log("change",d.value))</script>');
  page.on('console', (m) => console.log('pg', m.text()));
  await page.click('#d', { position: { x: 8, y: 8 } });
  await page.keyboard.type('03012026');
  console.log('plain', await page.inputValue('#d'));
  await browser.close();
})();
