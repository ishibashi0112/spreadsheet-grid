import { createSignal, onCleanup } from 'solid-js'
export function createMediaQuery(q: string) {
  const mq = window.matchMedia(q)
  const [m, set] = createSignal(mq.matches)
  const on = () => set(mq.matches)
  mq.addEventListener('change', on)
  onCleanup(() => mq.removeEventListener('change', on))
  return m
}
export const params = new URLSearchParams(location.search)
export type Log = { rowsChange: number; events: string[] }