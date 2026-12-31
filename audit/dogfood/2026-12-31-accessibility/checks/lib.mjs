// 共通の道具: マウスを使わずに動かし、「支援技術に伝わる言葉」を Chromium のアクセシビリティの木から読む。
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire('/')('playwright');

export async function open(url, { width = 1280, height = 900, ...rest } = {}) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height }, ...rest });
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(() => {
    window.__live = [];
    const push = (node) => {
      const text = node.textContent.trim();
      if (text !== '' && window.__live.at(-1) !== text) window.__live.push(text);
    };
    const selector = '[aria-live="polite"],[aria-live="assertive"],[role="status"],[role="alert"]';
    new MutationObserver((records) => {
      for (const record of records) {
        const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        const region = target?.closest?.(selector);
        if (region) push(region);
        for (const added of record.addedNodes) if (added.nodeType === 1) for (const el of [added, ...added.querySelectorAll(selector)]) if (el.matches(selector)) push(el);
      }
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await page.goto(url);
  await page.waitForSelector('[role="grid"] [role="gridcell"], [role="treegrid"] [role="gridcell"]');
  const cdp = await page.context().newCDPSession(page);
  let failed = 0;
  let count = 0;
  const api = {
    page, browser, errors,
    async press(...keys) { for (const key of keys) { await page.keyboard.press(key); await page.waitForTimeout(60); } },
    async type(text) { await page.keyboard.type(text, { delay: 15 }); await page.waitForTimeout(60); },
    wait: (ms) => page.waitForTimeout(ms),
    /** フォーカスのある所(表ではアクティブセル)の、支援技術に伝わる名前と役割と状態。 */
    async say() {
      const { result } = await cdp.send('Runtime.evaluate', { expression: `(() => { let el = document.activeElement; while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement; const id = el?.getAttribute?.('aria-activedescendant'); return (id && document.getElementById(id)) || el; })()` });
      const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false });
      const node = nodes[0];
      const props = Object.fromEntries((node.properties ?? []).map((p) => [p.name, p.value.value]));
      const attrs = await page.evaluate(() => { const a = document.activeElement; const d = a?.getAttribute?.('aria-activedescendant'); const el = (d && document.getElementById(d)) || a; const row = el?.closest?.('[role="row"]'); return { tag: a?.tagName, col: el?.getAttribute?.('aria-colindex'), row: el?.closest?.('[aria-rowindex]')?.getAttribute('aria-rowindex'), text: el?.textContent?.slice(0, 40), inGrid: !!a?.closest?.('.ssg-root'), row2: !!row }; });
      return { role: node.role?.value, name: node.name?.value ?? '', description: node.description?.value ?? '', value: node.value?.value, ...props, ...attrs };
    },
    live: () => page.evaluate(() => window.__live.splice(0)),
    ok(name, condition, info) {
      count += 1;
      if (!condition) failed += 1;
      console.log(`${condition ? 'OK' : 'NG'} ${name}${info === undefined ? '' : ` :: ${JSON.stringify(info).slice(0, 420)}`}`);
    },
    async axe(label, options = {}) {
      if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ content: readFileSync(process.env.AXE_PATH ?? '/tmp/axe/axe.min.js', 'utf8') });
      const found = await page.evaluate(async (opts) => {
        const { violations } = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], ...opts });
        return violations.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} | ${n.any[0]?.message ?? n.all[0]?.message ?? n.none[0]?.message ?? ''}`.slice(0, 260)), n: v.nodes.length }));
      }, options);
      api.ok(`axe: ${label}`, found.length === 0, found);
    },
    async end() {
      api.ok('画面のエラーが無い', errors.length === 0, errors.slice(0, 5));
      console.log(`== ${count - failed} / ${count}`);
      await browser.close();
    },
  };
  return api;
}