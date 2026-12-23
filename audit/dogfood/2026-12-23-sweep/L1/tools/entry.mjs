// SSG_ENTRY=lazy で `@ishibashi0112/spreadsheet-grid`(完全一致)を /lazy に差し替える = 3.0 で「.」の中身を替えた形
// SSG_LOG=1 で on* の通知を window.__cb に積む薄い包みを挟む
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
export function entryAlias(root) {
  const dist = path.join(root, 'node_modules/@ishibashi0112/spreadsheet-grid/dist')
  const real = path.join(dist, process.env.SSG_ENTRY === 'lazy' ? 'lazy.js' : 'index.js')
  const to = process.env.SSG_LOG ? path.join(root, 'src/__shim.tsx') : real
  return [{ find: '__ssg_real__', replacement: real }, { find: /^@ishibashi0112\/spreadsheet-grid$/, replacement: to }]
}
