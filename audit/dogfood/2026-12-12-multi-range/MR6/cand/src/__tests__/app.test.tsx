// @vitest-environment jsdom
// アプリ(受注明細)を multibar の構成で描き、自前の下部バーと「範囲を読む」を確かめる
import { beforeAll, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing'

beforeAll(() => {
  installJsdomLayoutStubs()
  window.history.replaceState(null, '', '/?mode=multibar&n=40')
})

const cell = (r: number, key: string) => {
  const el = document.querySelector<HTMLElement>(`[data-pane="center"].ssg-body-row[data-row-index="${r}"] [data-ssg-col-key="${key}"]`)
  if (!el) throw new Error(`cell ${r},${key} が無い`)
  return el
}

it('自前の下部バーに範囲が出て、「範囲を読む」で範囲ごとの行数が取れる', async () => {
  const { App } = await import('../App')
  const user = userEvent.setup()
  render(<App />)
  await user.click(cell(1, 'qty'))
  await user.keyboard('{Shift>}')
  await user.click(cell(3, 'price'))
  await user.keyboard('{/Shift}{Control>}')
  await user.click(cell(6, 'item'))
  await user.click(screen.getByRole('columnheader', { name: /^状態/ }))
  await user.keyboard('{/Control}')
  expect(screen.getByTestId('my-bar').textContent).toBe('範囲 3 個: (2,5)〜(4,6) / (7,4)〜(7,4) / 列 10〜10')
  await user.click(screen.getByTestId('read-ranges'))
  const entry = window.__log.findLast((e) => e.t === 'ranges') as { perRange: number[] } | undefined
  expect(entry?.perRange).toEqual([3, 1, 40])
  expect(screen.getByTestId('message').textContent).toBe('範囲 3 個')
  // Delete はすべての範囲(列の範囲は表全体の行)。編集できない列(金額)は飛ばす
  await user.click(cell(6, 'item')) // 普通のクリックは足した範囲を外す
  expect(screen.getByTestId('my-bar').textContent).toBe('範囲 1 個: (7,4)〜(7,4)')
})
