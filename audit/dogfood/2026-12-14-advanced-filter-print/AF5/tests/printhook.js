// 印刷の枠の print を包んで、呼ばれたことと中身を記録する
(() => {
  window.__prints = [];
  window.__autoAfterprint = true;
  const desc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
  Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
    configurable: true,
    get() {
      const win = desc.get.call(this);
      if (win && !win.__patched) {
        try {
          win.__patched = true;
          const frame = this;
          win.print = function () {
            const doc = win.document;
            window.__prints.push({
              html: doc.documentElement.outerHTML,
              activeBefore: document.activeElement ? document.activeElement.outerHTML.slice(0, 160) : null,
              frameStyle: frame.getAttribute('style'),
              at: performance.now(),
            });
            if (window.__autoAfterprint) setTimeout(() => win.dispatchEvent(new Event('afterprint')), 50);
          };
        } catch (e) { window.__printHookError = String(e); }
      }
      return win;
    },
  });
})();
