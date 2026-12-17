// Playwright から中を見るための窓口(アプリの本筋ではない)
export const log: string[] = []
export function note(msg: string) {
  log.push(msg)
  if (log.length > 2000) log.shift()
}
declare global {
  interface Window {
    __p5: Record<string, unknown>
  }
}
window.__p5 = { log }
export function expose(name: string, value: unknown) {
  window.__p5[name] = value
}
