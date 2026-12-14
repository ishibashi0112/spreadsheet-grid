// init script: capture print frames
const printInit = () => {
  window.__printCalls = [];
  window.__frames = [];
  const desc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
  Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
    configurable: true,
    get() {
      const w = desc.get.call(this);
      if (w && this.classList && this.classList.contains('ssg-print-frame')) {
        try {
          if (!w.__patched) {
            const orig = w.print.bind(w);
            w.print = () => {
              window.__printCalls.push({ t: Math.round(performance.now()), html: w.document.documentElement.outerHTML, active: document.activeElement && (document.activeElement.className || document.activeElement.tagName) });
              orig();
            };
            w.__patched = true;
          }
        } catch (e) { window.__printCalls.push({ err: String(e) }); }
      }
      return w;
    },
  });
  new MutationObserver((muts) => {
    for (const m of muts) {
      for (const n of m.addedNodes) if (n.tagName === 'IFRAME') window.__frames.push({ added: Math.round(performance.now()), cls: n.className });
      for (const n of m.removedNodes) if (n.tagName === 'IFRAME') window.__frames.push({ removed: Math.round(performance.now()), active: document.activeElement && (document.activeElement.getAttribute('aria-label') || document.activeElement.className || document.activeElement.tagName) });
    }
  }).observe(document, { childList: true, subtree: true });
};
const { execFileSync } = require('child_process');
const fs = require('fs');
async function toPdf(browser, html, name, opts = {}) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.setContent(html, { waitUntil: 'load' });
  const pdfPath = `../shots/${name}.pdf`;
  await p.pdf({ path: pdfPath, format: 'A4', ...opts });
  await ctx.close();
  try { fs.readdirSync('../shots').filter((f) => f.startsWith(name + '-') && f.endsWith('.png')).forEach((f) => fs.unlinkSync('../shots/' + f)); } catch {}
  execFileSync('pdftoppm', ['-png', '-r', '60', pdfPath, `../shots/${name}`]);
  const info = execFileSync('pdfinfo', [pdfPath]).toString();
  const pages = /Pages:\s+(\d+)/.exec(info)?.[1];
  const size = /Page size:\s+(.*)/.exec(info)?.[1];
  return { pdfPath, pages, size };
}
module.exports = { printInit, toPdf };
