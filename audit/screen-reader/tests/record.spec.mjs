// 追加(2026-12-31 / アクセシビリティ): 表を人と同じキーで動かし、スクリーンリーダーが読んだ文をそのまま録る。
//   - Windows は NVDA + Chromium、macOS は VoiceOver + WebKit(Playwright の Safari 相当)。キーは OS のキーとして送る(Guidepup)。
//   - 録ったものは .out/<スクリーンリーダー>-<場面>.json と .md。中身の良し悪しは expect.spec.mjs が見る。
import { mkdirSync, writeFileSync } from 'node:fs';
import { screenReaderTest as test } from '@guidepup/playwright';

test.use({ screenReaderStartOptions: { capture: true } });

const OUT = new URL('../.out/', import.meta.url);
const mac = process.platform === 'darwin';
const reader = mac ? 'voiceover' : 'nvda';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const record = (name, query, script, { path = 'index.html', ready = '.ssg-root' } = {}) =>
  test(name, async ({ page, screenReader }) => {
    const log = [];
    let seen = 0;
    const save = () => {
      mkdirSync(OUT, { recursive: true });
      writeFileSync(new URL(`${reader}-${name}.json`, OUT), JSON.stringify(log, null, 1));
      writeFileSync(new URL(`${reader}-${name}.md`, OUT), [`# ${reader}: ${name}`, '', '| したこと | 読み上げ | フォーカス |', '| --- | --- | --- |', ...log.map((s) => `| ${s.step} | ${s.said.join(' ⏎ ').replaceAll('|', '\\|')} | ${s.active} |`)].join('\n'));
    };
    const step = async (label, action) => {
      try {
        await action();
      } catch (error) {
        log.push({ step: `${label}(失敗)`, said: [String(error).slice(0, 200)], active: '' });
        save();
        return [];
      }
      await wait(350);
      const all = await screenReader.spokenPhraseLog();
      const said = all.slice(seen);
      seen = all.length;
      const active = await page.evaluate(() => {
        const element = document.activeElement;
        const id = element?.getAttribute('aria-activedescendant');
        const target = id ? document.getElementById(id) : null;
        const show = (node) => `${node.tagName.toLowerCase()}${node.getAttribute('role') ? `[${node.getAttribute('role')}]` : ''} ${(node.getAttribute('aria-label') ?? node.value ?? node.textContent ?? '').trim().slice(0, 30)}`;
        return element ? `${show(element)}${target ? ` → ${show(target)}` : ''}` : '';
      });
      // ページに届いたキー(スクリーンリーダーが先に取ったキーは届かない)。
      const keys = await page.evaluate(() => (window.__keys ?? []).splice(0));
      log.push({ step: label, said, active, keys });
      console.log(`  [${reader} ${name}] ${label}: ${said.join(' ⏎ ')}`);
      save();
      return said;
    };
    const press = (key, label = key) => step(label, () => screenReader.press(key));
    await page.goto(`/${path}?${query}`, { waitUntil: 'load' });
    await page.locator(ready).first().waitFor();
    await screenReader.navigateToWebContent();
    // navigateToWebContent は画面の中央をクリックする(そのセルが始まりの位置になってしまう)ので、表を作り直す。
    await page.evaluate(() => window.__resetTable?.());
    await page.locator(ready).first().waitFor();
    await page.evaluate(() => {
      window.__keys = [];
      // 表が止めたキー(preventDefault)には「止」を付ける。ページのスクロールとフォーカスの移り先も一緒に残す。
      const note = (text) => window.__keys.push(text);
      window.addEventListener('keydown', (event) => {
        const name = `${event.ctrlKey ? 'Ctrl+' : ''}${event.altKey ? 'Alt+' : ''}${event.shiftKey ? 'Shift+' : ''}${event.key}`;
        setTimeout(() => note(`${name}${event.defaultPrevented ? '(止)' : ''}`));
      }, true);
      window.addEventListener('scroll', () => note(`ページ ${Math.round(window.scrollY)}px`));
      window.addEventListener('focusout', (event) => { if (event.relatedTarget) note('フォーカスが移った'); }, true);
    });
    await wait(500);
    seen = (await screenReader.spokenPhraseLog()).length;
    await script({ page, sr: screenReader, step, press });
  });

const intoGrid = async ({ page, step, press }) => {
  await step('表の前のボタンへフォーカス', () => page.locator('main > button').first().focus());
  await press('Tab', 'Tab(上部バーの絞り込みの要約)');
  await press('Tab', 'Tab(上部バーの検索の欄)');
  await press('Tab', 'Tab(表へ)');
};

for (const lang of ['ja', 'en']) {
  record(`move-${lang}`, `s=edit&lang=${lang}`, async (ctx) => {
    const { press } = ctx;
    await intoGrid(ctx);
    await press('ArrowRight', '→');
    await press('ArrowRight', '→');
    await press('ArrowDown', '↓');
    await press('ArrowRight', '→(納期)');
    await press('ArrowRight', '→(入金)');
    await press('ArrowRight', '→(部署 = 読み取り専用 + メモ)');
    await press('Home', 'Home');
    await press('Shift+ArrowDown', 'Shift+↓(範囲)');
    await press('Shift+ArrowRight', 'Shift+→(範囲)');
    await press('Tab', 'Tab(次のセル)');
  });
}

record('edit-ja', `s=edit&lang=ja`, async (ctx) => {
  const { press, step, sr } = ctx;
  await intoGrid(ctx);
  await press('F2', 'F2(編集)');
  await step('文字を打つ', () => sr.type('abc'));
  await press('Enter', 'Enter(確定)');
  await press('ArrowRight', '→(数量)');
  await press('F2', 'F2(数の編集)');
  await press('Escape', 'Escape(取り消し)');
  await step('501 を打つ', () => sr.type('501'));
  await press('Enter', 'Enter(検査に通らない)');
  await press('Escape', 'Escape(取り消し)');
  await press('ArrowRight', '→(状態)');
  await press('Enter', 'Enter(選択の一覧を開く)');
  await press('ArrowDown', '↓(次の候補)');
  await press('Enter', 'Enter(決める)');
  await press('ArrowRight', '→(納期)');
  await press('Enter', 'Enter(カレンダーを開く)');
  await press('ArrowDown', '↓(カレンダー)');
  await press('Escape', 'Escape');
  await press('Escape', 'Escape(2 回目)');
  await press('ArrowRight', '→(入金)');
  await press('Space', 'Space(チェック)');
});

record('menu-ja', `s=edit&lang=ja`, async (ctx) => {
  const { press, step, sr } = ctx;
  await intoGrid(ctx);
  await press('ArrowRight', '→(数量)');
  await press('Alt+ArrowDown', 'Alt+↓(列メニュー)');
  await press('ArrowDown', '↓(項目)');
  await press('ArrowDown', '↓(項目)');
  await press('Enter', 'Enter(選ぶ)');
  await press('Alt+ArrowDown', 'Alt+↓(列メニュー)');
  await press('Escape', 'Escape(閉じる)');
  await press('Shift+F10', 'Shift+F10(右クリックのメニュー)');
  await press('ArrowDown', '↓(項目)');
  await press('Escape', 'Escape(閉じる)');
  await press(mac ? 'Meta+f' : 'Control+f', '検索バー');
  await step('検索の文字を打つ', () => sr.type('20'));
  await press('Enter', 'Enter(次の当たり)');
  await press('Escape', 'Escape(閉じる)');
  await press(mac ? 'Meta+z' : 'Control+z', '元に戻す');
});

record('group-ja', `s=group&lang=ja`, async (ctx) => {
  const { press } = ctx;
  await intoGrid(ctx);
  await press('ArrowDown', '↓');
  await press('ArrowRight', '→');
  await press('ArrowUp', '↑');
  await press('ArrowLeft', '←');
  await press('Enter', 'Enter(グループを閉じる)');
  await press('Enter', 'Enter(グループを開く)');
});

record('tree-ja', `s=tree&lang=ja`, async (ctx) => {
  const { press } = ctx;
  await intoGrid(ctx);
  await press('ArrowDown', '↓');
  await press('ArrowUp', '↑');
  await press('Alt+Shift+ArrowUp', 'Alt+Shift+↑(閉じる)');
  await press('Alt+Shift+ArrowDown', 'Alt+Shift+↓(開く)');
});

record('pinned-ja', `s=pinned&lang=ja`, async (ctx) => {
  const { press } = ctx;
  await intoGrid(ctx);
  await press('ArrowRight', '→(中央)');
  // 右に固定した列まで、まず矢印で(End と分けて見る)。
  for (let i = 0; i < 5; i += 1) await press('ArrowRight', `→ ${i + 2}`);
  await press('ArrowDown', '↓(右固定の中)');
  await press('Home', 'Home');
  await press('End', 'End(右固定)');
  await press('ArrowDown', '↓');
  await press('Home', 'Home');
});

// End / Ctrl+End / Page の移動(固定列の無い小さな表)。
record('jump-ja', `s=edit&lang=ja`, async (ctx) => {
  const { press } = ctx;
  await intoGrid(ctx);
  await press('ArrowRight', '→');
  await press('End', 'End');
  await press('ArrowDown', '↓');
  await press('Home', 'Home');
  await press('Control+End', 'Ctrl+End');
  await press('ArrowUp', '↑');
  await press('Control+Home', 'Ctrl+Home');
  await press('PageDown', 'PageDown');
  await press('ArrowUp', '↑');
});

// 描いていない行へ飛ぶ移動(10 万行)。
record('big-ja', `s=big&lang=ja`, async (ctx) => {
  const { press } = ctx;
  await intoGrid(ctx);
  await press('ArrowDown', '↓');
  await press('PageDown', 'PageDown');
  await press('ArrowDown', '↓');
  await press('PageDown', 'PageDown(2 回目)');
  await press('PageUp', 'PageUp');
  await press('Control+End', 'Ctrl+End(最後)');
  await press('ArrowUp', '↑');
  await press('PageUp', 'PageUp');
});

// 閲覧モード(NVDA のブラウズモード / VoiceOver の読み進め)で、表がどう読まれるか。
record('browse-ja', `s=pinned&lang=ja`, async ({ step, sr }) => {
  for (let i = 0; i < 26; i += 1) await step(`次へ ${i + 1}`, () => sr.next());
});

// End / Ctrl+End で VoiceOver がページの最後へ移るのが、ライブラリのせいかどうか。部品を使わない小さな見本(セルそのものがフォーカスを
// 持つ形と、ライブラリと同じ形)と、代わりになる ⌘+矢印を録る。
//   ページが縦に長いか(tall)、表がスクロールする箱の中か(scroll)でも分ける。
const PLAIN = { roving: 'v=roving', group: 'v=group', 'roving-tall': 'v=roving&tall=1', 'group-tall': 'v=group&tall=1', 'group-scroll': 'v=group&scroll=1', 'group-tall-scroll': 'v=group&tall=1&scroll=1' };
for (const [v, query] of Object.entries(PLAIN)) {
  record(`plain-end-${v}`, query, async ({ page, step, press }) => {
    await step('表の前のボタンへフォーカス', () => page.locator('button').first().focus());
    for (let i = 0; i < 3; i += 1) {
      await press('Tab', `Tab(表へ ${i + 1})`);
      if (await page.evaluate(() => document.activeElement !== null && !['BUTTON', 'BODY'].includes(document.activeElement.tagName))) break;
    }
    await press('ArrowDown', '↓');
    await press('End', 'End');
    await press('ArrowUp', '↑');
    await press('Control+End', 'Ctrl+End');
  }, { path: 'variants.html', ready: '[role=grid]' });
}

// 同じ表を、縦に長いページと画面に収まるページで。
for (const [name, query] of [['tall', 's=edit&lang=ja'], ['short', 's=edit&lang=ja&short=1']]) {
  record(`grid-end-${name}`, query, async (ctx) => {
    const { press } = ctx;
    await intoGrid(ctx);
    await press('ArrowDown', '↓');
    await press('End', 'End');
    await press('ArrowDown', '↓');
    await press('Control+End', 'Ctrl+End');
  });
}

// VoiceOver の End の動きがどの作りから来るかの絞り込み。ライブラリの表から 1 つずつ外したものと、小さな見本に 1 つずつ足したもの。
const intoTable = async ({ page, step, press }) => {
  await step('表の前のボタンへフォーカス', () => page.locator('button').first().focus());
  for (let i = 0; i < 4; i += 1) {
    await press('Tab', `Tab ${i + 1}`);
    if (await page.evaluate(() => document.activeElement?.getAttribute('role') ?? '').then((role) => ['group', 'grid', 'gridcell'].includes(role))) break;
  }
  await press('ArrowDown', '↓');
  await press('ArrowDown', '↓');
  await press('End', 'End');
  await press('ArrowUp', '↑');
};
if (mac) {
  for (const cut of ['none', 'bars', 'owns', 'exit', 'buttons', 'box', 'select', 'bars,owns,exit,buttons,box,select']) {
    record(`cut-${cut.replaceAll(',', '+')}`, `s=edit&lang=ja&short=1&cut=${cut}`, intoTable);
  }
  for (const add of ['input', 'late', 'buttons', 'noselect', 'exit', 'owns', 'input,late,buttons,noselect,exit,owns']) {
    record(`cut-add-${add.replaceAll(',', '+')}`, `v=group&add=${add}`, intoTable, { path: 'variants.html', ready: '[role=grid]' });
  }
}

// 2 回目の絞り込み: キーを表へ渡さない / 描いた DOM の写しだけ / 写しから見た目・属性・バー・行と列を外す。最後はほかの表(比べるため)。
if (mac) {
  for (const cut of ['mute', 'static', 'static,css', 'static,aria', 'static,shell', 'static,small', 'static,css,aria,shell,small']) {
    record(`cut2-${cut.replaceAll(',', '+')}`, `s=edit&lang=ja&short=1&cut=${cut}`, intoTable);
  }
  // 3 回目: ページのせいか・枠のせいか・フォーカスの持ち方のせいかを見分ける。
  for (const cut of ['plain', 'plain,roving', 'plain,hull', 'static,roving', 'static,nogroup', 'static,css,aria,shell,small,bare', 'noreset', 'plain,noreset']) {
    record(`cut3-${cut.replaceAll(',', '+')}`, `s=edit&lang=ja&short=1&cut=${cut}`, intoTable);
  }
  record('cut2-other-grid', '', intoTable, { path: 'other.html', ready: '[role=grid]' });
}

if (mac) {
  record('mac-jump-ja', 's=edit&lang=ja', async (ctx) => {
    const { press } = ctx;
    await intoGrid(ctx);
    await press('ArrowDown', '↓');
    await press('Command+ArrowRight', '⌘+→');
    await press('ArrowDown', '↓');
    await press('Command+ArrowDown', '⌘+↓');
    await press('Command+ArrowLeft', '⌘+←');
    await press('Command+ArrowUp', '⌘+↑');
  });
}