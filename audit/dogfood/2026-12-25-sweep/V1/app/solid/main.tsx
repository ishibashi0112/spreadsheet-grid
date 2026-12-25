import { createSignal, createStore, flush, merge, action, latest, reconcile } from 'solid-js';
import { render } from '@solidjs/web';
import * as lazy from '../../../packages/solid/src/lazy';
const isLazy = location.search.includes('lazy');
const full: any = isLazy ? null : await import('../../../packages/solid/src/index');
import * as ai from '../../../packages/solid/src/ai';
import * as core from '@ishibashi0112/spreadsheet-grid-core';
import '../../../packages/react/src/styles.css';
const W = window as any;
W.V = { lazy, full, ai, core, createSignal, createStore, flush, merge, action, latest, reconcile };
W.events = []; W.errors = [];
const oe = console.error, ow = console.warn;
console.error = (...a: unknown[]) => { W.errors.push('E ' + a.map(String).join(' ').slice(0, 400)); oe(...a); };
console.warn = (...a: unknown[]) => { W.errors.push('W ' + a.map(String).join(' ').slice(0, 400)); ow(...a); };
W.grids = {};
W.mount = (id: string, props: any, opt: any = {}) => {
  W.unmount(id);
  let host = document.getElementById(id);
  if (!host) { host = document.createElement('div'); host.id = id; document.getElementById('root')!.appendChild(host); }
  const g: any = (W.grids[id] = {});
  const Grid = (opt.lazy ? lazy : full).SpreadsheetGrid as any;
  g.dispose = render(() => {
    const [p, setP] = createSignal<any>(props);
    const [rows, setRows] = createSignal<any>(props.rows);
    g.setProps = (q: any) => { setP((o: any) => ({ ...o, ...q })); flush(); };
    g.setRows = (r: any) => { setRows(() => (typeof r === 'function' ? r(rows()) : r)); flush(); };
    Object.defineProperty(g, 'rowsNow', { get: () => rows() });
    const onRowsChange = (next: any, ...rest: any[]) => {
      W.events.push(['rows', id]);
      const set = (r: any) => setRows(() => (typeof r === 'function' ? r(rows()) : r));
      if (opt.adopt) opt.adopt(next, set, rows()); else set(next);
      p().onRowsChange?.(next, ...rest);
    };
    const src = merge({ height: 400 }, p, { get rows() { return p().dataSource ? [] : rows(); }, get onRowsChange() { return p().noRowsChange ? undefined : onRowsChange; } });
    return <Grid ref={(h: any) => { g.h = h; }} {...(src as any)} />;
  }, host);
  return g;
};
W.unmount = (id: string) => { W.grids[id]?.dispose(); delete W.grids[id]; };
W.makeRows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, parentId: i % 3 === 1 ? i : null, name: 'n' + (i + 1), qty: i % 7, d: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`, cat: ['A', 'B', 'C'][i % 3], tags: ['x'], who: { id: i + 1, name: '人' + (i + 1) } }));
W.ready = true;