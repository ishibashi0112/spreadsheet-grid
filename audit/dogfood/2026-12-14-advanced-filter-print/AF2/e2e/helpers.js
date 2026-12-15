// page-side helpers installed via evaluate
async function install(page) {
  await page.evaluate(() => {
    window.__h = {
      shown() { return window.__af2.grid().getExportData({ includeRowKeys: true }).rowKeys; },
      expect(src) { const f = new Function('r', 'return (' + src + ')'); return window.__af2.rows().filter(f).map((r) => r.id); },
      same(a, b) { if (a.length !== b.length) return false; const s = new Set(a); return b.every((x) => s.has(x)); },
      ev() { return window.__af2.events.length; },
      evs(from) { return window.__af2.events.slice(from); },
      ui() {
        const chips = [...document.querySelectorAll('.ssg-filter-chip')].map((e) => e.textContent.trim());
        const top = document.querySelector('.ssg-bar--top .ssg-bar-leading');
        const state = document.querySelector('.ssg-advanced-filter-state');
        const a = document.activeElement;
        return { chips, top: top && top.textContent.replace(/\s+/g, ' ').trim().slice(0, 200), draft: state && state.textContent, active: a && (a.getAttribute('aria-label') || a.textContent.trim().slice(0, 40) || a.tagName) + ' <' + a.tagName + '.' + a.className + '>' };
      },
    };
  });
}
module.exports = { install };
