const cell = (page, rowKey, col) => page.locator(`.ssg-body-row[data-row-key="${rowKey}"] [data-ssg-col-key="${col}"]`).first();
const rowsArr = (page) => page.evaluate(() => window.__rows);
const findRow = (page, id) => page.evaluate((id) => window.__rows.find((r) => r.id === id), id);
const grid = (page, fn, arg) => page.evaluate(([src, arg]) => { const g = window.__grid; return new Function('g', 'arg', `return (${src})(g, arg)`)(g, arg); }, [fn.toString(), arg]);
const visibleKeys = (page) => page.evaluate(() => Array.from(new Set(Array.from(document.querySelectorAll('.ssg-body-row[data-pane="center"]')).map((r) => r.getAttribute('data-row-key')))));
const filterLogs = (logs) => logs.filter((l) => !l.includes('React DevTools') && !l.includes('[HMR]') && !l.includes('[Fast Refresh]'));
module.exports = { cell, rowsArr, findRow, grid, visibleKeys, filterLogs };
