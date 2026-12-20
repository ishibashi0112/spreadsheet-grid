// Playwright の共通部分。AI の代わりに window.agentTools.execute を呼ぶ。
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

export const BASE = process.env.D4_BASE ?? 'http://localhost:5314'

export async function open(path = '/', { viewport = { width: 1280, height: 860 }, launch = {} } = {}) {
  const browser = await chromium.launch(launch)
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const consoleMessages = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') consoleMessages.push({ type: msg.type(), text: msg.text().slice(0, 600) })
  })
  page.on('pageerror', (err) => consoleMessages.push({ type: 'pageerror', text: String(err) }))
  const t0 = Date.now()
  await page.goto(BASE + path)
  return { browser, context, page, consoleMessages, t0 }
}

export async function waitHandle(page, timeout = 15000) {
  await page.waitForFunction(() => window.__app && window.__app.grid() !== null, null, { timeout })
}

// 道具を呼ぶ(結果と時間)
export function call(page, name, input) {
  return page.evaluate(async ([n, i]) => {
    const t0 = performance.now()
    const out = await window.agentTools.execute(n, i)
    return { ms: Math.round(performance.now() - t0), out }
  }, [name, input])
}

export const short = (value, max = 1500) => {
  const text = JSON.stringify(value) ?? String(value)
  return text.length > max ? text.slice(0, max) + `…(${text.length})` : text
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 画面に描いた行(中央のペイン)の品番の並び
export async function visibleCodes(page) {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-pane="left"].ssg-body-row'))
      .map((row) => ({ top: row.getBoundingClientRect().top, key: row.getAttribute('data-row-key'), text: row.textContent }))
      .sort((a, b) => a.top - b.top)
      .map((r) => r.text),
  )
}

export async function activeCell(page) {
  return page.evaluate(() => {
    const g = window.__app.grid()
    return g ? { active: g.getState?.().activeCell ?? null } : null
  })
}