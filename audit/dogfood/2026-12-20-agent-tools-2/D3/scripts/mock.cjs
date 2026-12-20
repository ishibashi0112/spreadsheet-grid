module.exports = () => {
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