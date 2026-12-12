// テストの記録(Playwright から window.__mr4 で読む)
export type LogEntry = { kind: string; at: number; data: unknown }
export const appLog: LogEntry[] = []
export function record(kind: string, data: unknown) {
  appLog.push({ kind, at: Date.now(), data })
}
declare global {
  interface Window {
    __mr4: Record<string, unknown>
  }
}
window.__mr4 = window.__mr4 ?? {}
window.__mr4.log = appLog
