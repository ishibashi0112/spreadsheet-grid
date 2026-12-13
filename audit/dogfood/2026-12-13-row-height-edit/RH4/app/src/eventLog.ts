// テストのページの記録。画面の右に出し、Playwright から window.__log で読む。
import { useSyncExternalStore } from 'react'

export type LogEntry = { seq: number; at: number; source: string; type: string; data: unknown }

const listeners = new Set<() => void>()
let entries: LogEntry[] = []
let seq = 0

function clone(value: unknown): unknown {
  try {
    return JSON.parse(JSON.stringify(value))
  } catch {
    return String(value)
  }
}

export function log(source: string, type: string, data?: unknown) {
  seq += 1
  entries = [...entries.slice(-499), { seq, at: Date.now(), source, type, data: clone(data) }]
  for (const listener of listeners) listener()
}

export function clearLog() {
  entries = []
  for (const listener of listeners) listener()
}

export function useLog(source: string) {
  const all = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => entries,
  )
  return all.filter((entry) => entry.source === source)
}

declare global {
  interface Window {
    __log: { all: () => LogEntry[]; clear: () => void }
  }
}
window.__log = { all: () => entries, clear: clearLog }
