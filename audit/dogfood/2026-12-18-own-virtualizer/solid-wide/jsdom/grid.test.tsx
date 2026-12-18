// jsdom + installJsdomLayoutStubs で列の仮想化が描く列を記録する(前と後の版で同じかを比べる)
import { afterEach, describe, expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { render, fireEvent, cleanup, waitFor } from '@solidjs/testing-library'
import { createSignal } from 'solid-js'
import { SpreadsheetGrid, preloadGridPopups } from '@ishibashi0112/spreadsheet-grid-solid'
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-solid/testing'
import { makeColumns, makeRows, makeColumnGroups, type Row } from '../src/data'

const tick = () => new Promise((r) => setTimeout(r, 0))
const frames = async (n = 3) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(() => r(null))) }

function collect(container: HTMLElement) {
  const keys = (sel: string) => [...container.querySelectorAll(sel)].map((e) => e.getAttribute('data-ssg-col-key')).join(' ')
  const rows = container.querySelectorAll('.ssg-body-row[data-pane="center"]')
  const first = rows[0]
  return {
    left: keys('.ssg-header-row[data-pane="left"] [role="columnheader"][data-ssg-col-key]'),
    center: keys('.ssg-header-row[data-pane="center"] [role="columnheader"][data-ssg-col-key]'),
    right: keys('.ssg-header-row[data-pane="right"] [role="columnheader"][data-ssg-col-key]'),
    centerStyles: [...container.querySelectorAll('.ssg-header-row[data-pane="center"] [role="columnheader"][data-ssg-col-key]')].map((e) => (e as HTMLElement).getAttribute('style')).join('|'),
    bodyRows: rows.length,
    firstRowCells: first ? [...first.querySelectorAll('.ssg-body-cell[data-ssg-col-key]')].map((e) => e.getAttribute('data-ssg-col-key')).join(' ') : '',
    firstRowStyles: first ? [...first.querySelectorAll('.ssg-body-cell[data-ssg-col-key]')].map((e) => (e as HTMLElement).getAttribute('style')).join('|') : '',
  }
}

const out: Record<string, unknown> = {}
afterEach(() => cleanup())

describe('jsdom', () => {
  for (const size of [undefined, { width: 3000, height: 4000 }, { width: 500, height: 300 }] as const) {
    it(`stubs ${JSON.stringify(size ?? 'default')}`, async () => {
      const restore = installJsdomLayoutStubs(size as never)
      await preloadGridPopups()
      const [rows, setRows] = createSignal<Row[]>(makeRows(300))
      const [cols, setCols] = createSignal(makeColumns('wide'))
      let handle: any
      const { container } = render(() => (
        <SpreadsheetGrid
          ref={(h: unknown) => (handle = h)}
          rows={rows()}
          columns={cols()}
          columnGroups={makeColumnGroups('wide')}
          onColumnsChange={setCols}
          onRowsChange={setRows}
          rowKeyGetter={(r: Row) => r.id}
          height="100%"
        />
      ))
      await tick(); await frames()
      const tag = JSON.stringify(size ?? 'default')
      out[`${tag} initial`] = collect(container)
      const sc = container.querySelector('.ssg-scroll-container') as HTMLElement
      for (const x of [5000, 12345, 999999, 0]) {
        sc.scrollLeft = x
        fireEvent.scroll(sc)
        await tick(); await frames()
        out[`${tag} scrollLeft=${x}`] = { sl: sc.scrollLeft, ...collect(container) }
      }
      sc.scrollTop = 2000
      fireEvent.scroll(sc)
      await tick(); await frames()
      out[`${tag} scrollTop=2000`] = collect(container)
      setCols(makeColumns('narrow'))
      await tick(); await frames()
      out[`${tag} narrow`] = collect(container)
      setCols(makeColumns('wide'))
      await tick(); await frames()
      out[`${tag} wide again`] = collect(container)
      // 得意先の set フィルターの一覧
      const h = container.querySelector('[role="columnheader"][data-ssg-col-key="customer"]') as HTMLElement
      if (h) {
        fireEvent.click(h.querySelector('button[aria-haspopup="menu"]') as HTMLElement)
        await tick(); await frames()
        const item = [...document.querySelectorAll('.ssg-menu-item')].find((e) => e.textContent?.includes('フィルター…')) as HTMLElement | undefined
        if (item) {
          fireEvent.click(item)
          await waitFor(() => expect(document.querySelector('.ssg-filter-option')).toBeTruthy())
          await frames()
          const list = document.querySelector('.ssg-filter-list') as HTMLElement
          const opts = () => [...document.querySelectorAll('.ssg-filter-option')].map((e) => `${e.textContent}@${(e as HTMLElement).style.transform}`).join(' | ')
          out[`${tag} filter open`] = opts()
          list.scrollTop = 30000
          fireEvent.scroll(list)
          await tick(); await frames()
          out[`${tag} filter scrollTop=30000`] = opts()
        } else out[`${tag} filter`] = 'no menu item'
      } else out[`${tag} filter`] = 'customer header not rendered'
      out[`${tag} handle`] = typeof handle
      restore()
    })
  }
  it('print', () => {
    writeFileSync(process.env.JSDOM_OUT || '/tmp/df-vc/results/jsdom-out.json', JSON.stringify(out, null, 1))
  })
})