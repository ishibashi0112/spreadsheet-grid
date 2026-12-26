// 追加(2.10.0): カード表示(view="cards")の実ブラウザでの確かめ。一覧・編集画面(保存 / 検査 / 前へ・次へ / 右へ払って戻る / 選ぶ画面)・
//   表との行き来・グループ / ラベル行 / 木 / ページ / サーバーの行・キーボード・広い画面・ダイアログと Shadow DOM の中・右から左・
//   100 万行・カード表示を書かない表では何も足さないこと。
//   指の入力は finger.mjs(Chromium は本物の指、ほかのブラウザはページの中の合成のイベント)。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。ONLY=<部の名前の一部> でその部だけ、WebDriver は SHARD=1/4 で分ける。
import { AsyncLocalStorage } from 'node:async_hooks';
import { open, check, skip, summary, waitIdle, unexpectedPageErrors, events, clearEvents, BROWSER, SUPPORTS } from './pw.mjs';
import { REAL_TOUCH, createHand, middle } from './finger.mjs';

const PHONE = { width: REAL_TOUCH ? 390 : 500, height: 780 };
const DESKTOP = { width: 1200, height: 800 };
const CARDS = { view: 'cards', trackChanges: true, enableGlobalFilter: true };

const setProps = async (page, props) => {
  const cleared = Object.keys(props).filter((key) => props[key] === undefined);
  await page.evaluate(([patch, names]) => window.__setProps({ ...patch, ...Object.fromEntries(names.map((name) => [name, undefined])) }), [props, cleared]);
  await waitIdle(page, 120);
};
const settle = async (page, ms = 60) => {
  await page.waitForTimeout(ms);
  for (let i = 0; i < 40; i += 1) {
    const moving = await page.evaluate(() => document.getAnimations().some((animation) => animation.playState === 'running' && animation.effect.getComputedTiming().endTime !== Infinity));
    if (!moving) return;
    await page.waitForTimeout(50);
  }
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 画面(Shadow root の中も)から探す道具。編集画面は body の下、Shadow DOM の表では root の中に出る。
const TOOLS = () => {
  window.__all = (selector) => {
    const roots = [document, ...[...document.querySelectorAll('*')].map((element) => element.shadowRoot).filter(Boolean)];
    return roots.flatMap((root) => [...root.querySelectorAll(selector)]);
  };
  window.__row = (id) => {
    const rows = window.__rows();
    return rows.find((row) => row.id === id) ?? window.__grid.getRow(id);
  };
};

// 部ごとに開いたページ(並べて動かすので、途中で失敗した部のページだけを閉じる)。
const opening = new AsyncLocalStorage();
const openCards = async (scenario = 'basic', { query = 'n=300', props = {}, viewport = PHONE, mouse = false } = {}) => {
  const opened = await open(scenario, { query, viewport, contextOptions: mouse ? {} : { hasTouch: true, isMobile: true, deviceScaleFactor: 1 } });
  const { page } = opened;
  opening.getStore().push(opened);
  await page.evaluate(TOOLS);
  await setProps(page, { ...CARDS, ...props });
  await page.evaluate(() => window.__preloadPopups());
  await settle(page, 150);
  const hand = await createHand(page);
  const form = () => page.locator('.ssg-card-form');
  const h = {
    ...opened,
    hand,
    row: (id) => page.evaluate((key) => window.__row(key), id),
    // 見えているカードのキー(上から)
    cards: () => page.evaluate(() => window.__all('.ssg-card[data-row-key]').map((element) => ({ key: element.dataset.rowKey, top: element.getBoundingClientRect().top })).sort((a, b) => a.top - b.top).map((card) => card.key)),
    card: (id) => page.locator(`.ssg-card[data-row-key="${id}"] .ssg-card-button`),
    form,
    isOpen: async () => (await page.evaluate(() => window.__all('.ssg-card-form').length)) === 1,
    field: (key) => page.locator(`[data-ssg-card-field="${key}"]`),
    count: async () => (await page.locator('.ssg-card-form-header > span').first().textContent()).trim(),
    title: async () => (await page.locator('.ssg-card-form-title').textContent()).trim(),
    press: async (locator) => {
      if (mouse) await locator.click();
      else await hand.tap(await middle(locator));
      await settle(page, 60);
    },
    openCard: async (id) => {
      await page.evaluate((key) => window.__all(`.ssg-card[data-row-key="${key}"]`)[0]?.scrollIntoView({ block: 'nearest' }), String(id));
      await settle(page);
      await h.press(h.card(id));
      await page.waitForSelector('.ssg-card-form', { timeout: 5000 });
      await settle(page, 120);
    },
    main: () => h.press(page.locator('[data-ssg-card-main]')),
    previous: () => h.press(page.locator('.ssg-card-form-previous')),
    back: () => h.press(page.locator('.ssg-card-form-header .ssg-card-form-back')),
    // <select> は端末の画面が開くので、選んだ後のイベントだけを送る。
    choose: async (key, label) => {
      await page.evaluate(([field, text]) => {
        const element = window.__all(`[data-ssg-card-field="${field}"]`)[0];
        element.focus();
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex').set.call(element, [...element.options].findIndex((option) => option.textContent.trim() === text));
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
      }, [key, label]);
      await settle(page);
    },
    // date / time は WebDriver の fill が効かないことがあるので、値を入れて入力のイベントを送る。
    put: async (key, value) => {
      await page.evaluate(([field, next]) => {
        const element = window.__all(`[data-ssg-card-field="${field}"]`)[0];
        element.focus();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(element, next);
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
      }, [key, value]);
      await settle(page);
    },
    messages: () => page.evaluate(() => window.__all('.ssg-card-field-message').map((element) => element.textContent)),
    asking: () => page.evaluate(() => window.__all('.ssg-card-ask-panel').length === 1),
  };
  return h;
};

const finish = async (name, { page, pageErrors, close }, expected = []) => {
  const bad = unexpectedPageErrors(pageErrors, expected);
  check(`${name}: ページのエラーが無い`, bad.length === 0 && (await page.evaluate(() => window.__all('.ssg-root').length)) > 0, bad.slice(0, 3));
  await close();
};

const only = process.env.ONLY;
const parts = [];
const part = (name, run) => {
  if (only === undefined || name.includes(only)) parts.push({ name, run });
};
const runParts = async () => {
  const [shard, shards] = (process.env.SHARD ?? '1/1').split('/').map(Number);
  parts.splice(0, parts.length, ...parts.filter((_, index) => index % shards === shard - 1));
  const next = async () => {
    for (let entry = parts.shift(); entry !== undefined; entry = parts.shift()) {
      const started = Date.now();
      const pages = [];
      try {
        await opening.run(pages, () => entry.run(entry.name));
      } catch (error) {
        check(`${entry.name}: 最後まで動いた`, false, String(error?.stack ?? error).slice(0, 400));
        for (const opened of pages) await opened.close().catch(() => {});
      }
      if (process.env.TIMES) console.log(`TIME ${Date.now() - started}ms ${entry.name}`);
    }
  };
  await Promise.all(Array.from({ length: REAL_TOUCH ? 5 : 1 }, next));
};

// ── 1. 書かない表には何も足さない ──
part('書かない表', async (name) => {
  const opened = await open('basic', { query: 'n=200', viewport: DESKTOP });
  const { page } = opened;
  opening.getStore().push(opened);
  await page.evaluate(TOOLS);
  const look = await page.evaluate(() => ({
    cards: window.__all('[class*="ssg-card"], [class*="ssg-root--cards"]').length,
    header: window.__all('.ssg-header-cell').length > 0,
    opened: window.__grid.openCard(3),
    loaded: performance.getEntriesByType('resource').map((entry) => entry.name).filter((url) => /CardForm(\.|$)|cardFormController|localeTextCards/.test(url)),
  }));
  check(`${name}: カードの印も部品も無く、編集画面のかたまりを読みに行かない`, look.cards === 0 && look.header && look.opened === false && look.loaded.length === 0, look);
  // /lazy では「まだ読み込んでいない機能」の案内が出る(カード表示を書いていない表で呼んだので正しい)。
  await finish(name, { ...opened }, process.env.SSG_AUDIT_LAZY === '1' ? ['`openCard()`'] : []);
});

// ── 2. 一覧 ──
part('一覧', async (name) => {
  const h = await openCards('basic', { props: { enableRowSelection: true } });
  const { page } = h;
  const list = await page.evaluate(() => {
    const box = document.querySelector('.ssg-scroll-container').getBoundingClientRect();
    const cards = [...document.querySelectorAll('.ssg-card')];
    const wide = document.querySelector('.ssg-scroll-container');
    return {
      role: wide.getAttribute('role'), rowCount: wide.getAttribute('aria-rowcount'), colCount: wide.getAttribute('aria-colcount'),
      header: document.querySelectorAll('.ssg-header-cell').length,
      rendered: cards.length,
      buttons: cards.every((card) => card.getAttribute('role') === 'row' && card.querySelectorAll('[role="gridcell"]').length === 2 && card.querySelector('.ssg-card-button') !== null),
      inside: cards.every((card) => card.getBoundingClientRect().left >= box.left - 1 && card.getBoundingClientRect().right <= box.right + 1),
      overflowX: wide.scrollWidth - wide.clientWidth,
      tall: Math.min(...cards.map((card) => card.getBoundingClientRect().height)),
    };
  });
  check(`${name}: 列見出しは無く、カードが 1 列に並ぶ(横にはみ出さない)`, list.header === 0 && list.rendered > 3 && list.rendered < 40 && list.inside && list.overflowX <= 0, list);
  check(`${name}: 読み上げの役割は grid の 2 列、カードは row の中のチェックと中身の 2 つのセル`, list.role === 'grid' && list.rowCount === '300' && list.colCount === '2' && list.buttons, list);
  check(`${name}: カードは指で押せる高さ(44px 以上)`, list.tall >= 44, list.tall);
  const text = await page.locator('.ssg-card[data-row-key="3"]').innerText();
  check(`${name}: 「おまかせ」の並べ方は、先頭の列が題名・次の 2 列が補足`, text.replace(/\s+/g, '') === `3item-000003${(await h.row(3)).qty}`, text);

  const boxes = page.locator('.ssg-card .ssg-card-check');
  await h.press(boxes.nth(1));
  await h.press(boxes.nth(3));
  const selected = await page.evaluate(() => window.__grid.getSelectedRowKeys());
  check(`${name}: カードの印で行を選べる(編集画面は開かない)`, same(selected, [2, 4]) && !(await h.isOpen()), selected);

  if (REAL_TOUCH) {
    const from = { x: 200, y: 500 };
    await h.hand.drag(from, { x: 200, y: 200 }, 10);
    await settle(page, 600);
    const moved = await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop);
    check(`${name}: 縦に払うとスクロールし、編集画面は開かない`, moved > 100 && !(await h.isOpen()), moved);
  }
  await page.evaluate(() => window.__grid.scrollToBottom());
  await settle(page, 300);
  const end = await page.evaluate(() => {
    const box = document.querySelector('.ssg-scroll-container').getBoundingClientRect();
    const last = document.querySelector('.ssg-card[data-row-key="300"]')?.getBoundingClientRect();
    return last === undefined ? null : { gap: Math.round(box.top + document.querySelector('.ssg-scroll-container').clientHeight - last.bottom), bottom: window.__grid.isAtBottom() };
  });
  check(`${name}: 末尾まで送れて、最後のカードが切れない`, end !== null && end.gap >= -1 && end.gap < 24 && end.bottom === true, end);
  await finish(name, h);
});

part('検索と絞り込み', async (name) => {
  const h = await openCards('basic', { props: { enableGlobalFilter: true, enableColumnFilter: true, renderTopBar: undefined } });
  const { page } = h;
  const bar = await page.evaluate(() => {
    const input = document.querySelector('.ssg-bar--top input');
    if (input === null) return null;
    const box = input.closest('.ssg-bar-input-group').getBoundingClientRect();
    return { height: Math.round(box.height), font: parseFloat(getComputedStyle(input).fontSize), width: Math.round(box.width) };
  });
  check(`${name}: 標準の検索窓がスマホ向けの大きさ(高さ 40px 以上・文字 16px 以上で iOS が拡大しない)`, bar !== null && bar.height >= 40 && bar.font >= 16 && bar.width > 150, bar);
  await page.locator('.ssg-bar--top input').first().fill('item-00004');
  await page.waitForTimeout(600);
  check(`${name}: 検索が効く`, same(await h.cards(), ['40', '41', '42', '43', '44', '45', '46', '47', '48', '49']), await h.cards());
  await page.locator('.ssg-bar--top input').first().fill('');
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__grid.applyState({ sort: [{ columnKey: 'price', direction: 'desc' }] }));
  await settle(page, 200);
  const prices = await page.evaluate(() => window.__all('.ssg-card[data-row-key]').map((element) => ({ top: element.getBoundingClientRect().top, price: window.__row(Number(element.dataset.rowKey)).price })).sort((a, b) => a.top - b.top).map((entry) => entry.price));
  check(`${name}: 並べ替えが効く`, prices.length > 3 && prices.every((value, i) => i === 0 || prices[i - 1] >= value), prices);
  // 「絞り込み・並べ替え」のボタンでツールパネルが開く
  const button = page.locator('.ssg-bar--top button').first();
  if ((await button.count()) > 0) {
    await h.press(button);
    await settle(page, 300);
    const panel = await page.evaluate(() => {
      const element = window.__all('.ssg-toolpanel')[0];
      if (element === undefined) return null;
      const box = element.getBoundingClientRect();
      return { left: box.left, right: box.right, width: innerWidth };
    });
    check(`${name}: 「絞り込み・並べ替え」で画面の中に列のパネルが開く`, panel !== null && panel.left >= -1 && panel.right <= panel.width + 1, panel);
  } else check(`${name}: 「絞り込み・並べ替え」のボタンがある`, false, await page.locator('.ssg-bar--top').innerText().catch(() => 'バーが無い'));
  await finish(name, h);
});

// 列見出しの無いカードからも、パネルで列の条件を足す・直す(実アプリの点検 CA1-05)。
part('列の条件', async (name) => {
  const h = await openCards('basic', { props: { enableGlobalFilter: true, enableColumnFilter: true, renderTopBar: undefined } });
  const { page } = h;
  const inside = (selector) => page.evaluate((query) => {
    const element = window.__all(query)[0];
    if (element === undefined) return null;
    const box = element.getBoundingClientRect();
    return { ok: box.width > 0 && box.left >= -1 && box.right <= innerWidth + 1 && box.top >= -1 && box.bottom <= innerHeight + 1, box: [box.left, box.top, box.right, box.bottom].map(Math.round), screen: [innerWidth, innerHeight] };
  }, selector);
  const labels = await page.evaluate(() => window.__all('.ssg-bar--top button').map((element) => element.getAttribute('aria-label') ?? element.textContent));
  await h.press(page.locator('.ssg-bar--top button').first());
  await page.waitForSelector('.ssg-filter-manage-add');
  await settle(page, 200);
  const panel = await inside('.ssg-toolpanel');
  check(`${name}: 「絞り込み」でパネルが画面の中に開く`, panel?.ok === true, { panel, labels });
  await page.evaluate(() => {
    const select = window.__all('.ssg-filter-manage-add')[0];
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex').set.call(select, [...select.options].findIndex((option) => option.textContent.trim() === '数量'));
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForSelector('.ssg-filter-popover', { timeout: 3000 }).catch(() => {});
  await settle(page, 200);
  const popover = await inside('.ssg-filter-popover');
  check(`${name}: 列を選ぶと条件の画面が画面の中に開く`, popover?.ok === true, popover);
  if (popover !== null) {
    await page.locator('.ssg-filter-popover input').first().fill('900'); // 条件は「以上」
    await page.keyboard.press('Enter');
    await settle(page, 300);
    const shown = await page.evaluate(() => window.__all('.ssg-card[data-row-key]').map((element) => window.__row(Number(element.dataset.rowKey)).qty));
    check(`${name}: 足した条件が一覧に効く`, shown.length > 0 && shown.every((qty) => qty >= 900), shown.slice(0, 8));
    const state = await page.evaluate(() => Object.keys(window.__grid.getState().filters.columnFilters));
    check(`${name}: 表と同じ列フィルターの状態に入る`, same(state, ['qty']), state);
  }
  await finish(name, h);
});

// カードへ替えても、アプリの入力欄からフォーカスを奪わない(実アプリの点検 CA1-01)。
part('アプリの入力欄', async (name) => {
  const h = await openCards('basic', { mouse: true, viewport: DESKTOP, props: { enableColumnMenu: true } });
  const { page } = h;
  await page.evaluate(() => {
    const input = document.createElement('input');
    input.id = 'app-search';
    document.body.prepend(input);
    input.focus();
  });
  const focused = () => page.evaluate(() => document.activeElement?.id === 'app-search');
  await setProps(page, { view: 'table' });
  const table = await focused();
  await setProps(page, { view: 'cards' });
  const cards = await focused();
  await page.evaluate(() => window.__setRows(window.__rows().slice(1)));
  await settle(page, 200);
  check(`${name}: 表とカードを替えても、行が変わっても、フォーカスはアプリの欄のまま`, table && cards && (await focused()), { table, cards });
  await finish(name, h);
});

// ── 3. 編集画面 ──
part('編集と保存', async (name) => {
  const h = await openCards('basic', { query: 'n=300&strict=1' });
  const { page } = h;
  await clearEvents(page);
  await h.openCard(2);
  const shape = await page.evaluate(() => {
    const form = document.querySelector('.ssg-card-form');
    const box = form.getBoundingClientRect();
    const main = form.querySelector('[data-ssg-card-main]').getBoundingClientRect();
    const inputs = [...form.querySelectorAll('input:not([type="checkbox"]), select, textarea')];
    return { left: box.left, top: box.top, right: Math.round(box.right - innerWidth), bottom: Math.round(box.bottom - innerHeight), role: form.getAttribute('role'), modal: form.getAttribute('aria-modal'), inline: form.parentElement === document.body || form.parentElement.parentElement === document.body, mainBottom: main.bottom <= innerHeight, mainHeight: main.height, fonts: Math.min(...inputs.map((input) => parseFloat(getComputedStyle(input).fontSize))), focusInside: form.contains(document.activeElement), keyboard: document.activeElement.matches('input, textarea, select') };
  });
  check(`${name}: 押した行の画面が全体に開き、下のボタンが見えている`, (await h.count()) === '2 / 300' && shape.left === 0 && shape.top === 0 && shape.right === 0 && shape.bottom === 0 && shape.mainBottom && shape.mainHeight >= 44 && shape.role === 'dialog' && shape.modal === 'true', { shape, count: await h.count() });
  check(`${name}: 開いただけではキーボードを出さない(フォーカスは見出し)・欄の文字は 16px 以上`, shape.focusInside && !shape.keyboard && shape.fonts >= 16, shape);

  await h.field('qty').fill('-5');
  await h.main();
  check(`${name}: 検査に掛かると留まり、理由が出る。値は書かれない`, (await h.count()) === '2 / 300' && same(await h.messages(), ['0 以上']) && (await h.row(2)).qty !== -5, { messages: await h.messages(), qty: (await h.row(2)).qty });
  await h.field('qty').fill('４２');
  await h.press(h.field('active'));
  await h.field('note').fill('直した');
  await h.main();
  const saved = await h.row(2);
  check(`${name}: 保存(全角の数も数に)して次の行へ`, saved.qty === 42 && saved.active === true && saved.note === '直した' && (await h.count()) === '3 / 300', { saved, count: await h.count() });
  check(`${name}: 3 つの欄の保存で通知は 1 回`, (await events(page, 'onRowsChange')).length === 1, (await events(page)).map((event) => event.type));
  await h.back();
  check(`${name}: 一覧へ戻り、直した値と未保存の印が出る`, !(await h.isOpen()) && (await page.locator('.ssg-card[data-row-key="2"]').innerText()).includes('42') && (await page.locator('.ssg-card[data-row-key="2"] .ssg-card-unsaved').count()) === 1);
  const focus = await page.evaluate(() => document.querySelector('.ssg-root').contains(document.activeElement));
  check(`${name}: 戻った後のフォーカスは表の中`, focus);
  await page.evaluate(() => window.__grid.undo());
  await settle(page, 120);
  const undone = await h.row(2);
  check(`${name}: 元に戻す 1 回で 3 つの欄とも戻り、印も消える`, undone.qty !== 42 && undone.active === false && undone.note === 'note 1' && (await page.locator('.ssg-card-unsaved').count()) === 0, undone);
  await finish(name, h);
});

part('保存していない変更', async (name) => {
  const h = await openCards('basic');
  const { page } = h;
  await h.openCard(12);
  await h.field('note').fill('打ちかけ');
  await h.previous();
  check(`${name}: 前へ行く前に確かめる`, (await h.asking()) && (await h.count()) === '12 / 300');
  const ask = await page.evaluate(() => ({ inside: document.querySelector('.ssg-card-ask-panel').contains(document.activeElement), inert: document.querySelector('[data-ssg-card-screen]').hasAttribute('inert') }));
  check(`${name}: 確かめの間、フォーカスは確かめの中で、後ろの欄は触れない`, ask.inside && ask.inert, ask);
  await h.press(page.locator('.ssg-card-ask-keep'));
  check(`${name}: 続けて直すと、打ちかけが残る`, !(await h.asking()) && (await h.field('note').inputValue()) === '打ちかけ');
  await h.previous();
  await h.press(page.locator('.ssg-card-ask-discard'));
  check(`${name}: 捨てると前の行へ。値は変わらない`, (await h.count()) === '11 / 300' && (await h.row(12)).note === 'note 11', await h.count());
  await h.field('note').fill('残す');
  await h.previous();
  await h.press(page.locator('.ssg-card-ask-save'));
  check(`${name}: 保存して前の行へ`, (await h.count()) === '10 / 300' && (await h.row(11)).note === '残す', await h.count());
  // 開いたまま外で行が変わる・消える
  await h.field('note').fill('打ちかけ 2');
  await page.evaluate(() => window.__setRows(window.__rows().map((row) => (row.id === 10 ? { ...row, name: '外で変えた' } : row))));
  await settle(page, 120);
  check(`${name}: 外で変わった値は見せ、打ちかけは残す`, (await h.field('name').inputValue()) === '外で変えた' && (await h.field('note').inputValue()) === '打ちかけ 2');
  await page.evaluate(() => window.__setRows(window.__rows().filter((row) => row.id !== 10)));
  await settle(page, 120);
  const gone = await page.locator('.ssg-card-form').innerText();
  check(`${name}: 開いている行が消えたら知らせ、保存できない`, gone.includes('表から無くなりました'), gone.slice(0, 80));
  await h.main();
  const others = await page.evaluate(() => window.__rows().filter((row) => row.note === '打ちかけ 2').length);
  check(`${name}: 消えた行の打ちかけをほかの行に書かない`, others === 0, others);
  await finish(name, h);
});

part('払って戻る', async (name) => {
  const h = await openCards('basic');
  const { page, hand } = h;
  const width = PHONE.width;
  const shift = () => page.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.ssg-card-form')).transform).m41);
  await h.openCard(3);
  const y = 660;
  await hand.pull({ x: 150, y }, { x: 250, y });
  check(`${name}: 画面が指に付いてくる`, Math.abs((await shift()) - 95) <= 12, await shift());
  await page.waitForTimeout(200);
  await hand.up();
  await settle(page, 300);
  check(`${name}: 途中で止めて離すと元に戻る`, (await h.isOpen()) && Math.abs(await shift()) < 1, await shift());
  await hand.drag({ x: 100, y }, { x: width - 40, y }, 8);
  await settle(page, 400);
  check(`${name}: 大きく払うと一覧へ`, !(await h.isOpen()));
  await h.openCard(3);
  await hand.drag({ x: 300, y }, { x: 60, y });
  await settle(page, 300);
  check(`${name}: 左へ払っても動かない`, (await h.isOpen()) && Math.abs(await shift()) < 1);
  await h.field('qty').fill('8');
  await hand.drag({ x: 100, y }, { x: width - 40, y });
  await settle(page, 400);
  check(`${name}: 保存していない変更があれば確かめる`, (await h.isOpen()) && (await h.asking()) && Math.abs(await shift()) < 1);
  await h.press(page.locator('.ssg-card-ask-save'));
  await settle(page, 300);
  check(`${name}: 保存して一覧へ`, !(await h.isOpen()) && (await h.row(3)).qty === 8);
  if (REAL_TOUCH) {
    await h.openCard(4);
    const top = () => page.evaluate(() => document.querySelector('.ssg-card-form-fields').scrollTop);
    await page.setViewportSize({ width, height: 480 });
    await settle(page, 200);
    await hand.drag({ x: 200, y: 330 }, { x: 225, y: 160 }, 10);
    await settle(page, 400);
    check(`${name}: 縦に動かすと欄がスクロールし、画面は動かない`, (await top()) > 50 && Math.abs(await shift()) < 1 && (await h.isOpen()), await top());
  } else skip(`${name}: 縦のスクロールとの奪い合い`, '本物の指が要る');
  await finish(name, h);
});

part('欄の種類', async (name) => {
  const h = await openCards('basic', { query: 'n=60&ed=1' });
  const { page } = h;
  await h.openCard(1); // カテゴリ A = val は number
  const kinds = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-ssg-card-field]')].map((element) => [element.dataset.ssgCardField, element.type || element.tagName.toLowerCase()])));
  check(`${name}: 列のエディタに合った欄が出る`, kinds.category === 'select-one' && kinds.date === 'date' && kinds.start === 'time' && kinds.at === 'datetime-local' && kinds.tags === 'button' && kinds.members === 'button', kinds);
  await h.choose('category', 'カテゴリ B');
  const after = await page.evaluate(() => { const element = document.querySelector('[data-ssg-card-field="val"]'); return element === null ? null : element.type || element.tagName; });
  check(`${name}: 行ごとのエディタは、直しかけの値に合わせて替わる(A の数 → B の選択)`, after === 'select-one', after);
  await h.put('date', '2026-12-31');
  await h.put('start', '09:30');
  await h.press(h.field('tags'));
  await page.waitForSelector('.ssg-card-picker');
  await settle(page, 200);
  const option = (text) => page.locator('.ssg-card-picker-option').filter({ hasText: text }).first();
  const before = await page.evaluate(() => [...document.querySelectorAll('.ssg-card-picker-option[aria-selected="true"]')].map((element) => element.textContent.trim()));
  await h.press(option('SQL'));
  const now = await page.evaluate(() => [...document.querySelectorAll('.ssg-card-picker-option[aria-selected="true"]')].map((element) => element.textContent.trim()));
  check(`${name}: 複数選択は「選ぶ画面」で付け外し`, now.length === before.length + (before.some((text) => text.includes('SQL')) ? -1 : 1), { before, now });
  await h.press(page.locator('.ssg-card-picker .ssg-card-form-back').last());
  await settle(page, 300);
  await h.press(h.field('members'));
  await page.waitForSelector('.ssg-card-picker input');
  await page.locator('.ssg-card-picker input').fill('佐藤 3');
  await settle(page, 200);
  const found = await page.evaluate(() => [...document.querySelectorAll('.ssg-card-picker-option')].map((element) => element.textContent));
  check(`${name}: 選ぶ画面で探せる`, found.length === 1 && found[0].includes('佐藤 3'), found.slice(0, 4));
  await h.press(option('佐藤 3'));
  await h.press(page.locator('.ssg-card-picker .ssg-card-form-back').last());
  await settle(page, 300);
  check(`${name}: 選ぶ画面を閉じると、元の欄へフォーカスが戻る`, (await page.evaluate(() => document.activeElement?.closest('[data-ssg-card-field]')?.dataset.ssgCardField)) === 'members');
  await h.main();
  const saved = await h.row(1);
  check(`${name}: 保存した値の形が表のエディタと同じ`, saved.category === 'B' && saved.date === '2026-12-31' && saved.start === '09:30' && Array.isArray(saved.tags) && saved.members.includes('m16'), { category: saved.category, date: saved.date, start: saved.start, tags: saved.tags, members: saved.members });
  await finish(name, h);
});

part('探す選択', async (name) => {
  const h = await openCards('basic', { query: 'n=60&ss=1' });
  const { page } = h;
  await h.openCard(2);
  await h.press(h.field('custom'));
  await page.waitForSelector('.ssg-card-picker');
  await settle(page, 200);
  const rendered = await page.locator('.ssg-card-picker-option').count();
  const text = await page.locator('.ssg-card-picker-option').first().innerText();
  await h.press(page.locator('.ssg-card-picker-option').first());
  await settle(page, 300);
  check(`${name}: 1 つ選ぶと画面が閉じ、ほかの項目(fillRow)も入る`, (await page.locator('.ssg-card-picker').count()) === 0 && (await h.field('qty').inputValue()) === (text.includes('チタン') ? '-1' : '7'), { rendered, text, qty: await h.field('qty').inputValue() });
  await h.press(h.field('score'));
  await page.waitForSelector('.ssg-card-picker-option');
  await page.locator('.ssg-card-picker input').fill('40');
  await page.waitForTimeout(900);
  const found = await page.evaluate(() => [...document.querySelectorAll('.ssg-card-picker-option')].map((element) => element.textContent));
  check(`${name}: 候補を取りに行く選択(loadOptions)も探せる`, found.length === 1 && found[0].includes('ランク 40'), found.slice(0, 3));
  await h.press(page.locator('.ssg-card-picker-option').first());
  await settle(page, 300);
  await h.press(h.field('status'));
  await page.waitForSelector('.ssg-card-picker input');
  await page.locator('.ssg-card-picker input').fill('新しい状態');
  await settle(page, 200);
  await h.press(page.locator('.ssg-card-picker-option, .ssg-card-picker button').filter({ hasText: '「新しい状態」を使う' }).first());
  await settle(page, 300);
  await h.main();
  const saved = await h.row(2);
  check(`${name}: 保存(自由な文字も)`, saved.score === 'r40' && saved.status === '新しい状態' && saved.note.includes('の備考') && saved.secret !== 's1', { score: saved.score, status: saved.status, note: saved.note, secret: saved.secret });
  await finish(name, h);
});

part('自前のエディタ', async (name) => {
  const h = await openCards('basic');
  const { page } = h;
  await h.openCard(5);
  await h.press(h.field('custom'));
  await page.waitForSelector('[data-testid="custom-editor"]');
  const inside = await page.evaluate(() => document.querySelector('.ssg-card-form').contains(document.querySelector('[data-testid="custom-editor"]')) && document.activeElement === document.querySelector('[data-testid="custom-editor"]'));
  check(`${name}: 欄の中に開き、フォーカスが入る`, inside);
  await page.locator('[data-testid="custom-editor"]').fill('手書き');
  await page.keyboard.press('Enter');
  await settle(page, 200);
  check(`${name}: 確定すると欄に戻り、まだ表には書かない`, (await page.locator('[data-testid="custom-editor"]').count()) === 0 && (await h.field('custom').textContent()).includes('手書き') && (await h.row(5)).custom === 'c4', await h.field('custom').textContent());
  await h.main();
  check(`${name}: 保存で書く`, (await h.row(5)).custom === '手書き');
  await finish(name, h);
});

part('行の検査と計算', async (name) => {
  const h = await openCards('basic');
  const { page } = h;
  await page.evaluate(() => {
    window.__setProps({ validateRow: (row) => (row.qty !== null && row.qty > 500 && row.note === '' ? { note: '500 を超えたら備考が要ります' } : true) });
    window.__setColumns(window.__columns().map((column) => (column.key === 'secret' ? { ...column, visible: true, editable: false, title: '小計', getValue: (row) => (row.qty ?? 0) * 2 } : column)));
  });
  await settle(page, 200);
  await h.openCard(6);
  await h.field('qty').fill('600');
  await settle(page);
  const total = await page.evaluate(() => [...document.querySelectorAll('.ssg-card-form .ssg-card-field-value')].map((element) => element.textContent));
  check(`${name}: 計算の列は打っている間に変わる`, total.includes('1200'), total);
  await h.field('note').fill('');
  await h.main();
  check(`${name}: 行の検査(validateRow)が欄に出て留まる`, (await h.count()) === '6 / 300' && (await h.messages()).some((text) => text.includes('500 を超えたら')), { count: await h.count(), messages: await h.messages() });
  await h.field('note').fill('多い');
  await h.main();
  const saved = await h.row(6);
  check(`${name}: 直すと通る`, saved.qty === 600 && saved.note === '多い' && (await h.count()) === '7 / 300', { qty: saved.qty, note: saved.note });
  await finish(name, h);
});

// ── 4. 表との行き来・行の並び ──
part('表との切り替え', async (name) => {
  const h = await openCards('basic');
  const { page } = h;
  const topKey = (selector, offset) => page.evaluate(([target, below]) => {
    const top = document.querySelector('.ssg-scroll-container').getBoundingClientRect().top + below;
    return window.__all(target).filter((element) => element.getBoundingClientRect().bottom > top + 3).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0]?.dataset.rowKey;
  }, [selector, offset]);
  await page.evaluate(() => window.__grid.scrollToRow(120, { align: 'start' }));
  await settle(page, 300);
  const first = await topKey('.ssg-card[data-row-key]', 0);
  await setProps(page, { view: 'table' });
  await settle(page, 400);
  const header = await page.evaluate(() => document.querySelector('.ssg-header-row').getBoundingClientRect().height);
  const row = await topKey('.ssg-body-row[data-row-key]', header);
  check(`${name}: カード → 表で、見ていた行を保つ`, first === '121' && Math.abs(Number(row) - 121) <= 1, { first, row });
  await setProps(page, { view: 'cards' });
  await settle(page, 400);
  const back = await topKey('.ssg-card[data-row-key]', 0);
  check(`${name}: 表 → カードでも保つ`, Math.abs(Number(back) - Number(row)) <= 1, { row, back });
  await h.openCard(Number(back) + 1);
  await h.field('note').fill('回した');
  await setProps(page, { view: 'table' });
  await settle(page, 300);
  check(`${name}: 開いたまま表へ替えると、打ちかけを確かめる`, (await h.asking()) && (await h.field('note').inputValue()) === '回した');
  await h.press(page.locator('.ssg-card-ask-save'));
  await settle(page, 400);
  check(`${name}: 保存すると表へ`, !(await h.isOpen()) && (await h.row(Number(back) + 1)).note === '回した' && (await page.locator('.ssg-body-row').count()) > 0 && (await page.locator('.ssg-card').count()) === 0);
  await finish(name, h);
});

part('保存で一覧から外れる行', async (name) => {
  const h = await openCards('basic');
  const { page } = h;
  await page.evaluate(() => window.__grid.applyState({ filters: { columnFilters: { note: { kind: 'text', value: 'note' } } }, sort: [{ columnKey: 'id', direction: 'asc' }] }));
  await settle(page, 300);
  const before = await h.cards();
  await h.openCard(before[1]);
  await h.field('note').fill('外れる');
  await h.main();
  await settle(page, 200);
  check(`${name}: 保存で絞り込みから外れても、次の行へ進む`, (await h.title()) === before[2], { title: await h.title(), before: before.slice(0, 4) });
  await h.previous();
  check(`${name}: 「前へ」は今の並びの前の行`, (await h.title()) === before[0], await h.title());
  await finish(name, h);
});

part('グループ', async (name) => {
  const h = await openCards('grouping', { query: 'n=60' });
  const { page } = h;
  const heads = await page.evaluate(() => window.__all('.ssg-card--group').map((element) => element.innerText.replace(/\s+/g, ' ')));
  check(`${name}: グループの見出しが、名前と件数で出る`, heads.length > 0 && /\d/.test(heads[0]), heads);
  const button = page.locator('.ssg-card--group button').first();
  const was = await button.getAttribute('aria-expanded');
  await h.press(button);
  await settle(page, 300);
  check(`${name}: 見出しを押すと開閉`, (await button.getAttribute('aria-expanded')) !== was, { was, now: await button.getAttribute('aria-expanded') });
  await page.evaluate(() => window.__grid.expandAllGroups());
  await settle(page, 300);
  const keys = await h.cards();
  await h.openCard(keys.find((key) => /^\d+$/.test(key)));
  check(`${name}: グループの中のカードから編集画面が開く`, await h.isOpen());
  await finish(name, h);
});

part('ラベル行', async (name) => {
  const h = await openCards('label', { query: 'n=60' });
  const { page } = h;
  await page.evaluate(() => window.__setRows(window.__rows().flatMap((row, i) => (i % 5 === 0 ? [{ ...row, id: 100000 + i, isLabel: true, label: `セクション ${i / 5 + 1}` }, row] : [row]))));
  await settle(page, 200);
  check(`${name}: ラベル行は見出しで出る`, (await page.locator('.ssg-card--label').count()) > 0);
  const order = await page.evaluate(() => window.__all('.ssg-card').map((element) => ({ top: element.getBoundingClientRect().top, label: element.classList.contains('ssg-card--label'), key: element.dataset.rowKey })).sort((a, b) => a.top - b.top));
  const at = order.findIndex((entry, i) => !entry.label && order[i + 1]?.label === true && order[i + 2]?.label === false);
  if (at >= 0) {
    await h.openCard(order[at].key);
    await h.main();
    await h.back();
    const title = await page.evaluate(() => window.__grid.getActiveCell?.() ?? null);
    check(`${name}: 「次へ」はラベル行を飛ばす`, !(await h.isOpen()), title);
  } else {
    const card = order.find((entry) => !entry.label);
    await h.openCard(card.key);
    await h.main();
    check(`${name}: 「次へ」で次の行`, await h.isOpen());
  }
  await finish(name, h);
});

part('木', async (name) => {
  const h = await openCards('tree', { query: 'n=60' });
  const { page } = h;
  const tree = await page.evaluate(() => {
    const cards = window.__all('.ssg-card[data-row-key]').map((element) => ({ key: element.dataset.rowKey, level: Number(element.getAttribute('aria-level')), left: Math.round(element.querySelector('.ssg-card-title').getBoundingClientRect().left), toggle: element.querySelector('.ssg-tree-toggle, [aria-expanded]') !== null }));
    return { role: document.querySelector('.ssg-scroll-container').getAttribute('role'), cards };
  });
  const parent = tree.cards.find((card, i) => tree.cards[i + 1]?.level > card.level);
  const child = tree.cards[tree.cards.indexOf(parent) + 1];
  check(`${name}: 段が字下げで分かり、読み上げの役割も木`, tree.role === 'treegrid' && parent !== undefined && child.left > parent.left, { role: tree.role, parent, child });
  const toggle = page.locator(`.ssg-card[data-row-key="${parent.key}"] .ssg-tree-toggle, .ssg-card[data-row-key="${parent.key}"] button[aria-expanded]`).first();
  await h.press(toggle);
  await settle(page, 300);
  check(`${name}: 開閉のボタンで子が隠れる(編集画面は開かない)`, !(await h.cards()).includes(child.key) && !(await h.isOpen()));
  await h.press(toggle);
  await settle(page, 300);
  await h.openCard(child.key);
  await h.field('note').fill('子を直した');
  await h.main();
  check(`${name}: 子の行も直せる`, (await h.row(Number(child.key))).note === '子を直した');
  await finish(name, h);
});

part('ページ', async (name) => {
  const h = await openCards('basic', { props: { pagination: { pageSize: 20 } } });
  const { page } = h;
  await page.evaluate(() => window.__grid.setPage(1));
  await settle(page, 300);
  check(`${name}: 2 ページ目の行が出る`, (await h.cards())[0] === '21', (await h.cards())[0]);
  await h.openCard(22);
  check(`${name}: 番号は通し`, (await h.count()) === '22 / 300', await h.count());
  await h.field('qty').fill('3');
  await h.main();
  check(`${name}: 2 ページ目の行に書く`, (await h.row(22)).qty === 3 && (await h.count()) === '23 / 300', await h.count());
  await finish(name, h);
});

part('サーバーの行', async (name) => {
  const h = await openCards('ssrm', { query: 'n=300', props: { trackChanges: undefined } });
  const { page } = h;
  await page.waitForSelector('.ssg-card[data-row-key="5"]');
  await h.openCard(5);
  await h.field('note').fill('サーバー');
  await h.main();
  await page.waitForTimeout(500);
  const saved = await page.evaluate(() => ({ updates: window.__ssrm.updates.length, server: window.__ssrm.server[4].note, row: window.__grid.getRow(5).note }));
  check(`${name}: 保存は updateRows 1 回で、表の行にも入る`, saved.updates === 1 && saved.server === 'サーバー' && saved.row === 'サーバー', saved);
  await page.evaluate(() => { window.__ssrm.updateFail = true; });
  await h.field('note').fill('失敗する');
  await h.main();
  await page.waitForTimeout(700);
  check(`${name}: 保存できなかったことが画面に出る`, (await page.locator('.ssg-card-form').innerText()).includes('サーバーに保存できませんでした'), (await page.locator('.ssg-card-form').innerText()).slice(0, 120));
  await page.evaluate(() => { window.__ssrm.updateFail = false; });
  await finish(name, h, ['mock update failure']);
});

// 次のカードへ進んだ後の保存の失敗・取り直しの失敗(実アプリの点検 CA2-02 / CA2-03)と、書き戻し先の無い表。
part('サーバーの失敗', async (name) => {
  const h = await openCards('ssrm', { query: 'n=300', props: { trackChanges: undefined, cardView: { title: 'name' } } });
  const { page } = h;
  await page.waitForSelector('.ssg-card[data-row-key="5"]');
  const notes = () => page.evaluate(() => window.__all('.ssg-card-form-notes [role="alert"]').map((element) => element.innerText.replace(/\s+/g, ' ').trim()));
  const action = (text) => page.locator('.ssg-card-form-note-action').filter({ hasText: text }).first();
  await page.evaluate(() => { window.__ssrm.updateFail = true; window.__ssrm.updateLatency = 700; });
  const next = async (id, text) => {
    await h.openCard(id);
    await h.field('note').fill(text);
    await h.main();
    await page.waitForTimeout(900);
    await settle(page, 100);
  };
  await next(5, '後で失敗');
  const told = await notes();
  check(`${name}: 次のカードへ進んだ後の失敗を、開いているカードで知らせる`, (await h.title()).includes('000006') && told.length === 1 && told[0].includes('サーバーに保存できませんでした') && told[0].includes('開いて直す'), { title: await h.title(), told });
  const cover = await page.evaluate(() => {
    const note = window.__all('.ssg-card-form-note')[0].getBoundingClientRect();
    const main = window.__all('[data-ssg-card-main]')[0].getBoundingClientRect();
    return { note: [note.left, note.right, note.bottom].map(Math.round), main: Math.round(main.top), width: innerWidth };
  });
  check(`${name}: 知らせは画面の中で、下のボタンに重ならない`, cover.note[0] >= 0 && cover.note[1] <= cover.width && cover.note[2] <= cover.main + 1, cover);
  await h.press(action('開いて直す'));
  await settle(page, 200);
  check(`${name}: 「開いて直す」で、打った値のまま戻る`, (await h.title()).includes('000005') && (await h.field('note').inputValue()) === '後で失敗', { title: await h.title(), note: await h.field('note').inputValue() });
  await page.evaluate(() => { window.__ssrm.updateFail = false; window.__ssrm.updateLatency = 10; });
  await page.waitForTimeout(450);
  await h.main();
  await page.waitForTimeout(300);
  check(`${name}: もう一度保存すると入り、知らせは消える`, (await page.evaluate(() => window.__ssrm.server[4].note)) === '後で失敗' && (await notes()).length === 0, await notes());
  await page.evaluate(() => { window.__ssrm.updateFail = true; });
  await h.field('note').fill('捨てる');
  await page.waitForTimeout(450);
  await h.main();
  await page.waitForTimeout(400);
  await h.press(action('閉じる'));
  check(`${name}: 「閉じる」で知らせを消せる`, (await notes()).length === 0 && (await h.isOpen()), await notes());
  // 取り直しの失敗
  await page.evaluate(() => { window.__ssrm.updateFail = false; window.__ssrm.failNext = 99; window.__grid.refreshServerSide(); });
  await page.waitForTimeout(700);
  const lost = await notes();
  check(`${name}: 開いたまま取り直しに失敗したら「再試行」を出す(消えたとは言わない)`, lost.length === 1 && lost[0].includes('読み込めませんでした') && lost[0].includes('再試行'), lost);
  await page.evaluate(() => { window.__ssrm.failNext = 0; });
  await h.press(action('再試行'));
  await page.waitForTimeout(600);
  check(`${name}: 再試行で読み込めたら消え、続けて直せる`, (await notes()).length === 0 && (await h.field('note').count()) === 1, await notes());
  await finish(name, h, ['mock update failure', 'mock failure']);

  const read = await openCards('ssrm', { query: 'n=300&noupdate=1', props: { trackChanges: undefined, cardView: { title: 'name' } } });
  await read.page.waitForSelector('.ssg-card[data-row-key="5"]');
  await read.openCard(5);
  const look = await read.page.evaluate(() => ({ fields: document.querySelectorAll('[data-ssg-card-field]').length, values: document.querySelectorAll('.ssg-card-form .ssg-card-field-value').length }));
  check(`${name}: 書き戻し先の無い表では、値だけの画面が開く`, look.fields === 0 && look.values > 3, look);
  await read.main();
  check(`${name}: 書き戻し先の無い表でも次へ送れる`, (await read.title()).includes('000006'), await read.title());
  await finish(`${name}(読むだけ)`, read);
});

part('100 万行', async (name) => {
  const h = await openCards('big', { query: 'n=1000000' });
  const { page } = h;
  await page.evaluate(() => window.__grid.scrollToRow(777_776, { align: 'start' }));
  await settle(page, 400);
  check(`${name}: 途中の行へ飛べる`, (await h.cards()).includes('777777'), await h.cards());
  await page.evaluate(() => window.__grid.scrollToBottom());
  await settle(page, 400);
  const end = await page.evaluate(() => {
    const container = document.querySelector('.ssg-scroll-container');
    const last = document.querySelector('.ssg-card[data-row-key="1000000"]')?.getBoundingClientRect();
    return last === undefined ? null : Math.round(container.getBoundingClientRect().top + container.clientHeight - last.bottom);
  });
  // Firefox は縦の物理の高さを 8M px までに縮めるので、100 万枚では 1px のスクロールが約 11px 分になり、末尾が数 px 重なる(表の t-total と同じ既知の丸め)。カードの下の余白の中。
  check(`${name}: 最後のカードが切れない`, end !== null && end >= (BROWSER === 'geckodriver' ? -6 : -3), end);
  await h.openCard(1_000_000);
  await h.field('qty').fill('9');
  await h.main();
  await settle(page, 400);
  check(`${name}: 最後の行の保存は一覧へ戻る`, !(await h.isOpen()) && (await page.evaluate(() => window.__rows()[999_999].qty)) === 9);
  await finish(name, h);
});

// ── 5. キーボードとマウス・広い画面 ──
part('キーボード', async (name) => {
  const h = await openCards('basic', { viewport: DESKTOP, mouse: true });
  const { page } = h;
  await page.evaluate(() => window.__grid.focus());
  for (let i = 0; i < 3; i += 1) await page.keyboard.press('ArrowDown');
  await settle(page, 150);
  const active = await page.evaluate(() => {
    const element = document.querySelector('.ssg-card--active');
    return { key: element?.dataset.rowKey, described: document.getElementById(document.querySelector('.ssg-shell').getAttribute('aria-activedescendant'))?.getAttribute('role') };
  });
  check(`${name}: ↓ でカードが 1 枚ずつ動き、読み上げの相手もカード`, ['3', '4'].includes(active.key) && ['row', 'gridcell'].includes(active.described), active);
  await clearEvents(page);
  const before = JSON.stringify(await h.row(Number(active.key)));
  await page.keyboard.press('Delete');
  await page.keyboard.type('abc');
  await page.keyboard.press('Control+x');
  await settle(page, 150);
  check(`${name}: 見えないセルを書き換えない(Delete・文字・Ctrl+X)`, JSON.stringify(await h.row(Number(active.key))) === before && (await events(page, 'onRowsChange')).length === 0 && (await page.locator('.ssg-cell-editor').count()) === 0);
  await page.keyboard.press('Enter');
  await page.waitForSelector('.ssg-card-form');
  await settle(page, 200);
  const box = await page.evaluate(() => { const rect = document.querySelector('.ssg-card-form-screen').getBoundingClientRect(); return { width: Math.round(rect.width), right: Math.round(innerWidth - rect.right), height: Math.round(rect.height - innerHeight) }; });
  check(`${name}: Enter で開く。広い画面では右側の 440px`, box.width === 440 && box.right === 0 && box.height === 0, box);
  const walked = [];
  for (let i = 0; i < 24; i += 1) {
    await page.keyboard.press('Tab');
    walked.push(await page.evaluate(() => (document.querySelector('.ssg-card-form').contains(document.activeElement) ? (document.activeElement.dataset.ssgCardField ?? document.activeElement.className) : 'OUT')));
  }
  check(`${name}: Tab は編集画面の中を回る`, !walked.includes('OUT') && walked.includes('name') && walked.some((entry) => String(entry).includes('ssg-card-form-main')) && walked.filter((entry) => entry === 'name').length >= 2, walked);
  await h.field('note').focus();
  await h.field('note').fill('Enter で保存');
  await page.keyboard.press('Escape');
  await settle(page, 200);
  check(`${name}: Esc は、打ちかけがあれば確かめる`, await h.asking());
  await page.keyboard.press('Escape');
  await settle(page, 200);
  check(`${name}: 確かめの Esc は続けて直す`, !(await h.asking()) && (await h.isOpen()));
  await h.main();
  await settle(page, 200);
  check(`${name}: 保存して次へ`, (await h.row(Number(active.key))).note === 'Enter で保存' && (await h.count()) === `${Number(active.key) + 1} / 300`, await h.count());
  await page.keyboard.press('Escape');
  await settle(page, 300);
  const after = await page.evaluate(() => ({ open: document.querySelectorAll('.ssg-card-form').length, focus: document.activeElement?.className ?? '', key: document.querySelector('.ssg-card--active')?.dataset.rowKey }));
  check(`${name}: Esc で戻り、フォーカスは表・印は最後に見ていたカード`, after.open === 0 && after.focus.includes('ssg-shell') && after.key === String(Number(active.key) + 1), after);
  await page.keyboard.press('Control+z');
  await settle(page, 200);
  check(`${name}: Ctrl+Z で元に戻す`, JSON.stringify(await h.row(Number(active.key))) === before);
  await finish(name, h);
});

part('表の箱の中に開く', async (name) => {
  const h = await openCards('basic', { viewport: DESKTOP, mouse: true, props: { cardView: { form: 'grid' } } });
  const { page } = h;
  await h.openCard(2);
  const box = await page.evaluate(() => {
    const form = document.querySelector('.ssg-card-form').getBoundingClientRect();
    const root = document.querySelector('.ssg-root').getBoundingClientRect();
    return { inside: document.querySelector('.ssg-root').contains(document.querySelector('.ssg-card-form')), left: Math.round(form.left - root.left), right: Math.round(root.right - form.right), top: Math.round(form.top - root.top), bottom: Math.round(root.bottom - form.bottom) };
  });
  check(`${name}: form: 'grid' は表の箱の中の右側に開く(箱が 700px 以上なら 440px)`, box.inside && [box.right, box.top, box.bottom].every((gap) => gap >= 0 && gap <= 2) && box.left > 300, box);
  await page.evaluate(() => { document.querySelector('.ssg-root').closest('#root > div').style.width = '520px'; });
  await settle(page, 200);
  const narrow = await page.evaluate(() => Math.round(document.querySelector('.ssg-card-form').getBoundingClientRect().left - document.querySelector('.ssg-root').getBoundingClientRect().left));
  check(`${name}: 狭い箱ではいっぱいに重なる`, narrow >= 0 && narrow <= 2, narrow);
  await h.field('note').fill('箱の中');
  await h.main();
  check(`${name}: 保存できる`, (await h.row(2)).note === '箱の中');
  await finish(name, h);
});

part('長い値と空の値', async (name) => {
  for (const width of REAL_TOUCH ? [360, 320] : [500]) {
    const h = await openCards('basic', {
      query: 'n=60',
      viewport: { width, height: 700 },
      props: { cardView: { title: 'name', subtitle: ['note', 'qty'], value: 'price' } },
    });
    const { page } = h;
    const label = `${name}(幅 ${width})`;
    await page.evaluate(() => {
      window.__setColumns((columns) => [
        ...columns.map((column) => (column.key === 'note' ? { ...column, editor: { type: 'text', multiline: true } } : column)),
        { key: 'at', title: '日時', width: 160, editor: { type: 'datetime' } },
        { key: 'start', title: '時刻', width: 90, editor: { type: 'time' } },
      ]);
      window.__setRows(window.__rows().map((row) => {
        if (row.id === 1) return { ...row, name: 'とても長い品名 '.repeat(20), note: '' };
        if (row.id === 2) return { ...row, name: 'NOSPACE'.repeat(30), note: '1 行目\n2 行目' };
        return row;
      }));
    });
    await settle(page, 300);
    const card = await page.evaluate(() => [1, 2].map((id) => {
      const element = window.__all(`.ssg-card[data-row-key="${id}"]`)[0];
      const box = element.getBoundingClientRect();
      // 題名は箱が切って「…」にするので、箱の置き場所で見る。
      const title = element.querySelector('.ssg-card-title').getBoundingClientRect();
      const value = element.querySelector('.ssg-card-value').getBoundingClientRect();
      return { inside: title.width > 40 && title.right <= value.left + 1 && value.right <= box.right + 1 && title.bottom <= box.bottom, subtitle: [...element.querySelectorAll('.ssg-card-subtitle')].map((child) => child.innerText) };
    }));
    check(`${label}: 長い題名でもカードからはみ出さない`, card.every((entry) => entry.inside), card);
    check(`${label}: 空の補足は区切りも出さない`, !/^[\s·・,、|/]|[·・|/]\s*$/.test(card[0].subtitle.join('')), card[0].subtitle);
    await h.openCard(1);
    const long = await page.evaluate(() => {
      const title = document.querySelector('.ssg-card-form-title');
      return { lines: Math.round(title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight)), clipped: title.scrollHeight > title.clientHeight + 1 };
    });
    check(`${label}: 編集画面の長い題名は 3 行まで`, long.lines <= 3, long);
    const form = () => page.evaluate(() => {
      const root = document.querySelector('.ssg-card-form');
      const body = document.querySelector('.ssg-card-form-body') ?? root;
      return {
        sideways: body.scrollWidth - body.clientWidth,
        outside: [...root.querySelectorAll('input, select, textarea, button')].filter((element) => { const box = element.getBoundingClientRect(); return box.width > 0 && (box.left < -1 || box.right > innerWidth + 1); }).map((element) => element.dataset.ssgCardField ?? element.className),
      };
    });
    const first = await form();
    check(`${label}: 日時・時刻・複数行の欄も画面の幅に収まる`, first.sideways <= 0 && first.outside.length === 0, first);
    const area = await page.evaluate(() => document.querySelector('[data-ssg-card-field="note"]').tagName);
    check(`${label}: 複数行の列は複数行の欄`, area === 'TEXTAREA', area);
    await h.field('note').fill('a');
    await page.keyboard.press('Enter');
    await page.keyboard.type('b');
    await h.main();
    check(`${label}: 「Enter」 は改行になり、そのまま保存する`, (await h.row(1)).note === 'a\nb', (await h.row(1)).note);
    const second = await form();
    check(`${label}: 切れ目の無い長い題名でもはみ出さない`, second.sideways <= 0 && second.outside.length === 0, second);
    await finish(label, h);
  }
});

part('カードの設定', async (name) => {
  const h = await openCards('basic', { props: { cardView: { title: 'category', subtitle: ['name'], value: 'price', details: ['qty', 'date'], cardHeight: 120, fields: [{ title: '数', columns: ['qty', 'price'] }, { title: 'ほか', columns: ['note'] }] } } });
  const { page } = h;
  const card = await page.evaluate(() => { const element = document.querySelector('.ssg-card[data-row-key="3"]'); return { height: Math.round(element.getBoundingClientRect().height), text: element.innerText }; });
  check(`${name}: 題名・補足・足す行・右の値・高さを決められる`, card.height === 120 && card.text.trim().replace(/\s+/g, ' ') === 'C item-000003 968 2026-01-15 281.1', card);
  await h.openCard(1);
  const form = await page.evaluate(() => ({ groups: [...document.querySelectorAll('.ssg-card-form-group-title')].map((element) => element.textContent), fields: [...document.querySelectorAll('[data-ssg-card-field]')].map((element) => element.dataset.ssgCardField) }));
  check(`${name}: 編集画面の欄のまとまりを決められる`, same(form, { groups: ['数', 'ほか'], fields: ['qty', 'price', 'note'] }), form);
  await h.back();
  await page.evaluate(() => window.__setProps({ cardView: { renderCard: (ctx) => `#${ctx.rowIndex} ${ctx.row.name}` } }));
  await settle(page, 200);
  const custom = await page.locator('.ssg-card[data-row-key="2"]').innerText();
  check(`${name}: renderCard で中身を自由に描ける`, custom.trim() === '#1 item-000002', custom);
  const result = await page.evaluate(() => [window.__grid.openCard(3), window.__grid.openCard(99999)]);
  await settle(page, 300);
  check(`${name}: ハンドルの openCard で開く(無い行は false)`, same(result, [true, false]) && (await h.count()) === '3 / 300', result);
  await page.evaluate(() => window.__grid.closeCard());
  await settle(page, 400);
  check(`${name}: closeCard で閉じる`, !(await h.isOpen()));
  await finish(name, h);
});

part('読み取り専用', async (name) => {
  const h = await openCards('basic', { props: { readOnly: true } });
  const { page } = h;
  await h.openCard(2);
  const look = await page.evaluate(() => ({ fields: document.querySelectorAll('[data-ssg-card-field]').length, values: document.querySelectorAll('.ssg-card-form .ssg-card-field-value').length }));
  check(`${name}: 値だけの画面で、書ける欄は無い`, look.fields === 0 && look.values > 5, look);
  await h.main();
  check(`${name}: 次へは動く`, (await h.count()) === '3 / 300');
  await finish(name, h);
});

// ── 6. 置かれる場所 ──
part('Shadow DOM の中', async (name) => {
  const h = await openCards('shadow');
  const { page } = h;
  await h.hand.tap(await page.evaluate(() => { const box = window.__all('.ssg-card[data-row-key="2"] .ssg-card-button')[0].getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; }));
  await page.waitForFunction(() => window.__all('.ssg-card-form').length === 1);
  await settle(page, 300);
  const look = await page.evaluate(() => {
    const form = window.__all('.ssg-card-form')[0];
    const box = form.getBoundingClientRect();
    return { inShadow: form.getRootNode() !== document, background: getComputedStyle(form.querySelector('.ssg-card-form-screen')).backgroundColor, width: box.width };
  });
  check(`${name}: 編集画面が Shadow root の中に出て、見た目が付く`, look.inShadow && look.background !== 'rgba(0, 0, 0, 0)' && look.width === PHONE.width, look);
  await page.evaluate(() => { const input = window.__all('[data-ssg-card-field="note"]')[0]; input.focus(); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, '影の中'); input.dispatchEvent(new Event('input', { bubbles: true, composed: true })); });
  await settle(page, 100);
  await h.hand.tap(await page.evaluate(() => { const box = window.__all('[data-ssg-card-main]')[0].getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; }));
  await settle(page, 200);
  check(`${name}: 保存できる`, (await h.row(2)).note === '影の中', (await h.row(2)).note);
  await finish(name, h);
});

part('ダイアログの中', async (name) => {
  const h = await openCards('dialog', { query: 'n=100&host=native', viewport: DESKTOP, mouse: true });
  const { page } = h;
  const card = page.locator('.ssg-card[data-row-key="2"] .ssg-card-button');
  if ((await card.count()) === 0) {
    skip(`${name}`, 'ダイアログが閉じている');
    return finish(name, h);
  }
  await h.openCard(2);
  const top = await page.evaluate(() => {
    const form = document.querySelector('.ssg-card-form');
    const box = form.querySelector('[data-ssg-card-main]').getBoundingClientRect();
    return { inDialog: form.closest('dialog') !== null, hit: form.contains(document.elementFromPoint(box.left + 10, box.top + 10)) };
  });
  check(`${name}: <dialog> の上に出て、押せる`, top.inDialog && top.hit, top);
  await page.keyboard.press('Escape');
  await settle(page, 300);
  check(`${name}: Esc で編集画面だけ閉じ、ダイアログは残る`, !(await h.isOpen()) && (await page.evaluate(() => document.querySelector('dialog')?.open === true)));
  await finish(name, h);
});

part('右から左', async (name) => {
  const h = await openCards('basic');
  const { page, hand } = h;
  await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
  await settle(page, 200);
  await h.openCard(3);
  await hand.drag({ x: PHONE.width - 100, y: 660 }, { x: 40, y: 660 });
  await settle(page, 400);
  check(`${name}: 左へ払って戻る`, !(await h.isOpen()));
  await finish(name, h);
});

part('英語', async (name) => {
  const h = await openCards('basic', { query: 'n=60&lang=en' });
  const { page } = h;
  await h.openCard(2);
  const texts = await page.evaluate(() => [...document.querySelectorAll('.ssg-card-form-header, .ssg-card-form-footer')].map((element) => element.innerText).join(' ') + document.querySelector('.ssg-card-form').getAttribute('aria-label'));
  await h.field('note').fill('typed');
  await h.back();
  const ask = await page.locator('.ssg-card-ask-panel').innerText();
  check(`${name}: 画面の文言に日本語が残らない`, !/[ぁ-んァ-ヶ一-龠　-〿]/.test(texts + ask), { texts, ask });
  await finish(name, h);
});

part('ダークと小さい画面', async (name) => {
  if (!SUPPORTS.emulateMedia) return skip(name, 'emulateMedia が使えない');
  const h = await openCards('basic', { props: { theme: 'dark' }, viewport: { width: 320, height: 568 } });
  const { page } = h;
  await h.openCard(2);
  const look = await page.evaluate(() => {
    const luma = (color) => { const [r, g, b] = color.match(/[\d.]+/g).map(Number); return (r * 299 + g * 587 + b * 114) / 1000; };
    const screen = document.querySelector('.ssg-card-form-screen');
    const form = document.querySelector('.ssg-card-form');
    const input = form.querySelector('input:not([type="checkbox"])');
    const over = [...form.querySelectorAll('*')].filter((element) => element.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(element).position !== 'absolute').length;
    const footer = form.querySelector('.ssg-card-form-footer');
    return { background: luma(getComputedStyle(screen).backgroundColor), text: luma(getComputedStyle(input).color), over, footer: footer.scrollWidth - footer.clientWidth };
  });
  check(`${name}: 暗い面に明るい文字で、320px でもはみ出さない`, look.background < 80 && look.text > 150 && look.over === 0 && look.footer <= 0, look);
  await finish(name, h);
});

await runParts();
summary();