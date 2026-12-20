// /lite-notes(メモあり)の set_notes と read_rows のメモ
const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, exec, h, show, clean } = await open('/lite-notes');
  show('caps', await h(() => window.grid.getCapabilities()));
  show('getCellNotes', await h(() => window.grid.getCellNotes()));
  show('read_rows 0..4', await exec('notes_read_rows', { start: 0, count: 4, columns: null }));
  show('read_rows cols [id,qty]', await exec('notes_read_rows', { start: 0, count: 3, columns: ['id', 'qty'] }));
  const r1 = await exec('notes_set_notes', {
    notes: [
      { rowKey: 4, column: 'note', text: 'AI: 新しいメモ' },
      { rowKey: 1, column: 'product', text: '仕入れ先に確認中 → 確認済み' },
      { rowKey: 3, column: 'cost', text: '' },
      { rowKey: 2, column: 'qty', text: '書き換え' },
      { rowKey: 5, column: 'note', text: '' },
      { rowKey: 6, column: 'nosuch', text: 'x' },
      { rowKey: 99999, column: 'note', text: 'x' },
      { rowKey: '7', column: 'note', text: '文字のキー' },
    ],
  });
  show('set_notes mixed', r1);
  show('confirmLog', await h(() => window.confirmLog));
  show('notesChangeLog', await h(() => window.notesChangeLog));
  show('getCellNotes after', await h(() => window.grid.getCellNotes()));
  show('unchanged', await exec('notes_set_notes', { notes: [{ rowKey: 4, column: 'note', text: 'AI: 新しいメモ' }] }));
  show('whitespace delete', await exec('notes_set_notes', { notes: [{ rowKey: 4, column: 'note', text: '   ' }] }));
  show('duplicate', await exec('notes_set_notes', { notes: [{ rowKey: 8, column: 'note', text: 'a' }, { rowKey: 8, column: 'note', text: 'b' }] }));
  show('malformed', await exec('notes_set_notes', { notes: [{ rowKey: 8, column: 'note' }] }));
  show('dryRun handle', await h(() => window.grid.setCellNotes([{ rowKey: 9, columnKey: 'note', text: 'dry' }], { dryRun: true })));
  show('notes after dryRun', await h(() => window.grid.getCellNotes().length));
  // confirm で断る
  await h(() => { window.confirmMode = 'no'; });
  show('declined', await exec('notes_set_notes', { notes: [{ rowKey: 9, column: 'note', text: 'no' }] }));
  await h(() => { window.confirmMode = 'yes'; });
  // 画面の印
  show('has-note cells', await h(() => Array.from(document.querySelectorAll('.ssg-body-cell--has-note')).map((el) => `${el.closest('[data-row-key]')?.getAttribute('data-row-key')}:${el.getAttribute('aria-description')}`)));
  // Ctrl+Z はメモを戻さない
  const before = await h(() => window.grid.getCellNotes().length);
  await page.click('.ssg-body-cell >> nth=3');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  show('Ctrl+Z notes', { before, after: await h(() => window.grid.getCellNotes().length), canUndo: await h(() => window.grid.canUndo()) });
  // read_rows のメモ
  show('read_rows after', await exec('notes_read_rows', { start: 0, count: 8, columns: ['id', 'product', 'note'] }));
  // 確認を待つ間に人がメモを書く
  await h(() => { window.confirmMode = 'manual'; });
  const pending = page.evaluate(() => window.agentTools.execute('notes_set_notes', { notes: [{ rowKey: 10, column: 'note', text: 'AI 10' }] }));
  await page.waitForSelector('[data-testid=confirm-panel]');
  show('panel summary', await page.textContent('[data-testid=confirm-summary]'));
  await h(() => window.grid.setCellNotes([{ rowKey: 10, columnKey: 'note', text: '人が書いた' }]));
  await page.waitForTimeout(100);
  await page.click('[data-testid=confirm-yes]');
  show('changed while asked', await pending);
  show('note 10', await h(() => window.grid.getCellNotes().filter((n) => n.rowKey === 10)));
  // 止める(signal)
  const ctl = await page.evaluateHandle(() => new AbortController());
  const p2 = page.evaluate((c) => window.agentTools.execute('notes_set_notes', { notes: [{ rowKey: 11, column: 'note', text: 'stop' }] }, { signal: c.signal }), ctl);
  await page.waitForSelector('[data-testid=confirm-panel]');
  await page.evaluate((c) => c.abort(), ctl);
  show('aborted', await p2);
  show('panel after abort', await page.$('[data-testid=confirm-panel]') !== null);
  await h(() => { window.confirmMode = 'yes'; });
  await page.screenshot({ path: 'shot-notes.png' });
  show('console', clean().join('\n'));
  await browser.close();
})();