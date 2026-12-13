const { open } = require('./lib.cjs');
(async () => {
  for (let run = 1; run <= 2; run++) {
    const { browser, page } = await open('n=1000000&h=dense', { reducedMotion: 'reduce' });
    const step = (label, fn) => page.evaluate(async ([label, fnSrc]) => {
      const c0 = window.__rh3.stats.heightCalls;
      const t0 = performance.now();
      // eslint-disable-next-line no-new-func
      new Function(fnSrc)();
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      return `${label}: ${Math.round(performance.now() - t0)}ms calls=${window.__rh3.stats.heightCalls - c0}`;
    }, [label, fn]);
    const out = [];
    out.push(await step('setCellValues 1 cell (memo longer)', "const g=window.__rh3.gridRef.current; const k=window.__rh3.getRows()[500000].id; g.setCellValues([{rowKey:k,columnKey:'memo',value:'とても長い摘要にして行の高さを変える。高さの関数は摘要の文字の数で決まるので六十文字を超えると百二十ピクセルになる。さらに足す。'}])"));
    await page.waitForTimeout(300);
    out.push(await step('setCellValues 1 cell (amount only)', "const g=window.__rh3.gridRef.current; const k=window.__rh3.getRows()[10].id; g.setCellValues([{rowKey:k,columnKey:'amount',value:42}])"));
    await page.waitForTimeout(300);
    out.push(await step('sort amount desc', "window.__rh3.gridRef.current.applyState({sort:[{columnKey:'amount',direction:'desc'}]})"));
    await page.waitForTimeout(1500);
    out.push(await step('sort off', "window.__rh3.gridRef.current.applyState({sort:[]})"));
    await page.waitForTimeout(1500);
    out.push(await step('filter 旅費', "window.__rh3.gridRef.current.applyState({filters:{globalText:'旅費'}})"));
    await page.waitForTimeout(2500);
    out.push(await step('filter off', "window.__rh3.gridRef.current.applyState({filters:{globalText:''}})"));
    await page.waitForTimeout(2500);
    out.push(await step('undo (Ctrl+Z equivalent: nothing)', ""));
    console.log('run', run, out.join(' | '), 'totalCalls', await page.evaluate(() => window.__rh3.stats.heightCalls));
    await browser.close();
  }
})();
