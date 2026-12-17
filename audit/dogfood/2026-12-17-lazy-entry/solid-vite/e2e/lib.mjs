// 点検のスクリプトの共通部分。
import { createRequire } from 'node:module'
const require = createRequire('/home/user/spreadsheet-grid/package.json')
const { chromium } = require('playwright')

export const BASE = process.env.BASE ?? 'http://localhost:4303'

export async function open(path = '/', { width = 1400, height = 900 } = {}) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width, height } })
  const page = await context.newPage()
  const consoleMsgs = []
  const errors = []
  const requests = []
  page.on('console', (m) => consoleMsgs.push({ type: m.type(), text: m.text() }))
  page.on('pageerror', (e) => errors.push(String(e && e.stack ? e.stack : e)))
  page.on('request', (r) => {
    const u = r.url()
    if (/\.(m?js|jsx|tsx|ts)(\?|$)/.test(u) || u.includes('/@fs/') || u.includes('node_modules')) requests.push(u)
  })
  await page.goto(BASE + path)
  return { browser, context, page, consoleMsgs, errors, requests }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function waitGrid(page, timeout = 30000) {
  await page.waitForSelector('.ssg-root [role="row"][aria-rowindex]', { timeout })
}

export function short(url) {
  return url.replace(/^https?:\/\/[^/]+/, '').replace(/\?v=[^&]+/, '').replace(/.*node_modules\//, 'nm/')
}

// Solid の開発時の知らせ(英大文字の名前)と警告とエラーを拾う
export function solidNotices(msgs) {
  return msgs.filter((m) => m.type === 'warning' || m.type === 'error' || /[A-Z]{3,}_[A-Z_]{3,}/.test(m.text))
}