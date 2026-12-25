import * as React from 'react';
import { createRoot } from 'react-dom/client';
import * as lazy from '../../../packages/react/src/lazy';
const isLazy = location.search.includes('lazy');
const full: any = isLazy ? null : await import('../../../packages/react/src/index');
import * as ai from '../../../packages/react/src/ai';
import * as core from '../../../packages/core/src/index';
const W = window as any;
W.V = { React, createRoot, lazy, full, ai, core };
W.events = [];
W.errors = [];
const oe = console.error, ow = console.warn;
console.error = (...a: unknown[]) => { W.errors.push('E ' + a.map(String).join(' ').slice(0, 400)); oe(...a); };
console.warn = (...a: unknown[]) => { W.errors.push('W ' + a.map(String).join(' ').slice(0, 400)); ow(...a); };
// W.mount(id, props, { lazy, strict, own }): own=true なら rows を state で持つ
W.grids = {};
W.mount = (id: string, props: any, opt: any = {}) => {
  let host = document.getElementById(id);
  if (!host) { host = document.createElement('div'); host.id = id; document.getElementById('root')!.appendChild(host); }
  const g: any = (W.grids[id] ??= { root: createRoot(host) });
  g.props = props; g.opt = opt;
  const Grid = (opt.lazy ? lazy : full).SpreadsheetGrid as any;
  function App() {
    const [p, setP] = React.useState(props);
    const [rows, setRows] = React.useState(props.rows);
    const handle = React.useRef<any>(null);
    g.setProps = (q: any) => setP((o: any) => ({ ...o, ...q }));
    g.setRows = setRows;
    React.useEffect(() => { g.rows = rows; });
    g.rowsNow = rows;
    const onRowsChange = (next: any, ...rest: any[]) => {
      W.events.push(['rows', id]);
      if (opt.adopt) opt.adopt(next, setRows, rows); else setRows(next);
      p.onRowsChange?.(next, ...rest);
    };
    return <Grid ref={(h: any) => { handle.current = h; g.h = h; (g.refLog ??= []).push(h ? 'h' : 'null'); }} height={400} {...p} rows={p.dataSource ? [] : rows} onRowsChange={p.noRowsChange ? undefined : onRowsChange} />;
  }
  g.root.render(opt.strict ? <React.StrictMode><App key={opt.key} /></React.StrictMode> : <App key={opt.key} />);
  return g;
};
W.unmount = (id: string) => { W.grids[id].root.unmount(); delete W.grids[id]; };
W.makeRows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, parentId: i % 3 === 1 ? i : null, name: 'n' + (i + 1), qty: i % 7, d: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`, cat: ['A', 'B', 'C'][i % 3], tags: ['x'], who: { id: i + 1, name: '人' + (i + 1) } }));
W.ready = true;