// 開発時の警告: NODE_ENV=development npx vite --port 5304 で動かしてから
require('./lib.cjs')(5304, async (h) => {
  const { p, logs, click, key, val } = h
  await p.goto('http://localhost:5304/?v=cell'); await p.waitForSelector('[role=gridcell]', { timeout: 20000 })
  h.info('開いたとき', logs.filter((l) => l.includes('preadsheet'))); logs.length = 0
  for (const [r, c] of [[1, 'owner'], [2, 'owner'], [1, 'approver'], [1, 'labels'], [1, 'assignee']]) await h.paste(r, c, 'x')
  console.log(logs.join('\n--\n')); h.eq('列ごとに 1 回', logs.length, 3)
  await h.open('cell'); logs.length = 0
  await click(1, 'owner'); await key('Control+c'); await click(3, 'owner'); await key('Control+v'); h.info('空の担当へコピー', [await val(3, 'owner'), await h.text(3, 'owner')])
  h.info('そのときの警告', logs)
  h.info('CSV', (await p.evaluate(() => window.grid.current.exportCsv())).split('\n')[1])
})
