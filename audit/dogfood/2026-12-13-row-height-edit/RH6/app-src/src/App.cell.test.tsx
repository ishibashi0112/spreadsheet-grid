// @vitest-environment jsdom
// 1.19.0 の書き方(セル単位)のテスト。同じテストを 1.19.0 と候補版で回して記録を比べる
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { writeFileSync } from 'node:fs'
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing'
import { preloadGridPopups } from '@ishibashi0112/spreadsheet-grid'
import { App } from './App'
import { log } from './log'

const VER = process.env.VT_VER ?? 'x'
beforeAll(async () => {
  installJsdomLayoutStubs()
  await preloadGridPopups()
})
afterEach(() => cleanup())

const dump = (name: string, container: HTMLElement) => {
  const rows = [...container.querySelectorAll<HTMLElement>('[data-pane="center"].ssg-body-row')]
    .slice(0, 12)
    .map((r) => [...r.querySelectorAll<HTMLElement>('.ssg-body-cell')].map((c) => `${c.getAttribute('data-ssg-col-key')}=${c.textContent}${c.getAttribute('aria-selected') === 'true' ? '[s]' : ''}${c.getAttribute('aria-invalid') === 'true' ? '[!]' : ''}`).join('|'))
  writeFileSync(
    `/tmp/dogfood-rh/RH6/out/vt-${VER}-${name}.json`,
    JSON.stringify({ log: log.splice(0).filter((e) => e.type !== 'onStateChange'), rows, active: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.className }, null, 1),
  )
}
const cellOf = (c: HTMLElement, r: number, k: string) => c.querySelector<HTMLElement>(`.ssg-body-row[data-row-index="${r}"] [data-ssg-col-key="${k}"]`)!

const setup = () => {
  log.splice(0)
  const user = userEvent.setup()
  const utils = render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  return { ...utils, user }
}

describe('セル単位(1.19.0 の書き方)', () => {
  it('edit-name', async () => {
    const { container, user } = setup()
    await user.dblClick(cellOf(container, 1, 'name'))
    const input = screen.getByRole('textbox', { name: '品名 を編集' })
    await user.clear(input)
    await user.type(input, 'ノート{Enter}')
    expect(within(container.querySelector('[data-pane="center"].ssg-body-row[data-row-index="1"]')!).getByText('ノート')).toBeTruthy()
    dump('edit-name', container)
  })
  it('edit-number-reject', async () => {
    const { container, user } = setup()
    await user.click(cellOf(container, 2, 'qty'))
    await user.keyboard('{Enter}')
    const qty = screen.getByRole('spinbutton', { name: '数量 を編集' })
    await user.clear(qty)
    await user.type(qty, '42{Tab}')
    await user.keyboard('{Enter}')
    const price = screen.getByRole('spinbutton', { name: '単価 を編集' })
    await user.clear(price)
    await user.type(price, '2000{Enter}')
    await act(async () => {})
    dump('edit-number-reject', container)
    await user.keyboard('{Escape}')
  })
  it('paste-copy-delete-undo', async () => {
    const { container, user } = setup()
    await user.click(cellOf(container, 0, 'name'))
    await user.paste('A\tねじ\nB\tばね')
    await act(async () => {})
    await user.click(cellOf(container, 3, 'name'))
    await user.keyboard('{Shift>}{ArrowDown}{ArrowRight}{/Shift}')
    await user.keyboard('{Control>}c{/Control}')
    const copied = await navigator.clipboard.readText()
    await user.keyboard('{Delete}')
    await act(async () => {})
    await user.keyboard('{Control>}z{/Control}')
    await act(async () => {})
    await user.keyboard('{Control>}y{/Control}')
    await act(async () => {})
    dump('paste-copy-delete-undo', container)
    expect(copied.split('\n').length).toBeGreaterThanOrEqual(2)
    writeFileSync(`/tmp/dogfood-rh/RH6/out/vt-${VER}-clip.txt`, copied)
  })
  it('context-menu-insert', async () => {
    const { container, user } = setup()
    await user.click(cellOf(container, 4, 'name'))
    fireEvent.contextMenu(cellOf(container, 4, 'name'))
    await user.click(await screen.findByRole('menuitem', { name: '下に行を挿入' }))
    await act(async () => {})
    dump('context-menu-insert', container)
  })
  it('custom-editor-and-checkbox', async () => {
    const { container, user } = setup()
    await user.dblClick(cellOf(container, 5, 'memo'))
    const memo = screen.getByRole('textbox', { name: 'メモ を編集' })
    await user.clear(memo)
    await user.type(memo, '確認済み{Enter}')
    await act(async () => {})
    await user.click(cellOf(container, 6, 'done'))
    await user.keyboard(' ')
    await act(async () => {})
    dump('custom-editor-and-checkbox', container)
  })
  it('find-replace-newrow', async () => {
    const { container, user } = setup()
    await user.click(cellOf(container, 0, 'name'))
    await act(async () => {
      ;(window.__grid as { focusNewRow: () => void }).focusNewRow()
    })
    await user.keyboard('Gear')
    await user.keyboard('{Enter}')
    await act(async () => {})
    await waitFor(() => expect(log.some((e) => e.type === 'onRowsChange')).toBe(true))
    dump('find-replace-newrow', container)
  })
})
