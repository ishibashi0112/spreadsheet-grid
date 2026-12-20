const { open, j } = require('./lib.cjs');
const init = () => {
  const registry = new Map();
  const calls = [];
  window.__mcp = { registry, calls };
  const ctx = {
    registerTool(tool, options) {
      calls.push(['register', tool.name, !!(options && options.signal)]);
      if (registry.has(tool.name)) throw new DOMException(`Duplicate tool name: ${tool.name}`, 'InvalidStateError');
      registry.set(tool.name, tool);
      const signal = options && options.signal;
      if (signal) {
        if (signal.aborted) registry.delete(tool.name);
        signal.addEventListener('abort', () => { calls.push(['abort-remove', tool.name]); if (registry.get(tool.name) === tool) registry.delete(tool.name); });
      }
    },
    unregisterTool(name) {
      calls.push(['unregister', name]);
      registry.delete(name);
    },
  };
  Object.defineProperty(document, 'modelContext', { value: ctx, configurable: true });
};
(async () => {
  const { browser, page, exec, h, logs } = await open('/?webmcp=1', { init });
  await page.waitForFunction(() => window.registerResults && window.registerResults.length > 0);
  console.log('register result', await h(() => JSON.stringify(window.registerResults)));
  console.log('registered', await h(() => JSON.stringify([...window.__mcp.registry.values()].map((t) => [t.name, t.annotations, typeof t.execute, Object.keys(t)]))));
  console.log('calls', await h(() => JSON.stringify(window.__mcp.calls)));
  // execute via mock with object input (Chromium style)
  console.log('exec via mock get_view', await h(async () => { const t = window.__mcp.registry.get('sales_read_changes'); const r = await t.execute({ start: 0, count: 1 }); return JSON.stringify(r).slice(0, 200); }));
  console.log('exec via mock open_rows', await h(async () => { const t = window.__mcp.registry.get('sales_open_rows'); const r = await t.execute({ target: 'groups', open: false, keys: ['関東'], column: null }); return JSON.stringify(r); }));
  console.log('exec via mock with string input', await h(async () => { const t = window.__mcp.registry.get('sales_open_rows'); const r = await t.execute(JSON.stringify({ target: 'groups', open: true, keys: ['関東'], column: null })); return JSON.stringify(r); }));
  console.log('exec via mock with client arg', await h(async () => { const t = window.__mcp.registry.get('sales_read_rows'); const r = await t.execute({ start: 0, count: 1, columns: ['id'] }, { requestUserInteraction: async () => {} }); return JSON.stringify(r); }));
  // abort
  await h(() => window.abortAgent());
  await page.waitForTimeout(50);
  console.log('after abort registry', await h(() => JSON.stringify([...window.__mcp.registry.keys()])));
  console.log('calls tail', await h(() => JSON.stringify(window.__mcp.calls.slice(-12))));
  // register again works
  console.log('re-register', await h(() => window.registerAgent()));
  console.log('registry size', await h(() => window.__mcp.registry.size));
  await h(() => window.abortAgent());
  // duplicate: pre-register a conflicting tool
  await h(() => window.__mcp.registry.set('sales_set_page', { name: 'sales_set_page', description: 'other', execute: async () => ({}) }));
  const before = await h(() => window.__mcp.calls.length);
  console.log('dup register result', await h(() => window.registerAgent()));
  console.log('registry after dup', await h(() => JSON.stringify([...window.__mcp.registry.keys()])));
  console.log('calls during dup', await h((b) => JSON.stringify(window.__mcp.calls.slice(b)), before));
  console.log('LOGS', logs.filter((l) => !l.includes('[HMR]') && !l.includes('React DevTools')).join('\n'));
  await browser.close();
})();