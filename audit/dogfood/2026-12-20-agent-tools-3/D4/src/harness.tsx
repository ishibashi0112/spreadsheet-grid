// 道具の確認(confirm)の画面と、Playwright から触る window.__app の共通部分。
//   confirm の答え方は 'yes' / 'no' / 'manual'(画面の「はい」「いいえ」を押すまで待つ)/ 'delay'(1.5 秒後に「はい」)。
//   AI の側で止めた(signal を abort した)ときは画面を閉じて false を返す。
import { useCallback, useEffect, useRef, useState } from 'react'
import type { GridAgentConfirmRequest, GridAgentToolCall } from '@ishibashi0112/spreadsheet-grid/ai'

export type ConfirmMode = 'yes' | 'no' | 'manual' | 'delay'

export type ConfirmRecord = {
  t: number
  tool: string
  summary: string
  edits: number
  rowKeys?: unknown[] | undefined
  rows?: Record<string, unknown>[] | undefined
  notes?: unknown[] | undefined
  hasSignal: boolean
  aborted?: boolean
  answer?: boolean
}

export type LogEntry = { t: number; type: string; detail?: unknown }

export const now = () => Math.round(performance.now())

type Pending = { request: GridAgentConfirmRequest; record: ConfirmRecord; resolve: (value: boolean) => void }

export function useConfirmHarness(initialMode: ConfirmMode) {
  const [mode, setMode] = useState<ConfirmMode>(initialMode)
  const modeRef = useRef(mode)
  useEffect(() => {
    modeRef.current = mode
  }, [mode])
  const [pending, setPending] = useState<Pending | null>(null)
  const pendingRef = useRef<Pending | null>(null)
  const records = useRef<ConfirmRecord[]>([])

  const confirm = useCallback((request: GridAgentConfirmRequest): boolean | Promise<boolean> => {
    const record: ConfirmRecord = {
      t: now(),
      tool: request.tool,
      summary: request.summary,
      edits: request.edits.length,
      rowKeys: request.rowKeys,
      rows: request.rows,
      notes: request.notes,
      hasSignal: request.signal !== undefined,
    }
    records.current.push(record)
    const current = modeRef.current
    if (current === 'yes' || current === 'no') {
      record.answer = current === 'yes'
      return current === 'yes'
    }
    return new Promise<boolean>((resolve) => {
      const entry: Pending = {
        request,
        record,
        resolve: (value) => {
          record.answer = value
          if (pendingRef.current === entry) {
            pendingRef.current = null
            setPending(null)
          }
          resolve(value)
        },
      }
      pendingRef.current = entry
      setPending(entry)
      // AI の側で止めたら画面を閉じる(ガイドの書き方)
      request.signal?.addEventListener(
        'abort',
        () => {
          record.aborted = true
          entry.resolve(false)
        },
        { once: true },
      )
      if (current === 'delay') {
        setTimeout(() => entry.resolve(true), 1500)
      }
    })
  }, [])

  const answer = useCallback((value: boolean) => {
    pendingRef.current?.resolve(value)
  }, [])

  const dialog = pending ? (
    <div className="confirm-backdrop" role="dialog" aria-modal="true" aria-label="AI の変更の確認" data-testid="confirm">
      <div className="confirm-box">
        <p className="confirm-summary">{pending.request.summary}</p>
        <p className="confirm-tool">
          <code>{pending.request.tool}</code>
        </p>
        <pre className="confirm-detail">
          {JSON.stringify(
            { rowKeys: pending.request.rowKeys, rows: pending.request.rows, notes: pending.request.notes },
            null,
            1,
          ).slice(0, 1200)}
        </pre>
        <div className="confirm-buttons">
          <button type="button" data-testid="confirm-yes" onClick={() => answer(true)}>
            はい
          </button>
          <button type="button" data-testid="confirm-no" onClick={() => answer(false)}>
            いいえ
          </button>
        </div>
      </div>
    </div>
  ) : null

  // Playwright から切り替えた直後の呼び出しにも効くように、控えもその場で書き換える
  const setModeNow = useCallback((next: ConfirmMode) => {
    modeRef.current = next
    setMode(next)
  }, [])

  return { mode, setMode: setModeNow, confirm, answer, records: records.current, dialog, pendingTool: pending?.request.tool ?? null }
}

export function ToolLog({ calls }: { calls: GridAgentToolCall[] }) {
  const last = calls.slice(-6).reverse()
  return (
    <section className="tool-log" aria-label="道具の記録">
      <h2>道具の記録(新しい順)</h2>
      <ol>
        {last.map((call, index) => (
          <li key={calls.length - index}>
            <code>{call.name}</code> →{' '}
            {call.output.ok ? 'ok' : `ok:false ${(call.output as { error?: string }).error ?? ''}`}
          </li>
        ))}
      </ol>
    </section>
  )
}