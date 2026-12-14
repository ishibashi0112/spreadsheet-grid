// 詳細フィルターの操作と期待値の計算
const AF = '.ssg-advanced-filter';

async function openBuilder(page) {
  await page.getByRole('button', { name: '詳細フィルター', exact: true }).click();
  await page.waitForSelector(AF);
}

// 期待の行(ページの中で計算する)。spec は GridAdvancedFilter と同じ形で、判定はドキュメントの規則どおり自前で書く
async function expected(page, spec, extra = {}) {
  return page.evaluate(({ spec, extra }) => {
    const rows = window.__af3.rows;
    const lower = (s) => String(s ?? '').toLowerCase();
    const isBlank = (v) => v === null || v === undefined || v === '';
    const evalCond = (row, c) => {
      const v = row[c.col];
      let r;
      switch (c.op) {
        case 'anyOf': r = c.values.includes(String(v)); break;
        case 'noneOf': r = !c.values.includes(String(v)); break; // 空白も残す
        case 'contains': r = lower(v).includes(lower(c.value)); break;
        case 'notContains': r = !lower(v).includes(lower(c.value)); break;
        case 'equals': r = lower(v) === lower(c.value); break;
        case 'notEquals': r = lower(v) !== lower(c.value); break;
        case 'startsWith': r = lower(v).startsWith(lower(c.value)); break;
        case 'blank': r = isBlank(v); break;
        case 'notBlank': r = !isBlank(v); break;
        case '>=': r = !isBlank(v) && v >= c.value; break;
        case '<': r = !isBlank(v) && v < c.value; break;
        case '<=': r = !isBlank(v) && v <= c.value; break;
        case '>': r = !isBlank(v) && v > c.value; break;
        case 'num=': r = !isBlank(v) && v === c.value; break;
        case 'num!=': r = !isBlank(v) && v !== c.value; break;
        case 'between': r = !isBlank(v) && v >= c.from && v <= c.to; break;
        case 'dateFrom': r = !isBlank(v) && v >= c.value; break;
        case 'dateTo': r = !isBlank(v) && v <= c.value; break;
        case 'dateBetween': r = !isBlank(v) && v >= c.from && v <= c.to; break;
        case 'date!=': r = !isBlank(v) && v !== c.value; break;
        default: throw new Error('op ' + c.op);
      }
      return r;
    };
    const evalGroup = (row, g) => (g.join === 'or' ? g.items.some((it) => (it.items ? evalGroup(row, it) : evalCond(row, it))) : g.items.every((it) => (it.items ? evalGroup(row, it) : evalCond(row, it))));
    const out = [];
    for (const row of rows) {
      if (spec && !evalGroup(row, spec)) continue;
      if (extra.pre && !extra.pre.every((c) => evalCond(row, c))) continue;
      if (extra.global) {
        const g = lower(extra.global);
        const cells = [row.id, row.date, row.dept, row.account, row.memo, row.amount == null ? '' : row.amount.toLocaleString('ja-JP'), row.tax, row.staff];
        if (!cells.some((s) => lower(s).includes(g))) continue;
      }
      out.push(row.id);
    }
    window.__af3.expectedIds = out;
    return { count: out.length, head: out.slice(0, 5), tail: out.slice(-3) };
  }, { spec, extra });
}

// 表に出ている行を、先頭・中・末尾の 3 か所 100 行ずつ読んで期待と比べる
async function compareShown(page) {
  return page.evaluate(() => {
    const grid = window.__af3.grid;
    const exp = window.__af3.expectedIds;
    const counts = grid.getRowCounts();
    const mism = [];
    const n = counts.shown;
    const starts = [0, Math.max(0, Math.floor(n / 2) - 50), Math.max(0, n - 100)];
    for (const start of starts) {
      const data = grid.getExportData({ rows: { start, count: 100 }, includeRowKeys: true });
      data.rowKeys.forEach((k, i) => {
        if (k !== exp[start + i]) mism.push({ at: start + i, got: k, want: exp[start + i] });
      });
    }
    return { shown: counts.shown, expected: exp.length, mismatches: mism.slice(0, 5), mismatchCount: mism.length };
  });
}

async function snapshot(page) {
  return page.evaluate(() => {
    const st = document.querySelector('.ssg-advanced-filter-state');
    const chips = [...document.querySelectorAll('.ssg-filter-chip-bar, [class*="chip-bar"]')].map((e) => e.textContent).slice(0, 2);
    const topbar = document.querySelector('.ssg-bar--top');
    const a = document.activeElement;
    return {
      shown: window.__af3.grid.getRowCounts().shown,
      draftState: st ? st.textContent : null,
      filterCalls: window.__af3.filterCalls.length,
      stateCalls: window.__af3.stateCalls.length,
      af: JSON.stringify(window.__af3.grid.getState().filters.advancedFilter ?? null),
      chips,
      topbar: topbar ? topbar.textContent.slice(0, 200) : null,
      active: a ? `${a.tagName}.${a.className}${a.getAttribute('aria-label') ? '[' + a.getAttribute('aria-label') + ']' : ''}:${(a.textContent || '').slice(0, 20)}` : null,
    };
  });
}

// 「適用」をマウスで押して、表の件数が変わるまでの時間と長いタスクを測る
async function applyAndMeasure(page, { expectChange = true } = {}) {
  await page.evaluate(() => {
    window.__lt = [];
    window.__ltObs?.disconnect();
    window.__ltObs = new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__lt.push(Math.round(e.duration)); });
    window.__ltObs.observe({ type: 'longtask', buffered: false });
    window.__before = window.__af3.grid.getRowCounts().shown;
    window.__beforeCalls = window.__af3.filterCalls.length;
  });
  const btn = page.locator(`${AF} .ssg-advanced-filter-apply`);
  const box = await btn.boundingBox();
  const t0 = Date.now();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  // 件数か通知が変わるまで待つ
  await page.waitForFunction(() => window.__af3.filterCalls.length !== window.__beforeCalls, null, { timeout: 60000, polling: 16 });
  const tNotified = Date.now() - t0;
  if (expectChange) {
    try { await page.waitForFunction(() => window.__af3.grid.getRowCounts().shown !== window.__before, null, { timeout: 60000, polling: 16 }); } catch { /* 同じ件数のこともある */ }
  }
  const tShown = Date.now() - t0;
  await page.waitForTimeout(300);
  const longtasks = await page.evaluate(() => window.__lt.slice());
  return { tNotified, tShown, longtasks };
}

function rowAt(page, i) {
  return page.locator(`${AF} [data-ssg-advanced-filter-row]`).nth(i);
}

async function setRow(page, i, { col, op, value, choices, to }) {
  const row = rowAt(page, i);
  if (col) await row.locator('select.ssg-advanced-filter-column').selectOption(col);
  if (op) await row.locator('select.ssg-advanced-filter-operator').selectOption(op);
  if (value !== undefined) {
    const inputs = row.locator('input.ssg-advanced-filter-input');
    await inputs.first().click();
    await page.keyboard.press('Control+A');
    await page.keyboard.type(String(value), { delay: 5 });
    if (to !== undefined) {
      await inputs.nth(1).click();
      await page.keyboard.press('Control+A');
      await page.keyboard.type(String(to), { delay: 5 });
    }
  }
  if (choices) for (const c of choices) await row.locator('.ssg-advanced-filter-choice', { hasText: c }).first().click();
}

module.exports = { openBuilder, expected, compareShown, snapshot, applyAndMeasure, rowAt, setRow, AF };
