// iframe の contentWindow.print を包む(本物の印刷の画面は開かない)
module.exports = () => {
  window.__prints = [];
  const desc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
  Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
    configurable: true,
    get() {
      const w = desc.get.call(this);
      if (w && !w.__wrapped) {
        try {
          w.__wrapped = true;
          w.print = function () {
            window.__prints.push({ html: w.document.documentElement.outerHTML, t: performance.now(), active: document.activeElement && document.activeElement.className });
            window.__lastPrintWin = w;
          };
        } catch (e) { window.__prints.push({ error: String(e) }); }
      }
      return w;
    },
  });
};
