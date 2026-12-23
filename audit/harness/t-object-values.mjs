// 追加(2.7.0 / 値がオブジェクトの列): 人の操作で { id, name } が文字に置き換わらないことを、実ブラウザの表で確かめる。
//   列は 4 つ: raw = getValue だけ(文字から作れない)/ pick = id を値にした select(ガイドの「候補から選ばせる」)/
//   named = 名前で読み書きする列(ガイドの「名前で読み書きする」)/ text = parseClipboardValue が文字のまま返す列(逃げ道)。
//   行の実際の値(window.__rows())を見る。Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。
import { open, check, summary, waitIdle, unexpectedPageErrors, cell, cellText, pasteText, BROWSER, FRAMEWORK, OUT } from './pw.mjs';

const { page, pageErrors, close } = await open('basic', { query: 'n=12' });
// 準備はページの <script> で実行する。geckodriver の execute script は別の realm で動くので、そこで作った { id, name } の
//   toString がページの Object.prototype.toString と別物になり、「自分の文字の形を持つ値」と見なされて守りの対象から外れるため。
const setup = () => {
  const people = [
    { id: 1, name: '青木' },
    { id: 2, name: '石田' },
    { id: 3, name: '上野' },
  ];
  window.__skipped = [];
  const options = people.map((person) => ({ value: String(person.id), label: person.name }));
  const put = (key) => (row, value) => ({ ...row, [key]: value });
  const base = { width: 130, editable: true };
  const columns = [
    { ...base, key: 'name', title: '品名' },
    { ...base, key: 'raw', title: 'そのまま', valueFormatter: ({ value }) => (value && typeof value === 'object' ? value.name : String(value ?? '')) },
    {
      ...base,
      key: 'pick',
      title: '候補',
      editor: { type: 'select', options, clipboard: 'label' },
      getValue: (row) => String(row.pick?.id ?? ''),
      setValue: (row, value) => {
        if (value === '' || value == null) return put('pick')(row, null);
        const person = people.find((item) => String(item.id) === value);
        return person ? put('pick')(row, person) : row;
      },
      valueFormatter: ({ value }) => people.find((item) => String(item.id) === value)?.name ?? '',
    },
    {
      ...base,
      key: 'named',
      title: '名前',
      getValue: (row) => row.named?.name ?? '',
      setValue: (row, value) => {
        const name = String(value ?? '').trim();
        if (name === '') return put('named')(row, null);
        const person = people.find((item) => item.name === name);
        return person ? put('named')(row, person) : row;
      },
      validate: ({ value }) => !value || people.some((item) => item.name === String(value).trim()) || '登録されていない名前です',
      validationMode: 'reject',
    },
    { ...base, key: 'text', title: '文字も可', parseClipboardValue: (text) => text, valueFormatter: ({ value }) => (value && typeof value === 'object' ? value.name : String(value ?? '')) },
  ];
  window.__grid.applyRows((rows) =>
    rows.map((row, i) => {
      const person = people[i % 3];
      return { ...row, raw: person, pick: person, named: person, text: person };
    }),
  );
  return window.__setProps({
    columns,
    fillHandle: true,
    excelShortcuts: true,
    onPasteSkipped: ({ cells }) => window.__skipped.push(...cells.map(({ columnKey, reason, message }) => ({ columnKey, reason, message }))),
  });
};
await page.evaluate((source) => {
  const script = document.createElement('script');
  script.textContent = `(${source})()`;
  document.head.append(script);
}, setup.toString());
await waitIdle(page, 400);

const value = (index, key) => page.evaluate(({ index, key }) => window.__rows()[index][key], { index, key });
const idOf = async (index, key) => (await value(index, key))?.id;
const skipped = () => page.evaluate(() => window.__skipped.splice(0));
// 本物の Ctrl+C でコピーした文字(Chromium 以外は wd.mjs の代役のクリップボード)。
const copyCell = async () => {
  await page.keyboard.press('Control+C');
  await waitIdle(page, 200);
  return page.evaluate(() => navigator.clipboard.readText());
};
const editorText = async (text) => {
  await page.keyboard.press('Control+A');
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await waitIdle(page, 250);
};

check('画面は名前で出る', (await cellText(page, 0, 'raw')) === '青木' && (await cellText(page, 0, 'pick')) === '青木' && (await cellText(page, 0, 'named')) === '青木');

// ───────────────────────── 文字から作れない列 ─────────────────────────
await cell(page, 0, 'raw').click();
await pasteText(page, '貼った文字');
const pasted = await skipped();
check('貼り付け: 元のオブジェクトのまま・onPasteSkipped に理由が届く', (await idOf(0, 'raw')) === 1 && pasted.length === 1 && pasted[0].reason === 'invalid' && pasted[0].message === '文字では書き換えられません', pasted);
await cell(page, 0, 'raw').click();
const copied = await copyCell();
await cell(page, 1, 'raw').click();
await pasteText(page, copied);
check('コピーして別のセルへ貼っても元のまま', copied !== '' && (await idOf(1, 'raw')) === 2, copied);
await skipped();
await cell(page, 0, 'name').click();
await cell(page, 2, 'raw').click({ modifiers: ['Shift'] });
await pasteText(page, 'A\tB\nC\tD\nE\tF');
check(
  '範囲の貼り付け: ほかの列は書き、オブジェクトの列だけ残す',
  (await value(0, 'name')) === 'A' && (await value(2, 'name')) === 'E' && (await idOf(0, 'raw')) === 1 && (await idOf(2, 'raw')) === 3 && (await skipped()).length === 3,
);
await cell(page, 0, 'raw').dblclick();
await editorText('打った文字');
check('打って Enter: 元のオブジェクトのまま', (await idOf(0, 'raw')) === 1 && (await cellText(page, 0, 'raw')) === '青木', await value(0, 'raw'));
await page.keyboard.press('Escape');
await cell(page, 0, 'name').click();
await cell(page, 0, 'raw').click({ modifiers: ['Shift'] });
await page.keyboard.press('Control+R');
await waitIdle(page, 200);
check('Ctrl+R で隣の文字を写しても元のまま', (await idOf(0, 'raw')) === 1, await value(0, 'raw'));

// フィルハンドル: 文字の列から右へ引く(オブジェクトの列)・オブジェクトの列を下へ引く(同じ列)。
const dragFill = async (fromRow, fromKey, toRow, toKey) => {
  await cell(page, fromRow, fromKey).click();
  await waitIdle(page, 200);
  const handle = await page.locator('.ssg-fill-handle').first().boundingBox();
  const target = await cell(page, toRow, toKey).boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 6 });
  await page.mouse.up();
  await waitIdle(page, 250);
};
await dragFill(0, 'name', 0, 'raw');
check('フィル(文字の列から右へ): 元のオブジェクトのまま', (await idOf(0, 'raw')) === 1, await value(0, 'raw'));
await dragFill(0, 'raw', 2, 'raw');
check('フィル(同じ列の下へ): オブジェクトを写す', (await idOf(1, 'raw')) === 1 && (await idOf(2, 'raw')) === 1);
await cell(page, 0, 'raw').click();
await page.keyboard.press('Control+Z');
await waitIdle(page, 200);
check('元に戻す: 前のオブジェクト', (await idOf(1, 'raw')) === 2 && (await idOf(2, 'raw')) === 3);
await cell(page, 5, 'raw').click();
await page.keyboard.press('Delete');
await waitIdle(page, 200);
check('Delete では空にできる', !(await value(5, 'raw')), await value(5, 'raw'));

// ───────────────────────── ガイドの 2 つの形 ─────────────────────────
await cell(page, 0, 'pick').click();
await pasteText(page, '上野');
check('候補の列: 名前を貼るとその人のオブジェクト', (await idOf(0, 'pick')) === 3);
await cell(page, 0, 'pick').click();
const pickCopy = await copyCell();
await cell(page, 1, 'pick').click();
await pasteText(page, pickCopy);
check('候補の列: コピーは名前で、貼るとオブジェクト', pickCopy === '上野' && (await idOf(1, 'pick')) === 3, pickCopy);
await cell(page, 1, 'pick').click();
await pasteText(page, 'いない人');
check('候補の列: 知らない名前は元のまま', (await idOf(1, 'pick')) === 3);
await cell(page, 3, 'pick').dblclick();
await waitIdle(page, 250);
await page.locator('[role="option"]', { hasText: '石田' }).first().click();
await waitIdle(page, 250);
check('候補の列: 選ぶとその人のオブジェクト', (await idOf(3, 'pick')) === 2, await value(3, 'pick'));
await cell(page, 0, 'named').click();
await pasteText(page, '石田');
check('名前の列: 貼るとその人のオブジェクト', (await idOf(0, 'named')) === 2);
await skipped();
await cell(page, 0, 'named').click();
await pasteText(page, 'いない人');
const refused = await skipped();
check('名前の列: 知らない名前は断って知らせる', (await idOf(0, 'named')) === 2 && refused[0]?.message === '登録されていない名前です', refused);
await cell(page, 1, 'named').dblclick();
await editorText('上野');
check('名前の列: 打つとその人のオブジェクト', (await idOf(1, 'named')) === 3, await value(1, 'named'));
await page.evaluate(() => window.__grid.applyState({ sort: [{ columnKey: 'named', direction: 'desc' }] }));
await waitIdle(page, 400);
const sorted = await page.evaluate(() => window.__grid.getExportData({ scope: 'view' }).rows.map((row) => row.at(-2)?.text ?? row.cells?.at(-2)?.text));
await page.evaluate(() => window.__grid.applyState({ sort: [] }));
await waitIdle(page, 300);
// 名前(getValue の文字)で比べるので、降順では同じ名前が 1 か所にまとまる(12 行 = 石田 4・青木 3・上野 5)。
check('名前の列: 並べ替えは名前の順', sorted.join('') === '石田'.repeat(4) + '青木'.repeat(3) + '上野'.repeat(5), sorted);

// ───────────────────────── 逃げ道と知らせ ─────────────────────────
await cell(page, 0, 'text').click();
await pasteText(page, '自由な文字');
check('parseClipboardValue が文字を返す列には入る', (await value(0, 'text')) === '自由な文字');
const warned = pageErrors.filter((line) => line.includes('`raw`'));
check('開発時の知らせは止めた列に 1 回だけ', warned.length === 1 && pageErrors.filter((line) => line.includes('値はオブジェクト')).length === 1, warned);
if (BROWSER === 'chromium') await page.screenshot({ path: `${OUT}object-values-${FRAMEWORK}.png` });
const unexpected = unexpectedPageErrors(pageErrors, ['値はオブジェクト']);
check('ページのエラーが無い', unexpected.length === 0, unexpected);
await close();
summary();