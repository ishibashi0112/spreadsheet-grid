// WebMCP(document.modelContext)の代わり。?fakeWebmcp=1 のときだけ入れる。
//   登録・外したことを控え、同じ名前の 2 回目の登録は投げる(本物の Chromium と同じ)。
//   StrictMode の effect の二重実行や、設定を変えたときの登録し直しで、道具が二重に残らないかを見るため。
export type FakeWebmcpEntry = { t: number; op: 'register' | 'unregister' | 'duplicate'; name: string }

export type FakeWebmcp = {
  registered: Map<string, unknown>
  log: FakeWebmcpEntry[]
  names: () => string[]
}

declare global {
  interface Window {
    __webmcp?: FakeWebmcp
  }
}

export const installFakeWebmcp = () => {
  const registered = new Map<string, unknown>()
  const log: FakeWebmcpEntry[] = []
  const now = () => Math.round(performance.now())
  const context = {
    registerTool(tool: { name: string }, options?: { signal?: AbortSignal }) {
      if (registered.has(tool.name)) {
        log.push({ t: now(), op: 'duplicate', name: tool.name })
        throw new DOMException(`Duplicate tool name: ${tool.name}`, 'InvalidStateError')
      }
      registered.set(tool.name, tool)
      log.push({ t: now(), op: 'register', name: tool.name })
      options?.signal?.addEventListener(
        'abort',
        () => {
          if (registered.get(tool.name) === tool) {
            registered.delete(tool.name)
            log.push({ t: now(), op: 'unregister', name: tool.name })
          }
        },
        { once: true },
      )
    },
  }
  Object.defineProperty(document, 'modelContext', { value: context, configurable: true })
  window.__webmcp = { registered, log, names: () => Array.from(registered.keys()) }
}