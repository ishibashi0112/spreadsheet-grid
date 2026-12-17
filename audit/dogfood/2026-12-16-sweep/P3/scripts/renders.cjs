// 縦に 72px のスクロール 20 回で、行の部品(圧縮しないビルドの関数名)が何回描き直されたか
// と、spanStickyTop などの props がスクロールごとに変わるか
const { open, settle } = require('./lib.cjs')
;(async () => {
  const [url, label, rowName] = process.argv.slice(2)
  const { browser, page } = await open(url)
  await page.addInitScript((rowName) => {
    window.__renders = { on: false, row: 0, mount: 0, commits: 0, props: {} }; const seen = new WeakSet()
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true, renderers: new Map(), inject(r) { this.renderers.set(1, r); return 1 },
      onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, checkDCE() {},
      onCommitFiberRoot(id, root) {
        const R = window.__renders; if (!R.on) return; R.commits++
        const stack = [root.current]
        while (stack.length) {
          const f = stack.pop()
          const t = f.type
          if (t && typeof t === 'function' && t.name === rowName && !seen.has(f.memoizedProps)) {
            seen.add(f.memoizedProps); R.row++
            const a = f.alternate
            if (!a) R.mount++
            if (a) for (const k of Object.keys(f.memoizedProps)) if (f.memoizedProps[k] !== a.memoizedProps[k]) R.props[k] = (R.props[k] || 0) + 1
          }
          if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling)
        }
      },
    }
  }, rowName)
  await page.goto(url)
  await page.locator('.ssg-body-cell[data-ssg-col-key="temp"]').nth(3).waitFor({ timeout: 180000 })
  await settle(page, 5); await page.waitForTimeout(1500)
  const b = await page.locator('.ssg-body-cell[data-ssg-col-key="temp"]').nth(3).boundingBox()
  await page.mouse.move(b.x, b.y + 200)
  await page.evaluate(() => { window.__renders.on = true })
  for (let i = 0; i < 20; i++) { await page.mouse.wheel(0, 72); await page.waitForTimeout(80) }
  await settle(page, 3)
  const r = await page.evaluate(() => { window.__renders.on = false; return window.__renders })
  const top = Object.entries(r.props).sort((a, b) => b[1] - a[1]).slice(0, 8)
  console.log(label, JSON.stringify({ commits: r.commits, rowRenders: r.row, mounts: r.mount, changedProps: top }))
  await browser.close()
})()
