// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing'
import type { GridRowEditStopParams } from '@ishibashi0112/spreadsheet-grid'
import { Inventory, getRowHeight, validateRow } from './Inventory'
import { createParts, type Part } from '../data'

beforeAll(() => {
  installJsdomLayoutStubs()
})
afterEach(() => cleanup())

const setup = (rows: Part[] = createParts(30)) => {
  const onRowsChangeSpy = vi.fn<(rows: Part[]) => void>()
  const onRowEditStop = vi.fn<(p: GridRowEditStopParams<Part>) => void>()
  const onSave = vi.fn<(rows: Part[]) => void>()
  const user = userEvent.setup()
  const utils = render(
    <StrictMode>
      <Inventory initialRows={rows} onRowsChangeSpy={onRowsChangeSpy} onRowEditStop={onRowEditStop} onSave={onSave} />
    </StrictMode>,
  )
  return { ...utils, rows, user, onRowsChangeSpy, onRowEditStop, onSave }
}

// 中央のペインの行(行番号は左のペイン)
const centerRow = (container: HTMLElement, rowIndex: number) =>
  container.querySelector<HTMLElement>(`[data-pane="center"].ssg-body-row[data-row-index="${rowIndex}"]`)!
const cellOf = (container: HTMLElement, rowIndex: number, key: string) =>
  container.querySelector<HTMLElement>(`.ssg-body-row[data-row-index="${rowIndex}"] [data-ssg-col-key="${key}"]`)!

describe('getRowHeight', () => {
  it('行ごとの高さで描く(関数の単体と描いた行)', () => {
    const rows = createParts(30)
    const { container } = setup(rows)
    for (let i = 0; i < 10; i++) {
      const expected = getRowHeight(rows[i], { rowIndex: i, rowKey: rows[i].id }) ?? 36
      const el = centerRow(container, i)
      expect(el, `row ${i}`).toBeTruthy()
      // 高さは style.height に入る?(ドキュメントには書いていない)
      expect(el.style.height, `row ${i} memo=${rows[i].memo.length}`).toBe(`${expected}px`)
    }
  })
})

describe('editMode="row"', () => {
  it('ダブルクリックで行の編集が始まり、帯が出る', async () => {
    const { container, user } = setup()
    await user.dblClick(cellOf(container, 1, 'name'))
    const input = screen.getByRole('textbox', { name: '品名 を編集' })
    expect(input).toHaveProperty('value', createParts(30)[1].name)
    const strip = screen.getByRole('group', { name: '行の編集' })
    expect(within(strip).getByRole('button', { name: '保存' })).toBeTruthy()
    expect(within(strip).getByRole('button', { name: '取消' })).toBeTruthy()
    expect(centerRow(container, 1).classList.contains('ssg-body-row--row-editing')).toBe(true)
  })

  it('Tab で右の欄へ移り、Enter で 1 回だけ保存する', async () => {
    const { container, user, onRowsChangeSpy, onRowEditStop, rows } = setup()
    await user.dblClick(cellOf(container, 1, 'name'))
    const name = screen.getByRole('textbox', { name: '品名 を編集' })
    await user.clear(name)
    await user.type(name, '六角ボルト')
    await user.keyboard('{Tab}') // 分類(select)
    expect(screen.getByRole('combobox', { name: '分類 を編集' })).toBeTruthy()
    await user.keyboard('{Tab}') // 数量(number)
    const qty = screen.getByRole('spinbutton', { name: '数量 を編集' })
    await user.clear(qty)
    await user.type(qty, '12')
    expect(onRowsChangeSpy).not.toHaveBeenCalled() // 保存までは rows を変えない
    await user.keyboard('{Enter}')
    await waitFor(() => expect(onRowsChangeSpy).toHaveBeenCalledTimes(1))
    const saved = onRowsChangeSpy.mock.calls[0][0][1]
    expect(saved).toMatchObject({ id: rows[1].id, name: '六角ボルト', qty: 12 })
    expect(onRowEditStop).toHaveBeenCalledTimes(1)
    expect(onRowEditStop.mock.calls[0][0]).toMatchObject({ reason: 'save', changed: true, rowKey: rows[1].id, rowIndex: 1 })
    expect(screen.queryByRole('group', { name: '行の編集' })).toBeNull()
    expect(within(centerRow(container, 1)).getByText('六角ボルト')).toBeTruthy()
  })

  it('Esc で行の直しをすべて捨てる(onRowsChange は呼ばない)', async () => {
    const { container, user, onRowsChangeSpy, onRowEditStop, rows } = setup()
    await user.dblClick(cellOf(container, 2, 'name'))
    const name = screen.getByRole('textbox', { name: '品名 を編集' })
    await user.clear(name)
    await user.type(name, 'X')
    await user.keyboard('{Tab}{Tab}')
    const qty = screen.getByRole('spinbutton', { name: '数量 を編集' })
    await user.clear(qty)
    await user.type(qty, '7')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(onRowEditStop).toHaveBeenCalledTimes(1))
    expect(onRowEditStop.mock.calls[0][0]).toMatchObject({ reason: 'cancel', changed: true })
    expect(onRowsChangeSpy).not.toHaveBeenCalled()
    expect(within(centerRow(container, 2)).getByText(rows[2].name)).toBeTruthy()
  })

  it('検査を通らなければ保存せず、帯にメッセージ・欄に aria-invalid', async () => {
    const { container, user, onRowsChangeSpy } = setup()
    await user.dblClick(cellOf(container, 3, 'name'))
    const name = screen.getByRole('textbox', { name: '品名 を編集' })
    await user.clear(name)
    await user.keyboard('{Enter}')
    const strip = screen.getByRole('group', { name: '行の編集' })
    expect(within(strip).getByRole('status').textContent).toContain('品名: 品名は必須です')
    const cell = cellOf(container, 3, 'name')
    expect(cell.getAttribute('aria-invalid')).toBe('true')
    expect(cell.classList.contains('ssg-body-cell--row-edit-error')).toBe(true)
    expect(onRowsChangeSpy).not.toHaveBeenCalled()
    // 最初のエラーの欄が開いている
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: '品名 を編集' }))
    // 直すと赤い枠が消える(打つたびに見直す)
    await user.type(screen.getByRole('textbox', { name: '品名 を編集' }), 'ナット')
    await waitFor(() => expect(cellOf(container, 3, 'name').getAttribute('aria-invalid')).toBeNull())
    await user.keyboard('{Enter}')
    await waitFor(() => expect(onRowsChangeSpy).toHaveBeenCalledTimes(1))
  })

  it('行の全体のエラーは帯の先頭に出る(validateRow の単体も)', async () => {
    const big = { ...createParts(1)[0], qty: 1000, price: 1000 }
    expect(validateRow(big)).toBe('金額(数量 × 単価)が 100,000 を超えています')
    const { container, user, onRowsChangeSpy } = setup()
    await user.dblClick(cellOf(container, 4, 'qty'))
    const qty = screen.getByRole('spinbutton', { name: '数量 を編集' })
    await user.clear(qty)
    await user.type(qty, '999')
    await user.keyboard('{Enter}')
    const strip = screen.getByRole('group', { name: '行の編集' })
    expect(within(strip).getByRole('status').textContent).toContain('金額(数量 × 単価)が 100,000 を超えています')
    expect(onRowsChangeSpy).not.toHaveBeenCalled()
  })

  it('「サーバーへ保存」は stopRowEdit() が false なら送らない / 通れば送る', async () => {
    const { container, user, onRowsChangeSpy, onSave } = setup()
    await user.dblClick(cellOf(container, 5, 'name'))
    await user.clear(screen.getByRole('textbox', { name: '品名 を編集' }))
    await user.click(screen.getByRole('button', { name: 'サーバーへ保存' }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByText('直すところがあるので保存できません')).toBeTruthy()
    await user.type(screen.getByRole('textbox', { name: '品名 を編集' }), 'ワッシャー')
    await user.click(screen.getByRole('button', { name: 'サーバーへ保存' }))
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    expect(onRowsChangeSpy).toHaveBeenCalledTimes(1)
    // stopRowEdit() の中で呼ばれた onRowsChange の行を送る
    expect(onSave.mock.calls[0][0][5].name).toBe('ワッシャー')
  })

  it('「編集をやめる」(stopRowEdit({ cancel: true }))で取り消す', async () => {
    const { container, user, onRowsChangeSpy, onRowEditStop } = setup()
    await user.dblClick(cellOf(container, 6, 'name'))
    await user.type(screen.getByRole('textbox', { name: '品名 を編集' }), 'Z')
    await user.click(screen.getByRole('button', { name: '編集をやめる' }))
    await waitFor(() => expect(onRowEditStop).toHaveBeenCalledTimes(1))
    expect(onRowEditStop.mock.calls[0][0].reason).toBe('cancel')
    expect(onRowsChangeSpy).not.toHaveBeenCalled()
  })

  it('帯の「保存」ボタンで保存する', async () => {
    const { container, user, onRowsChangeSpy } = setup()
    await user.dblClick(cellOf(container, 10, 'name'))
    await user.type(screen.getByRole('textbox', { name: '品名 を編集' }), 'Y')
    await user.click(within(screen.getByRole('group', { name: '行の編集' })).getByRole('button', { name: '保存' }))
    await waitFor(() => expect(onRowsChangeSpy).toHaveBeenCalledTimes(1))
  })

  it('前から検査を通らない行(行 7)は、品名だけ直しても保存できない', async () => {
    const { container, user, onRowsChangeSpy } = setup()
    await user.dblClick(cellOf(container, 7, 'name'))
    await user.type(screen.getByRole('textbox', { name: '品名 を編集' }), 'Y')
    await user.click(within(screen.getByRole('group', { name: '行の編集' })).getByRole('button', { name: '保存' }))
    const strip = screen.getByRole('group', { name: '行の編集' })
    expect(within(strip).getByRole('status').textContent).toContain('100,000 を超えています')
    expect(onRowsChangeSpy).not.toHaveBeenCalled()
    // 行の全体のエラーで留まったとき、開く欄は?(記録)
    console.log('row-level error: focus =', document.activeElement?.getAttribute('aria-label'))
  })

  it('表の外の入力欄を押すと保存する', async () => {
    const { container, user, onRowsChangeSpy } = setup()
    await user.dblClick(cellOf(container, 8, 'name'))
    await user.type(screen.getByRole('textbox', { name: '品名 を編集' }), 'W')
    await user.click(screen.getByRole('textbox', { name: '外の入力欄' }))
    await waitFor(() => expect(onRowsChangeSpy).toHaveBeenCalledTimes(1))
  })

  it('保存した後の Ctrl+Z で行ごと戻す', async () => {
    const { container, user, onRowsChangeSpy, rows } = setup()
    await user.dblClick(cellOf(container, 9, 'name'))
    const name = screen.getByRole('textbox', { name: '品名 を編集' })
    await user.clear(name)
    await user.type(name, 'AAA{Tab}')
    await user.keyboard('{Tab}')
    const qty = screen.getByRole('spinbutton', { name: '数量 を編集' })
    await user.clear(qty)
    await user.type(qty, '3{Enter}')
    await waitFor(() => expect(onRowsChangeSpy).toHaveBeenCalledTimes(1))
    await user.keyboard('{Control>}z{/Control}')
    await waitFor(() => expect(onRowsChangeSpy).toHaveBeenCalledTimes(2))
    expect(onRowsChangeSpy.mock.calls[1][0][9]).toMatchObject({ name: rows[9].name, qty: rows[9].qty })
  })
})
