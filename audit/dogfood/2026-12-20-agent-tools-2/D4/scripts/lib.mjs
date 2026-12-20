// Playwright の共通部分。AI の代わりに window.agentTools.execute を呼ぶ。
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

export const BASE = process.env.D4_BASE ?? 'http://localhost:5304'

export async function open(path = '/', { viewport = { width: 1280, height: 860 }, beforeGoto } = {}) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const consoleMessages = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') consoleMessages.push({ type: msg.type(), text: msg.text() })
  })
  page.on('pageerror', (err) => consoleMessages.push({ type: 'pageerror', text: String(err) }))
  if (beforeGoto) await beforeGoto(page)
  await page.goto(BASE + path)
  return { browser, context, page, consoleMessages }
}

export async function waitHandle(page, timeout = 15000) {
  await page.waitForFunction(() => window.__app && window.__app.grid() !== null, null, { timeout })
}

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

export async function settle(page, ms = 1500) {
  await page.waitForTimeout(ms)
}