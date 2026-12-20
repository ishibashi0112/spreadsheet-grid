// /lite-notes の add_rows / delete_rows と変更の追跡・メモ・読み取り専用・onCellNotesChange なし
const { open } = require('./lib.cjs');
(async () => {
  {
    const { browser, page, exec, h, show, clean } = await open('/lite-notes');
    const add = await exec('notes_add_rows', { rows: [{ cells: [{ column: 'product', value: 'モニター' }, { column: 'qty', value: '１２' }, { column: 'date', value: 'あした' }] }, { cells: [{ column: 'date', value: '2026-12-24' }, { column: 'region', value: 'kyushu' }] }], before: 1, after: null });
    show('add_rows before 1', add);
    show('read_rows 0..3', await exec('notes_read_rows', { start: 0, count: 3, columns: ['id', 'region', 'date', 'product', 'qty'] }));
    show('active', await h(() => window.grid.getActiveCell()));
    show('added classes', await h(() => Array.from(document.querySelectorAll('.ssg-body-row--added')).map((el) => el.getAttribute('data-row-key'))));
    show('read_changes', await exec('notes_read_changes', { start: 0, count: 10 }));
    // メモのある行 1 を消す
    const del = await exec('notes_delete_rows', { rowKeys: [1, 2, 'nosuch'] });
    show('delete 1,2', del);
    show('confirmLog last', await h(() => window.confirmLog.at(-1)));
    show('notes after delete (cellNotes)', await h(() => window.grid.getCellNotes()));
    show('counts', await page.textContent('[data-testid=counts]'));
    show('read_changes after delete', await exec('notes_read_changes', { start: 0, count: 10 }));
    show('getChanges', await h(() => { const c = window.grid.getChanges(); return { addedCount: c.addedCount, removedCount: c.removedCount, rows: c.rows?.length }; }));
    // 消した行のキーにメモを書く
    show('set_notes on deleted row', await exec('notes_set_notes', { notes: [{ rowKey: 1, column: 'note', text: 'x' }] }));
    // Ctrl+Z で戻す → メモも戻る
    await page.click('.ssg-body-cell >> nth=3');
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(300);
    show('after undo read_rows', await exec('notes_read_rows', { start: 0, count: 5, columns: ['id', 'product', 'qty'] }));
    show('after undo active', await h(() => window.grid.getActiveCell()));
    // 削除の後で同じ行を 2 回(重複)
    show('delete dup keys', await exec('notes_delete_rows', { rowKeys: [5, 5, '5'] }));
    await page.screenshot({ path: 'shot-notes-rows.png' });
    show('console', clean().join('\n'));
    await browser.close();
  }
  {
    const { browser, exec, h, show } = await open('/lite-notes?ro=1');
    show('[ro] caps', await h(() => window.grid.getCapabilities()));
    show('[ro] set_notes', await exec('notes_set_notes', { notes: [{ rowKey: 4, column: 'note', text: 'ro でも書ける' }] }));
    show('[ro] notesChangeLog', await h(() => window.notesChangeLog ?? null));
    show('[ro] add_rows', await exec('notes_add_rows', { rows: [{ cells: [] }], before: null, after: null }));
    await browser.close();
  }
  {
    const { browser, exec, h, show } = await open('/lite-notes?nohandler=1');
    show('[nohandler] caps', await h(() => window.grid.getCapabilities()));
    show('[nohandler] set_notes', await exec('notes_set_notes', { notes: [{ rowKey: 4, column: 'note', text: 'x' }] }));
    show('[nohandler] handle setCellNotes', await h(() => window.grid.setCellNotes([{ rowKey: 4, columnKey: 'note', text: 'x' }])));
    show('[nohandler] read_rows notes', await exec('notes_read_rows', { start: 0, count: 2, columns: null }));
    await browser.close();
  }
})();