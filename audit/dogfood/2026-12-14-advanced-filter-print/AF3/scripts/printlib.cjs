// 印刷の枠(iframe)を見張って、print() の呼び出しと中身を記録する
const fs = require('fs');
const { execSync } = require('child_process');

async function installPrintSpy(page) {
  await page.evaluate(() => {
    window.__prints = [];
    window.__iframeEvents = [];
    const patch = (frame) => {
      const tryPatch = () => {
        const w = frame.contentWindow;
        if (!w) return false;
        if (w.__patched) return true;
        const orig = w.print.bind(w);
        w.print = function () {
          const d = frame.contentDocument;
          window.__prints.push({ t: performance.now(), html: d ? d.documentElement.outerHTML : null, active: document.activeElement && document.activeElement.className });
          window.__iframeEvents.push('print()');
          // 本物の print は呼ばない(headless では何も出ない)。閉じたことにする
          setTimeout(() => { w.dispatchEvent(new Event('afterprint')); window.__iframeEvents.push('afterprint dispatched'); }, 50);
        };
        w.__patched = true;
        return true;
      };
      if (!tryPatch()) {
        const iv = setInterval(() => { if (tryPatch()) clearInterval(iv); }, 1);
        setTimeout(() => clearInterval(iv), 5000);
      }
      frame.addEventListener('load', () => { window.__iframeEvents.push('load'); tryPatch(); });
    };
    const mo = new MutationObserver((recs) => {
      for (const r of recs) {
        for (const n of r.addedNodes) if (n.tagName === 'IFRAME') { window.__iframeEvents.push('iframe added'); patch(n); }
        for (const n of r.removedNodes) if (n.tagName === 'IFRAME') window.__iframeEvents.push('iframe removed');
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    // HTMLIFrameElement の作成そのものも包む(MutationObserver より先に print が呼ばれる場合の保険)
    const origAppend = Element.prototype.appendChild;
    Element.prototype.appendChild = function (child) {
      const r = origAppend.call(this, child);
      if (child && child.tagName === 'IFRAME') patch(child);
      return r;
    };
  });
}

// 記録した HTML を PDF → PNG(最初の n ページ)
async function htmlToPng(browser, html, name, pages = 3) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.setContent(html, { waitUntil: 'load' });
  const pdfPath = `/tmp/dogfood-afp/AF3/shots/${name}.pdf`;
  await p.pdf({ path: pdfPath, format: 'A4', preferCSSPageSize: true, printBackground: true });
  await ctx.close();
  execSync(`pdftoppm -png -r 60 -f 1 -l ${pages} ${pdfPath} /tmp/dogfood-afp/AF3/shots/${name}`);
  const info = execSync(`pdfinfo ${pdfPath} | grep Pages`).toString().trim();
  fs.writeFileSync(`/tmp/dogfood-afp/AF3/shots/${name}.html`, html);
  return info;
}

module.exports = { installPrintSpy, htmlToPng };
