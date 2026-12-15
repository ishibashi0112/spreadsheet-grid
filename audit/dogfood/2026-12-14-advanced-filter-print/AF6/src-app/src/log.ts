// Playwright から読む記録。
export type LogEntry = { seq: number; type: string; payload: unknown }
declare global {
  interface Window {
    __log: LogEntry[]
  }
}
window.__log = window.__log ?? []
let seq = 0
export function log(type: string, payload: unknown) {
  let copy: unknown
  try {
    copy = payload === undefined ? null : JSON.parse(JSON.stringify(payload))
  } catch {
    copy = String(payload)
  }
  window.__log.push({ seq: ++seq, type, payload: copy })
}
