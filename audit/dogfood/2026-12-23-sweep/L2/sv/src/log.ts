// 点検用の記録。Playwright から window.__log で読む。
export type LogEntry = { t: number; kind: string; detail?: unknown }
const entries: LogEntry[] = []
;(window as any).__log = entries
export function log(kind: string, detail?: unknown) {
  entries.push({ t: Math.round(performance.now()), kind, detail })
}