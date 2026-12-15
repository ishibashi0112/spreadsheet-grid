// 追加(1.21.0): 詳細フィルター(enableAdvancedFilter)と印刷(print() / printShortcut)の実ブラウザでの確かめ。
//   ?s=basic / ?s=big / ?s=ssrm / ?s=groups に __setProps で渡す。
//   詳細フィルター: openAdvancedFilter() でツールパネルが 560px(狭い画面は画面の幅 - 16px)で開き「+ 条件」へフォーカス・
//   組み立て(列・条件・値)・下書きは表を変えない・「適用」で絞り込みとフォーカス・チップ「詳細」(ツールチップ・押すと開く・×)・
//   上部バーの要約・列フィルターと「かつ」・パネルの「すべてクリア」は列フィルターだけ・選ぶ条件の候補が折り返しても × は 1 行目の
//   右端(段 5 の S5-1)・「いずれでもない」・まとまり・下書きはパネルを閉じても残る・読めない値の aria-invalid・隠した列の条件・
//   狭い画面で横にはみ出さない・serverSide の query.advancedFilter・100 万行の適用の時間・英語。
//   印刷: 見えない枠の印刷のページ(題名・要約・見出しの繰り返し・字の大きさ・用紙の幅に収まる・色の指定)・チェックボックスの ✓・
//   列のグループ・選んだ範囲・5,000 行を超えたら確認の画面(画面の中・フォーカス・Esc・やめる・印刷する)・50,000 行を超えたら案内・
//   印刷の画面を閉じたらフォーカスを戻す・printShortcut の Ctrl+P(編集中は確定してから)・無い表は素通し(Chromium だけ)。
//   window.print は枠の window を読むときに差し替えて数える(本物の印刷の画面は開かない)。
//   段 6c(実アプリの点検の直し): 足した行・消した行の隣へのフォーカス・値の欄の Enter で適用・選ぶ条件の × は候補の後・
//   読めない値の赤い枠と説明・開けないときの開発時の警告・印刷の合計行は折り返さない・縦の結合の区切り・リセットの CSS の下の確認の画面。
//   React 版と Solid 版(SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/)の両方で回す。
//   スクリーンショットは .out/advanced-filter-print-*.png。
import { open, check, skip, summary, OUT, FRAMEWORK, BROWSER, unexpectedPageErrors, waitIdle, focusGrid, clearEvents, events } from './pw.mjs';

const tag = `${FRAMEWORK}-${BROWSER}`;
const isChromium = BROWSER === 'chromium';

// ── 共通の部品 ──
const viewCount = (page) => page.evaluate(() => window.__grid.getRowCounts().shown);
const waitCount = async (page, n, timeout = 5000) => {
  await page.waitForFunction((count) => window.__grid.getRowCounts().shown === count, n, { timeout }).catch(() => {});
  return viewCount(page);
};
const openBuilder = async (page) => {
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await page.waitForSelector('.ssg-advanced-filter', { timeout: 10000 }).catch(() => {});
  await waitIdle(page, 250);
};
const sectionInfo = (page) =>
  page.evaluate(() => {
    const root = document.querySelector('.ssg-advanced-filter');
    if (!root) return null;
    return {
      rows: root.querySelectorAll('[data-ssg-advanced-filter-row]').length,
      groups: root.querySelectorAll('.ssg-advanced-filter-group').length,
      dirty: root.querySelector('[data-ssg-dirty]') !== null,
      state: (root.querySelector('.ssg-advanced-filter-state')?.textContent ?? '').trim(),
      apply: root.querySelector('.ssg-advanced-filter-apply')?.disabled ?? null,
      scrollOverflow: root.scrollWidth - root.clientWidth,
    };
  });
const addCondition = async (page) => {
  await page.locator('.ssg-advanced-filter .ssg-advanced-filter-add-button').first().click();
  await waitIdle(page, 150);
};
// 選択の欄(native の <select>)は値を入れて change を送る(ブラウザごとに一覧の開き方が違うため)。
const setSelect = async (page, label, index, value) => {
  await page.evaluate(
    ({ label, index, value }) => {
      const select = document.querySelectorAll(`.ssg-advanced-filter select[aria-label="${label}"]`)[index];
      if (!select) throw new Error(`select ${label}(${index})がありません`);
      select.focus();
      select.value = value;
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    },
    { label, index, value },
  );
  await waitIdle(page, 150);
};
const typeValue = async (page, index, text, label = '値') => {
  await page.locator(`.ssg-advanced-filter input[aria-label="${label}"]`).nth(index).fill(text);
  await waitIdle(page, 150);
};
const clickApply = async (page) => {
  await page.locator('.ssg-advanced-filter .ssg-advanced-filter-apply').first().click();
  await waitIdle(page, 300);
};
const activeInfo = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return {
      tag: el?.tagName ?? null,
      cls: el?.className && typeof el.className === 'string' ? el.className : null,
      text: (el?.textContent ?? '').trim().slice(0, 20),
      label: el?.getAttribute('aria-label') ?? null,
      inSection: document.querySelector('.ssg-advanced-filter')?.contains(el) ?? false,
      inShell: document.querySelector('.ssg-shell')?.contains(el) ?? false,
    };
  });
const chip = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('.ssg-filter-chip--advanced');
    if (!el) return null;
    return {
      name: (el.querySelector('.ssg-filter-chip-name')?.textContent ?? '').trim(),
      summary: (el.querySelector('.ssg-filter-chip-summary')?.textContent ?? '').trim(),
      tooltip: el.querySelector('.ssg-filter-chip-label')?.getAttribute('data-ssg-tooltip') ?? null,
    };
  });
const topBarText = (page) =>
  page.evaluate(() => [...document.querySelectorAll('.ssg-bar-chip')].map((el) => (el.textContent ?? '').trim()).join(' | '));
const advancedState = (page) => page.evaluate(() => window.__grid.getState().filters.advancedFilter ?? null);

// 枠の window.print を差し替えて数え、印刷のページの HTML と測った値を控える(本物の印刷の画面は開かない)。
const installPrintSpy = (page) =>
  page.evaluate(() => {
    window.__printCalls = [];
    const descriptor = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
      configurable: true,
      get() {
        const win = descriptor.get.call(this);
        if (win && !win.__ssgPrintSpied) {
          win.__ssgPrintSpied = true;
          const frame = this;
          win.print = () => {
            const doc = frame.contentDocument;
            const table = doc?.querySelector('.ssg-print-table');
            window.__printCalls.push({
              html: doc?.documentElement.outerHTML ?? '',
              frameWidth: frame.getBoundingClientRect().width,
              tableWidth: table ? table.getBoundingClientRect().width : null,
              fontSize: table ? getComputedStyle(table).fontSize : null,
              zoom: table ? table.style.getPropertyValue('zoom') : null,
            });
          };
        }
        return win;
      },
    });
  });
const printCalls = (page) => page.evaluate(() => window.__printCalls.length);
const lastPrint = (page) => page.evaluate(() => window.__printCalls.at(-1) ?? null);
const frameDoc = (page, fn, arg) =>
  page.evaluate(
    ({ source, arg }) => {
      const frame = document.querySelector('iframe.ssg-print-frame');
      if (!frame?.contentDocument) return null;
      // eslint-disable-next-line no-new-func
      return new Function('doc', 'arg', `return (${source})(doc, arg);`)(frame.contentDocument, arg);
    },
    { source: fn.toString(), arg },
  );
// 印刷の画面を閉じた合図(afterprint)を枠へ送る。枠は次のタスクで外れる。
const finishPrint = async (page) => {
  await page.evaluate(() => {
    const frame = document.querySelector('iframe.ssg-print-frame');
    frame?.contentWindow?.dispatchEvent(new Event('afterprint'));
  });
  await waitIdle(page, 150);
};
const runPrint = (page, options) => page.evaluate((o) => window.__grid.print(o), options ?? undefined);

// ── 詳細フィルター: 開く・幅・フォーカス・組み立て・下書き・適用 ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=200', viewport: { width: 1400, height: 820 } });
  await page.evaluate(() => window.__setProps({ enableAdvancedFilter: true }));
  await waitIdle(page, 200);
  const total = await viewCount(page);
  await openBuilder(page);
  const panel = await page.evaluate(() => {
    const el = document.querySelector('.ssg-toolpanel');
    const r = el?.getBoundingClientRect();
    return r ? { width: Math.round(r.width), left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: innerWidth, vh: innerHeight } : null;
  });
  check('開く: openAdvancedFilter() でツールパネルが 560px で画面の中に開く', panel?.width === 560 && panel.left >= 0 && panel.right <= panel.vw && panel.bottom <= panel.vh, panel);
  const focus0 = await activeInfo(page);
  check('開く: 条件が無いときは「+ 条件」へフォーカス', focus0.inSection && focus0.text === '+ 条件', focus0);

  // 条件を足す(名前 を含む "item-00001" = 10 行)。
  await addCondition(page);
  const s1 = await sectionInfo(page);
  check('組み立て: 「+ 条件」で条件の行が 1 つ・値が無い間は「適用」は押せない形のまま変化なし', s1?.rows === 1, s1);
  await setSelect(page, '列', 0, 'name');
  await typeValue(page, 0, 'item-00001');
  const s2 = await sectionInfo(page);
  check('下書き: 値を入れると「適用していない変更」・表は変わらない', s2?.dirty === true && s2.apply === false && (await viewCount(page)) === total, { s2, count: await viewCount(page), total });
  await clickApply(page);
  const applied = await waitCount(page, 10);
  check('適用: 名前に "item-00001" を含む 10 行に絞る', applied === 10, applied);
  await page.waitForTimeout(100);
  const focus1 = await activeInfo(page);
  check('適用: フォーカスは押せなくなった「適用」ではなく組み立ての画面の最初の操作(段 5 の QA-8)', focus1.inSection && !String(focus1.cls).includes('ssg-advanced-filter-apply'), focus1);
  const c1 = await chip(page);
  check('チップ: 「詳細」と要約・ツールチップに全文', c1?.name === '詳細' && c1.summary.includes('item-00001') && (c1.tooltip ?? '').includes('item-00001'), c1);
  const bar1 = await topBarText(page);
  check('上部バー: 絞り込みの要約に「詳細」', bar1.includes('詳細'), bar1);

  // 列フィルターと「かつ」: カテゴリ A だけ。
  await page.evaluate(() => window.__grid.applyState({ filters: { columnFilters: { category: { kind: 'set', values: ['A'] } } , advancedFilter: window.__grid.getState().filters.advancedFilter } }));
  const both = await page.evaluate(() =>
    window.__rows().filter((r) => r.name.includes('item-00001') && r.category === 'A').length,
  );
  const andCount = await waitCount(page, both);
  check('かつ: 列フィルター(カテゴリ A)と詳細フィルターが両方効く', andCount === both && both > 0 && both < 10, { andCount, both });

  // パネルの「すべてクリア」は列フィルターだけを外す。
  const clearAll = page.locator('.ssg-toolpanel button', { hasText: 'すべてクリア' }).first();
  if ((await clearAll.count()) > 0) {
    await clearAll.click();
    await waitIdle(page, 300);
    const after = await waitCount(page, 10);
    check('すべてクリア(パネル): 列フィルターだけを外し詳細フィルターは残す', after === 10 && (await advancedState(page)) !== null, after);
  } else {
    skip('すべてクリア(パネル)', 'ボタンが見つからない');
  }

  // 「いずれでもない」(選ぶ条件の否定)。
  await setSelect(page, '列', 0, 'category');
  await page.waitForSelector('.ssg-advanced-filter .ssg-advanced-filter-choice', { timeout: 3000 }).catch(() => {});
  const operatorOptions = await page.evaluate(() =>
    [...(document.querySelector('.ssg-advanced-filter select[aria-label="条件"]')?.options ?? [])].map((o) => o.value),
  );
  const noneOf = operatorOptions.find((v) => /none|not/i.test(v));
  if (noneOf) {
    await setSelect(page, '条件', 0, noneOf);
    await page.locator('.ssg-advanced-filter .ssg-advanced-filter-choice').first().click();
    await waitIdle(page, 150);
    await clickApply(page);
    const notA = await page.evaluate(() => window.__rows().filter((r) => r.category !== window.__rows()[0].category).length);
    const got = await waitCount(page, notA);
    const st = await advancedState(page);
    check('いずれでもない: 選んだ候補でない行・状態は set include + not', got === notA && st?.items?.[0]?.not === true && st.items[0].filter.mode !== 'exclude', { got, notA, st });
  } else {
    skip('いずれでもない', `条件の候補に否定が無い: ${operatorOptions.join(',')}`);
  }

  // 選ぶ条件の候補が折り返しても × は 1 行目の右端(S5-1)。狭い画面で見る(候補が 2 行以上になる幅)。
  // WebDriver のブラウザ(Firefox・WebKitGTK)は窓を約 500px より狭くできないので、そのときは飛ばす。
  let narrowViewport = true;
  try {
    await page.setViewportSize({ width: 380, height: 820 });
  } catch (error) {
    if (error?.code !== 'WD_VIEWPORT') throw error;
    narrowViewport = false;
    skip('狭い画面: パネルの幅・はみ出し・× の位置(段 5 の S5-1)', `窓を 380px にできない: ${error.message}`);
  }
  if (narrowViewport) {
    await waitIdle(page, 300);
    // カテゴリの候補(列の filterOptions)に長い名前を付けて、候補のボタンが折り返す形にする。
    await page.evaluate(() =>
      window.__setColumns(
        window.__columns().map((c) =>
          c.key === 'category'
            ? { ...c, filterOptions: ['A', 'B', 'C', 'D'].map((v) => ({ value: v, label: `在庫の区分 ${v}(長い名前)` })) }
            : c,
        ),
      ),
    );
    await waitIdle(page, 200);
    await setSelect(page, '列', 0, 'category');
    await setSelect(page, '条件', 0, 'anyOf');
    await page.waitForSelector('.ssg-advanced-filter .ssg-advanced-filter-choice', { timeout: 3000 }).catch(() => {});
    const narrow = await page.evaluate(() => {
      const panelRect = document.querySelector('.ssg-toolpanel')?.getBoundingClientRect();
      const row = document.querySelector('.ssg-advanced-filter [data-ssg-advanced-filter-row]');
      const remove = row?.querySelector('.ssg-advanced-filter-remove')?.getBoundingClientRect();
      const column = row?.querySelector('select[aria-label="列"]')?.getBoundingClientRect();
      const choices = [...(row?.querySelectorAll('.ssg-advanced-filter-choice') ?? [])].map((el) => el.getBoundingClientRect().top);
      const root = document.querySelector('.ssg-advanced-filter');
      return {
        panelWidth: panelRect ? Math.round(panelRect.width) : null,
        panelLeft: panelRect?.left ?? null,
        vw: innerWidth,
        removeTop: remove?.top ?? null,
        removeRight: remove?.right ?? null,
        rowRight: row?.getBoundingClientRect().right ?? null,
        columnTop: column?.top ?? null,
        choiceLines: new Set(choices.map((t) => Math.round(t))).size,
        overflow: root ? root.scrollWidth - root.clientWidth : null,
      };
    });
    check('狭い画面: パネルは画面の幅 - 16px で画面の中', narrow.panelWidth === narrow.vw - 16 && narrow.panelLeft >= 0, narrow);
    check('狭い画面: 組み立ての画面は横にはみ出さない', narrow.overflow !== null && narrow.overflow <= 1, narrow);
    check(
      '× の位置: 候補が何行でも × は列の欄と同じ行の右端(段 5 の S5-1)',
      narrow.choiceLines >= 2 && narrow.removeTop !== null && narrow.columnTop !== null && Math.abs(narrow.removeTop - narrow.columnTop) < 8 && narrow.rowRight - narrow.removeRight < 12,
      narrow,
    );
    await page.screenshot({ path: `${OUT}advanced-filter-print-${tag}-narrow.png` });
  }
  await page.setViewportSize({ width: 1400, height: 820 });
  await waitIdle(page, 300);

  // 読めない値は値の欄だけ aria-invalid(QA-9)・条件のまとまりの名前。
  await setSelect(page, '列', 0, 'price');
  await typeValue(page, 0, 'abc');
  const invalid = await page.evaluate(() => ({
    invalid: [...document.querySelectorAll('.ssg-advanced-filter [aria-invalid="true"]')].map((el) => el.getAttribute('aria-label')),
    groups: [...document.querySelectorAll('.ssg-advanced-filter [data-ssg-advanced-filter-row]')].map((el) => `${el.getAttribute('role')}:${el.getAttribute('aria-label')}`),
  }));
  check('読み上げ: 読めない値の欄だけ aria-invalid・条件の行は「条件 1」の group', invalid.invalid.length === 1 && invalid.invalid[0] === '値' && invalid.groups[0] === 'group:条件 1', invalid);

  // 元に戻す: 下書きを捨てて適用中の形へ。
  await page.locator('.ssg-advanced-filter .ssg-advanced-filter-revert').first().click();
  await waitIdle(page, 200);
  const reverted = await sectionInfo(page);
  check('元に戻す: 下書きを捨てて適用中の形へ(変更の印が消える)', reverted?.dirty === false && reverted.rows === 1, reverted);

  // まとまり: 「+ まとまり」でまとまりの中に条件。
  const addGroup = page.locator('.ssg-advanced-filter .ssg-advanced-filter-add-button').filter({ hasText: 'まとまり' }).first();
  if ((await addGroup.count()) > 0) {
    await addGroup.click();
    await waitIdle(page, 200);
    const g = await sectionInfo(page);
    check('まとまり: 「+ まとまり」でまとまりが 1 つと条件の行', g?.groups === 1 && g.rows >= 2, g);
  } else {
    skip('まとまり', '「+ まとまり」が見つからない');
  }

  // 下書きはパネルを閉じても残る。
  await page.evaluate(() => window.__grid.closeFilterManager());
  await waitIdle(page, 200);
  await openBuilder(page);
  const kept = await sectionInfo(page);
  // 値の無い条件だけのまとまりは効かない(「適用」も「元に戻す」も押せないまま)が、下書きには残る。
  check('下書き: パネルを閉じて開き直しても残る(値の無いまとまりも)', kept?.groups === 1 && kept.rows === 2, kept);
  // まとまりの中の条件は列の欄の 2 つ目(1 つ目は適用中の「いずれでもない」= 値の欄が無い)。
  await setSelect(page, '列', 1, 'name');
  await page.locator('.ssg-advanced-filter .ssg-advanced-filter-group input[aria-label="値"]').first().fill('item-0001');
  await waitIdle(page, 150);
  const keptDirty = await sectionInfo(page);
  check('下書き: まとまりの中の条件に値を入れると「適用していない変更」', keptDirty?.dirty === true && keptDirty.apply === false, keptDirty);
  await page.locator('.ssg-advanced-filter .ssg-advanced-filter-revert').first().click();
  await waitIdle(page, 150);

  // チップを押すと組み立ての画面、× で外す。
  await page.evaluate(() => window.__grid.closeFilterManager());
  await waitIdle(page, 200);
  await page.locator('.ssg-filter-chip--advanced .ssg-filter-chip-label').first().click();
  await page.waitForSelector('.ssg-advanced-filter', { timeout: 5000 }).catch(() => {});
  await waitIdle(page, 200);
  check('チップ: 押すと組み立ての画面を開く', (await sectionInfo(page)) !== null);
  await page.evaluate(() => window.__grid.closeFilterManager());
  await waitIdle(page, 200);
  await page.locator('.ssg-filter-chip--advanced .ssg-filter-chip-clear').first().click();
  const cleared = await waitCount(page, total);
  check('チップ: × で詳細フィルターを外す(行が戻り、チップが消える)', cleared === total && (await chip(page)) === null && (await advancedState(page)) === null, { cleared, total });
  await page.screenshot({ path: `${OUT}advanced-filter-print-${tag}-builder.png` });
  check('例外なし(詳細フィルター)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── 詳細フィルター: 実アプリの点検の直し(段 6c)= 足した行・消した行の隣へのフォーカス・値の欄の Enter で適用・
//   選ぶ条件の × は候補の後(読む順)・読めない値の赤い枠と説明・開けないときの開発時の警告 ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=200', viewport: { width: 1400, height: 820 } });
  await page.evaluate(() => window.__setProps({ enableAdvancedFilter: true }));
  await waitIdle(page, 200);
  await openBuilder(page);
  await addCondition(page);
  await page.waitForTimeout(100);
  const focusAdded = await activeInfo(page);
  check('フォーカス: 「+ 条件」の後は足した行の列の選択へ(段 6c の AF1-06 ほか)', focusAdded.inSection && focusAdded.label === '列', focusAdded);
  await setSelect(page, '列', 0, 'name');
  await page.locator('.ssg-advanced-filter input[aria-label="値"]').first().fill('item-00001');
  await waitIdle(page, 120);
  await page.locator('.ssg-advanced-filter input[aria-label="値"]').first().focus();
  await page.keyboard.press('Enter');
  const enterApplied = await waitCount(page, 10);
  await page.waitForTimeout(100);
  const focusEnter = await activeInfo(page);
  check('Enter: 値の欄の Enter で適用し、フォーカスは値の欄のまま(段 6c の AF5-04 ほか)', enterApplied === 10 && (await advancedState(page)) !== null && focusEnter.label === '値', { enterApplied, focusEnter });

  // 2 つ目の条件(「のどれか」)。候補が × より前(読む順)で、見た目の × は 1 段目の右端。
  await addCondition(page);
  await page.waitForTimeout(100);
  const focusSecond = await activeInfo(page);
  await setSelect(page, '列', 1, 'category');
  await setSelect(page, '条件', 1, 'anyOf');
  await page.waitForSelector('.ssg-advanced-filter [data-ssg-advanced-filter-row]:nth-of-type(2) .ssg-advanced-filter-choice, .ssg-advanced-filter .ssg-advanced-filter-choice', { timeout: 3000 }).catch(() => {});
  const order = await page.evaluate(() => {
    const row = document.querySelectorAll('.ssg-advanced-filter [data-ssg-advanced-filter-row]')[1];
    const choice = row?.querySelector('.ssg-advanced-filter-choice');
    const remove = row?.querySelector('.ssg-advanced-filter-remove');
    const column = row?.querySelector('select[aria-label="列"]');
    if (!choice || !remove || !column) return null;
    return {
      choiceBeforeRemove: (choice.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      removeTop: Math.round(remove.getBoundingClientRect().top),
      columnTop: Math.round(column.getBoundingClientRect().top),
      choiceTop: Math.round(choice.getBoundingClientRect().top),
    };
  });
  check(
    '読む順: 「のどれか」の候補は × より前・見た目の × は列の欄と同じ段(段 6c)',
    focusSecond.label === '列' && order?.choiceBeforeRemove === true && Math.abs(order.removeTop - order.columnTop) < 8 && order.choiceTop > order.columnTop,
    { focusSecond, order },
  );
  // × で 2 つ目を消すと、隣(前の行)へ。
  await page.locator('.ssg-advanced-filter [data-ssg-advanced-filter-row]').nth(1).locator('.ssg-advanced-filter-remove').click();
  await waitIdle(page, 150);
  const focusRemoved = await page.evaluate(() => {
    const el = document.activeElement;
    const rows = [...document.querySelectorAll('.ssg-advanced-filter [data-ssg-advanced-filter-row]')];
    return { rows: rows.length, inFirstRow: rows[0]?.contains(el) ?? false, label: el?.getAttribute('aria-label') ?? null };
  });
  check('フォーカス: × で消した後は隣の行へ(body へ落とさない。段 6c の AF2-04)', focusRemoved.rows === 1 && focusRemoved.inFirstRow, focusRemoved);

  // 読めない値: 赤い枠・説明を aria-describedby で読む・Enter では適用しない。
  await setSelect(page, '列', 0, 'price');
  await typeValue(page, 0, 'abc');
  const invalid = await page.evaluate(() => {
    const input = document.querySelector('.ssg-advanced-filter input[aria-label="値"]');
    const root = document.querySelector('.ssg-advanced-filter');
    if (!input || !root) return null;
    const probe = document.createElement('span');
    probe.style.color = 'var(--ssg-danger)';
    root.appendChild(probe);
    const danger = getComputedStyle(probe).color;
    probe.remove();
    const ids = (input.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
    const described = ids.map((id) => (document.getElementById(id)?.textContent ?? '').trim()).filter(Boolean);
    return { invalid: input.getAttribute('aria-invalid'), border: getComputedStyle(input).borderTopColor, danger, described };
  });
  check('読めない値: 赤い枠と aria-describedby の説明(段 6c の AF5-02)', invalid?.invalid === 'true' && invalid.border === invalid.danger && invalid.described.length > 0, invalid);
  const beforeEnter = JSON.stringify(await advancedState(page));
  await page.locator('.ssg-advanced-filter input[aria-label="値"]').first().focus();
  await page.keyboard.press('Enter');
  await waitIdle(page, 200);
  check('読めない値: Enter では適用しない', JSON.stringify(await advancedState(page)) === beforeEnter && (await viewCount(page)) === 10);
  await page.locator('.ssg-advanced-filter .ssg-advanced-filter-revert').first().click();
  await waitIdle(page, 150);
  check('例外なし(段 6c の組み立ての画面)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);

  // 開けないとき(enableAdvancedFilter の無い表)は開発時に 1 回知らせる(段 6c の AF2-08)。
  await page.evaluate(() => window.__grid.closeFilterManager());
  await page.evaluate(() => window.__setProps({ enableAdvancedFilter: false }));
  await waitIdle(page, 200);
  const warnBefore = pageErrors.length;
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await waitIdle(page, 200);
  const warnings = pageErrors.slice(warnBefore);
  check(
    '開けないとき: openAdvancedFilter() は開かず、開発時に enableAdvancedFilter を名指しで警告',
    (await sectionInfo(page)) === null && warnings.some((w) => w.includes('openAdvancedFilter') && w.includes('enableAdvancedFilter')),
    warnings,
  );
  check('例外なし(開けないとき)', unexpectedPageErrors(pageErrors, ['openAdvancedFilter']).length === 0, pageErrors);
  await close();
}

// ── 詳細フィルター: 隠した列の条件・英語 ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=100&lang=en', viewport: { width: 1400, height: 820 } });
  await page.evaluate(() => window.__setProps({ enableAdvancedFilter: true }));
  // 隠した列(非表示)に絞り込みの種類を付ける(種類の無い列の条件は読み取り専用の行になるため)。
  await page.evaluate(() => window.__setColumns(window.__columns().map((c) => (c.key === 'secret' ? { ...c, filterType: 'text' } : c))));
  await waitIdle(page, 200);
  await page.evaluate(() =>
    window.__grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'secret', filter: { kind: 'text', value: 's1' } }] } } }),
  );
  const expected = await page.evaluate(() => window.__rows().filter((r) => String(r.secret).includes('s1')).length);
  const got = await waitCount(page, expected);
  check('隠した列: 状態で渡した隠した列の条件も効く', got === expected, { got, expected });
  await openBuilder(page);
  await addCondition(page);
  const options = await page.evaluate(() =>
    [...document.querySelectorAll('.ssg-advanced-filter select[aria-label="Column"]')].map((s) => [...s.options].map((o) => o.value)),
  );
  check(
    '隠した列: その条件の列の欄にだけ出て、新しい条件の候補には出ない(段 5)',
    options.length === 2 && options[0].includes('secret') && !options[1].includes('secret'),
    options,
  );
  const japanese = await page.evaluate(() => {
    const text = document.querySelector('.ssg-advanced-filter')?.textContent ?? '';
    // ハーネスの列名(日本語)は除く。
    const titles = ['ID', '名前', '数量', '単価', 'カテゴリ', '日付', '有効', '備考', 'スコア', 'カスタム', '状態', '非表示'];
    let rest = text;
    for (const t of titles) rest = rest.split(t).join('');
    return rest.match(/[　-ヿ一-鿿＀-￯]/g) ?? [];
  });
  check('英語: 組み立ての画面に日本語の文言が残らない', japanese.length === 0, japanese.join(''));
  check('例外なし(隠した列・英語)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── 詳細フィルター: serverSide の query ──
{
  const { page, pageErrors, close } = await open('ssrm', { viewport: { width: 1400, height: 820 } });
  await page.evaluate(() => window.__setProps({ enableAdvancedFilter: true }));
  await page.waitForFunction(() => window.__ssrm.calls.length > 0, null, { timeout: 5000 }).catch(() => {});
  await waitIdle(page, 300);
  const before = await page.evaluate(() => window.__ssrm.calls.length);
  await page.evaluate(() =>
    window.__grid.applyState({ filters: { advancedFilter: { join: 'or', items: [{ columnKey: 'name', filter: { kind: 'text', value: '0001' } }] } } }),
  );
  await page.waitForFunction((n) => window.__ssrm.calls.length > n, before, { timeout: 5000 }).catch(() => {});
  const query = await page.evaluate(() => window.__ssrm.calls.at(-1)?.query ?? null);
  check('serverSide: 取り直しの query に advancedFilter', query?.advancedFilter?.join === 'or' && query.advancedFilter.items?.[0]?.columnKey === 'name', query);
  check('例外なし(serverSide)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── 詳細フィルター: 100 万行の適用の時間 ──
{
  const { page, pageErrors, close } = await open('big', { viewport: { width: 1400, height: 820 } });
  await page.evaluate(() => window.__setProps({ enableAdvancedFilter: true }));
  await waitIdle(page, 300);
  const expected = await page.evaluate(() => window.__rows().filter((r) => r.category === 'A' || (typeof r.qty === 'number' && r.qty >= 990)).length);
  const t0 = Date.now();
  await page.evaluate(() =>
    window.__grid.applyState({
      filters: {
        advancedFilter: {
          join: 'or',
          items: [
            { columnKey: 'category', filter: { kind: 'set', values: ['A'] } },
            { columnKey: 'qty', filter: { kind: 'number', raw: '>=990', parsed: { mode: 'comparison', operator: '>=', value: 990 } } },
          ],
        },
      },
    }),
  );
  const got = await waitCount(page, expected, 30000);
  const ms = Date.now() - t0;
  check(`100 万行: 「または」の 2 つの条件で ${expected.toLocaleString()} 行・${ms}ms(開発ビルド・10 秒以内)`, got === expected && ms < 10000, { got, expected, ms });
  check('例外なし(100 万行)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── 印刷: ページの中身・用紙の幅・色・チェックボックス・閉じた後のフォーカス ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=60', viewport: { width: 1400, height: 820 } });
  await installPrintSpy(page);
  await page.evaluate(() => window.__grid.setActiveCell({ row: 2, col: 1 }));
  await focusGrid(page);
  await waitIdle(page, 150);
  const result = await runPrint(page, { title: '在庫の一覧' });
  check('print(): opened と行の数(データの行)', result?.status === 'opened' && result.rowCount === 60, result);
  check('print(): 枠の window.print を 1 回呼ぶ', (await printCalls(page)) === 1);
  const doc = await frameDoc(page, (d) => ({
    title: (d.querySelector('.ssg-print-title')?.textContent ?? '').trim(),
    summary: (d.querySelector('.ssg-print-summary')?.textContent ?? '').trim(),
    theadRows: d.querySelectorAll('thead tr').length,
    theadDisplay: d.querySelector('thead') ? d.defaultView.getComputedStyle(d.querySelector('thead')).display : null,
    bodyRows: d.querySelectorAll('tbody tr').length,
    adjust: d.body ? d.defaultView.getComputedStyle(d.body).getPropertyValue('print-color-adjust') || d.defaultView.getComputedStyle(d.body).getPropertyValue('-webkit-print-color-adjust') : null,
    checkbox: [...d.querySelectorAll('tbody tr')].slice(0, 3).map((tr) => tr.children[[...d.querySelectorAll('thead th')].findIndex((th) => th.textContent.trim() === '有効')]?.textContent ?? null),
    secret: [...d.querySelectorAll('thead th')].some((th) => th.textContent.trim() === '非表示'),
    page: [...d.querySelectorAll('style')].map((s) => s.textContent).join('').match(/@page\s*\{[^}]*\}/)?.[0] ?? null,
  }));
  check('印刷のページ: 題名・要約(行の数と日時)', doc?.title === '在庫の一覧' && /60 行・印刷 \d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(doc.summary), doc);
  check('印刷のページ: 見出しは <thead>(ページごとに繰り返す = table-header-group)・本体 60 行', doc?.theadRows >= 1 && doc.theadDisplay === 'table-header-group' && doc.bodyRows === 60, doc);
  check('印刷のページ: 画面の色のまま(print-color-adjust: exact)と @page の向き', doc?.adjust === 'exact' && /portrait/.test(doc.page ?? ''), doc);
  check('印刷のページ: チェックボックスの列は ✓ と空(段 5 の QB-7)・隠した列は入れない', doc?.checkbox?.every((t) => t === '✓' || t === '') && doc.checkbox.includes('✓') && !doc.secret, doc);
  const fit = await lastPrint(page);
  check('用紙の幅: 横に長い表は字を小さくするか縮めて、枠(印刷できる幅)の中に収める', fit && fit.tableWidth !== null && fit.tableWidth <= fit.frameWidth + 1, { frameWidth: fit?.frameWidth, tableWidth: fit?.tableWidth, fontSize: fit?.fontSize, zoom: fit?.zoom });
  // 印刷の画面を閉じたらフォーカスを表へ戻す(QB-1)。
  await page.evaluate(() => document.querySelector('iframe.ssg-print-frame')?.contentWindow?.focus());
  await finishPrint(page);
  const afterPrint = await activeInfo(page);
  check('閉じた後: 枠を外し、フォーカスを表へ戻す(段 5 の QB-1)', (await page.evaluate(() => document.querySelector('iframe.ssg-print-frame') === null)) && afterPrint.inShell, afterPrint);

  // 選んだ範囲・横向き・要約なし。
  await page.evaluate(() => window.__grid.selectRange({ start: { row: 0, col: 1 }, end: { row: 2, col: 2 } }));
  await waitIdle(page, 120);
  await runPrint(page, { scope: 'selection', orientation: 'landscape', summary: false });
  const sel = await frameDoc(page, (d) => ({
    head: [...d.querySelectorAll('thead th')].map((th) => th.textContent.trim()),
    rows: d.querySelectorAll('tbody tr').length,
    summary: d.querySelector('.ssg-print-summary') !== null,
    page: [...d.querySelectorAll('style')].map((s) => s.textContent).join('').match(/@page\s*\{[^}]*\}/)?.[0] ?? null,
  }));
  check("scope 'selection': 選んだ 3 行 × 2 列・横向き・要約なし", sel?.rows === 3 && sel.head.length === 2 && !sel.summary && /landscape/.test(sel.page ?? ''), sel);
  await finishPrint(page);

  // 詳細フィルターの効く表の要約。
  await page.evaluate(() => window.__setProps({ enableAdvancedFilter: true }));
  await page.evaluate(() =>
    window.__grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'item-00001' } }] } } }),
  );
  await waitCount(page, 10);
  await runPrint(page);
  const sum = await frameDoc(page, (d) => (d.querySelector('.ssg-print-summary')?.textContent ?? '').trim());
  check('要約: 詳細フィルターは「詳細: …」・行の数は絞った後', /詳細: /.test(sum ?? '') && /10 行/.test(sum ?? ''), sum);
  await finishPrint(page);
  await page.screenshot({ path: `${OUT}advanced-filter-print-${tag}-print.png` });
  check('例外なし(印刷)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── 印刷: 列のグループ・合計行 ──
{
  const { page, pageErrors, close } = await open('groups', { query: 'n=30', viewport: { width: 1400, height: 820 } });
  await installPrintSpy(page);
  await runPrint(page);
  const g = await frameDoc(page, (d) => ({
    headRows: d.querySelectorAll('thead tr').length,
    groupNames: [...d.querySelectorAll('thead th')].map((th) => th.textContent.trim()).filter((t) => ['商品', '金額', '情報'].includes(t)),
  }));
  check('列のグループ: 見出しの段を足してグループの名前を書く', g?.headRows >= 2 && g.groupNames.length >= 2, g);
  await finishPrint(page);
  check('例外なし(列のグループ)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── 印刷: 5,000 行を超えたら確認・50,000 行を超えたら案内 ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=6000', viewport: { width: 1400, height: 820 } });
  await installPrintSpy(page);
  await page.evaluate(() => window.__grid.setActiveCell({ row: 0, col: 1 }));
  await focusGrid(page);
  await waitIdle(page, 150);
  // 確かめの画面の間は print() の Promise が決まらない。WebDriver(Firefox)は命令を順に待つので、Promise を返さず結果は後で読む。
  const startPrint = () =>
    page.evaluate(() => {
      window.__lastPrintResult = null;
      void window.__grid.print().then((r) => (window.__lastPrintResult = r));
    });
  const settledPrint = async () => {
    for (let i = 0; i < 50; i += 1) {
      const r = await page.evaluate(() => window.__lastPrintResult);
      if (r) return r;
      await waitIdle(page, 100);
    }
    return null;
  };
  await startPrint();
  await page.waitForSelector('dialog.ssg-print-confirm', { timeout: 5000 }).catch(() => {});
  await waitIdle(page, 150);
  const dialog = await page.evaluate(() => {
    const el = document.querySelector('dialog.ssg-print-confirm');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      open: el.open,
      text: (el.querySelector('p')?.textContent ?? '').trim(),
      inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      focus: document.activeElement?.className ?? null,
      labelled: el.getAttribute('aria-labelledby') === el.querySelector('h2')?.id,
    };
  });
  check('確認: 6,000 行で確認の画面(画面の中・3 桁の区切り・名前)', dialog?.open && dialog.inView && dialog.labelled && dialog.text.startsWith('6,000 行を印刷します'), dialog);
  check('確認: フォーカスは「印刷する」', String(dialog?.focus).includes('ssg-print-confirm-continue'), dialog?.focus);
  await page.keyboard.press('Escape');
  await settledPrint();
  await waitIdle(page, 150);
  const cancelled = await page.evaluate(() => ({ result: window.__lastPrintResult, open: document.querySelector('dialog.ssg-print-confirm') !== null, inShell: document.querySelector('.ssg-shell').contains(document.activeElement) }));
  check('確認: Esc でやめる(cancelled)・閉じてフォーカスは表へ', cancelled.result?.status === 'cancelled' && !cancelled.open && cancelled.inShell && (await printCalls(page)) === 0, cancelled);
  await startPrint();
  await page.waitForSelector('dialog.ssg-print-confirm', { timeout: 5000 }).catch(() => {});
  await page.locator('dialog.ssg-print-confirm .ssg-print-confirm-continue').first().click();
  const opened = await settledPrint();
  check('確認: 「印刷する」で opened・6,000 行', opened?.status === 'opened' && opened.rowCount === 6000 && (await printCalls(page)) === 1, opened);
  await finishPrint(page);
  check('例外なし(確認)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}
{
  const { page, pageErrors, close } = await open('big', { viewport: { width: 1400, height: 820 } });
  await installPrintSpy(page);
  const result = await runPrint(page);
  await waitIdle(page, 200);
  const notice = await page.evaluate(() => (document.querySelector('.ssg-grid-notice')?.textContent ?? '').trim());
  check('上限: 100 万行は tooMany と案内(区切りつき)・枠を作らない', result?.status === 'tooMany' && notice.includes('1,000,000') && notice.includes('50,000') && (await printCalls(page)) === 0, { result, notice });
  check('例外なし(上限)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── 印刷: 実アプリの点検の直し(段 6c)= 合計行の数は折り返さない・縦の結合は 8 行ごとに区切って値を書き直す・
//   リセットの CSS(Tailwind v4 の preflight の margin: 0)の下でも確認の画面は画面の中央 ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=40', viewport: { width: 1400, height: 820 } });
  await installPrintSpy(page);
  await page.evaluate(() => {
    const rows = window.__makeRows(40, 1).map((row, i) => ({ ...row, category: i < 20 ? '長期' : `区分 ${Math.floor(i / 4)}` }));
    window.__setRows(rows);
    window.__setColumns(window.__columns().map((c) => (c.key === 'category' ? { ...c, spanRows: true, editor: undefined } : c)));
    window.__setProps({ totalRow: true });
  });
  await waitIdle(page, 300);
  const printed = await runPrint(page);
  const doc = await frameDoc(page, (d) => {
    const view = d.defaultView;
    const totalCells = [...d.querySelectorAll('tr.ssg-print-total td')];
    const spans = [...d.querySelectorAll('tbody td[rowspan]')].map((td) => ({ text: td.textContent.trim(), rowSpan: Number(td.getAttribute('rowspan')) }));
    return {
      totalCells: totalCells.length,
      // 集計の値のセル(数)。最初の列の名前(「合計」)は折り返してよい。
      totalNoWrap: totalCells.filter((td) => /\d/.test(td.textContent)).every((td) => view.getComputedStyle(td).whiteSpace === 'nowrap'),
      totalValues: totalCells.filter((td) => /\d/.test(td.textContent)).length,
      longRun: spans.filter((s) => s.text === '長期').map((s) => s.rowSpan),
      maxSpan: Math.max(0, ...spans.map((s) => s.rowSpan)),
      firstRowCells: d.querySelector('tbody tr')?.children.length ?? 0,
    };
  });
  check('印刷: 合計行の数は折り返さない(段 6c の AF1-01)', printed?.status === 'opened' && doc?.totalValues > 0 && doc.totalNoWrap, { printed, doc });
  check(
    '印刷: 縦の結合は 8 行ごとに区切り、区切りの先頭にも値を書く(1 ページ目が空にならない。段 6c の AF3-01)',
    JSON.stringify(doc?.longRun) === JSON.stringify([8, 8, 4]) && doc.maxSpan <= 8 && doc.firstRowCells > 1,
    doc,
  );
  await finishPrint(page);
  check('例外なし(段 6c の印刷)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=6000', viewport: { width: 1400, height: 820 } });
  await installPrintSpy(page);
  // Tailwind v4 の preflight と同じリセット(すべての要素の margin を 0)。
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.textContent = '*, ::before, ::after, ::backdrop { margin: 0; padding: 0; }';
    document.head.appendChild(style);
  });
  await page.evaluate(() => {
    window.__lastPrintResult = null;
    void window.__grid.print().then((r) => (window.__lastPrintResult = r));
  });
  await page.waitForSelector('dialog.ssg-print-confirm', { timeout: 5000 }).catch(() => {});
  await waitIdle(page, 150);
  const box = await page.evaluate(() => {
    const el = document.querySelector('dialog.ssg-print-confirm');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(innerWidth - r.right), top: Math.round(r.top), bottom: Math.round(innerHeight - r.bottom) };
  });
  check(
    '確認の画面: リセットの CSS の下でも画面の中央(段 6c の AF2-01)',
    box !== null && Math.abs(box.left - box.right) <= 2 && Math.abs(box.top - box.bottom) <= 2 && box.left > 16,
    box,
  );
  await page.keyboard.press('Escape');
  await waitIdle(page, 200);
  check('例外なし(確認の画面の中央)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

// ── printShortcut の Ctrl+P ──
{
  const { page, pageErrors, close } = await open('basic', { query: 'n=40', viewport: { width: 1400, height: 820 } });
  await installPrintSpy(page);
  await page.evaluate(() => window.__setProps({ printShortcut: true }));
  await page.evaluate(() => window.__grid.setActiveCell({ row: 1, col: 1 }));
  await focusGrid(page);
  await waitIdle(page, 150);
  const prevented = await page.evaluate(() => {
    // 表がイベントの伝わりを止めても見えるよう、捕まえる段で控え、送り終えてから defaultPrevented を読む。
    window.__ctrlPEvent = null;
    window.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 'p') window.__ctrlPEvent = e;
    }, { capture: true });
  });
  void prevented;
  await page.keyboard.press('Control+p');
  await waitIdle(page, 300);
  const r1 = await page.evaluate(() => ({ calls: window.__printCalls.length, prevented: window.__ctrlPEvent?.defaultPrevented ?? null }));
  check('printShortcut: 表の中の Ctrl+P で表を印刷し、ブラウザの印刷を止める', r1.calls === 1 && r1.prevented === true, r1);
  await finishPrint(page);
  // 編集中は打ちかけを確定してから。
  await clearEvents(page);
  await page.evaluate(() => window.__grid.setActiveCell({ row: 1, col: 1 }));
  await focusGrid(page);
  await page.keyboard.press('F2');
  await waitIdle(page, 200);
  await page.locator('.ssg-cell-editor-input').first().fill('印刷の前に確定');
  await waitIdle(page, 100);
  await page.keyboard.press('Control+p');
  await waitIdle(page, 400);
  const committed = await page.evaluate(() => window.__rows()[1].name);
  const printedHtml = (await lastPrint(page))?.html ?? '';
  check('printShortcut: 編集中は打ちかけを確定してから印刷する(段 5 の QB-4)', committed === '印刷の前に確定' && printedHtml.includes('印刷の前に確定') && (await events(page, 'onRowsChange')).length >= 1, { committed, inPrint: printedHtml.includes('印刷の前に確定') });
  await finishPrint(page);
  // printShortcut の無い表は素通し(ブラウザの印刷の画面が開きうるので Chromium の headless だけ)。
  if (isChromium) {
    await page.evaluate(() => window.__setProps({ printShortcut: false }));
    await page.evaluate(() => window.__grid.setActiveCell({ row: 1, col: 2 }));
    await focusGrid(page);
    await waitIdle(page, 150);
    const before = await printCalls(page);
    await page.evaluate(() => {
      window.__ctrlPEvent = null;
      window.addEventListener('keydown', (e) => {
        if (e.key.toLowerCase() === 'p') window.__ctrlPEvent = e;
      }, { capture: true });
    });
    await page.keyboard.press('Control+p');
    await waitIdle(page, 300);
    const r2 = await page.evaluate(() => ({ calls: window.__printCalls.length, prevented: window.__ctrlPEvent?.defaultPrevented ?? null }));
    check('printShortcut なし: Ctrl+P を素通しする', r2.calls === before && r2.prevented === false, r2);
  } else {
    skip('printShortcut なし: Ctrl+P を素通しする', '本物の印刷の画面が開くので Chromium の headless だけ');
  }
  check('例外なし(Ctrl+P)', unexpectedPageErrors(pageErrors).length === 0, pageErrors);
  await close();
}

summary();
