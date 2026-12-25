import { open, w, done, cell, ck } from './lib.mjs'
import fs from 'node:fs'
const M = '/tmp/audit28/v4-react/src/HmrGrid.tsx', o = fs.readFileSync(M, 'utf8')
const p = await open('', { path: 'http://127.0.0.1:5360/hmr.html' }); await w(p, 2500); let nav = 0; p.on('framenavigated', () => nav++)
await cell(p, 'a2', 'name').click(); await p.keyboard.type('X'); await p.keyboard.press('Enter')
await cell(p, 'a1', 'name').dblclick(); await p.keyboard.type('HM')
const st = () => p.evaluate(() => [document.querySelector('#v').textContent, document.activeElement.tagName, document.activeElement.value, document.querySelectorAll('.ssg-root').length])
try { fs.writeFileSync(M, o.replace('MARK0', 'MARK1')); await w(p, 2000); console.log('JSX だけ', await st(), 'reload', nav, p.errs.slice(0, 2)); await p.keyboard.press('Enter'); await w(p, 200); console.log(await cell(p, 'a1', 'name').innerText(), await cell(p, 'a2', 'name').innerText())
  await cell(p, 'a3', 'name').click({ button: 'right' }); await w(p, 200); fs.writeFileSync(M, o.replace('MARK0', 'MARK2').replace('width: 160', 'width: 260')); await w(p, 2000); console.log('列も', await st(), await p.locator('[role=menu]').count()); await p.keyboard.press('Escape'); await w(p, 200); ck('メニューは Esc で閉じる', await p.locator('[role=menu]').count() === 0); console.log((await cell(p, 'a1', 'name').boundingBox()).width, await cell(p, 'a2', 'name').innerText(), 'reload', nav, p.errs.slice(0, 2)); await cell(p, 'a4', 'name').click(); await p.keyboard.type('Z'); await p.keyboard.press('Enter'); ck('打てる', (await cell(p, 'a4', 'name').innerText()) === 'Z'); await p.keyboard.press('Control+z'); await w(p, 150); ck('元に戻す', (await cell(p, 'a4', 'name').innerText()) === 'n4') } finally { fs.writeFileSync(M, o) }
await done()