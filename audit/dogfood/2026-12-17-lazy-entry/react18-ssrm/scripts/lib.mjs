import { createRequire } from 'node:module'
const require = createRequire('/home/user/spreadsheet-grid/package.json')
const { chromium } = require('playwright')

export const URL = process.env.APP_URL ?? 'http://localhost:4304/'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export const step = { name: 'load' }
export async function open({ routes, viewport = { width: 1400, height: 1000 } } = {}) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL })
  const page = await context.newPage()
  const consoleMessages = []
  page.on('console', (msg) => {
    consoleMessages.push({ step: step.name, type: msg.type(), text: msg.text().slice(0, 600) })
  })
  page.on('pageerror', (err) => consoleMessages.push({ step: step.name, type: 'pageerror', text: String(err).slice(0, 600) }))
  if (routes) await routes(page)
  await page.goto(URL)
  return { browser, context, page, consoleMessages }
}

export function interesting(consoleMessages) {
  return consoleMessages.filter(
    (m) => (m.type === 'error' || m.type === 'warning' || m.type === 'pageerror') && !m.text.includes('[vite]') && !m.text.includes('Download the React DevTools'),
  )
}

export async function waitForGrid(page, testId, timeout = 15000) {
  await page.waitForFunction(
    (id) => {
      const root = document.querySelector(`[data-testid=${id}] .ssg-root`)
      if (!root) return false
      return root.querySelectorAll('[role=gridcell]').length > 0 && !root.closest('[inert]')
    },
    testId,
    { timeout },
  )
}

export const appLog = (page) => page.evaluate(() => window.__app.log.map((e) => `${e.t} ${e.table} ${e.type} ${e.detail === undefined ? '' : JSON.stringify(e.detail)}`))

// 表のルート要素に印を付ける(作り直されたら印が消える)
export async function markRoot(page, testId) {
  return page.evaluate((id) => {
    const root = document.querySelector(`[data-testid=${id}] .ssg-root`)
    if (!root) return false
    root.dataset.dogfoodMark = String(Date.now())
    window.__marked = window.__marked ?? {}
    window.__marked[id] = root
    return true
  }, testId)
}
export async function rootSame(page, testId) {
  return page.evaluate((id) => {
    const now = document.querySelector(`[data-testid=${id}] .ssg-root`)
    const before = window.__marked?.[id]
    return { same: now === before, beforeConnected: before?.isConnected ?? null, hasMark: now?.dataset.dogfoodMark !== undefined }
  }, testId)
}

export async function cell(page, testId, rowIdx, colKey) {
  // aria-rowindex は見出しを含む通し番号。行の番号(0 始まり)で探す
  return page.locator(`[data-testid=${testId}] [role=row][data-row-index="${rowIdx}"] [data-ssg-col-key="${colKey}"]`).first()
}
