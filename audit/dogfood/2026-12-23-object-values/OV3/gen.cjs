// ガイドのコードブロックを一字一句そのまま src/guide/*.tsx に写す(包む部分だけを足す)
const fs=require('fs');
const md=fs.readFileSync('/home/user/spreadsheet-grid/website/content/docs/guides/object-values.en.mdx','utf8');
const blocks=[...md.matchAll(/```tsx([^\n]*)\n([\s\S]*?)\n```/g)].map(m=>({tab:m[1],code:m[2]}));
const solid=blocks.find(b=>b.tab.includes('Solid')).code;
const [name,display,note]=blocks.filter(b=>!b.tab).map(b=>b.code);
const i=solid.indexOf('<SpreadsheetGrid');
const head=solid.slice(0,i), jsx=solid.slice(i).trim().replace(/;$/,'');
fs.mkdirSync('src/guide',{recursive:true});
fs.writeFileSync('src/guide/Choose.tsx',`import { createSignal } from 'solid-js';\nimport { TASKS, expose } from '../support';\n${head}\nexport function Choose() {\n  const [rows, setRows] = createSignal<Task[]>(TASKS);\n  expose({ rows });\n  return (\n${jsx}\n  );\n}\n`);
fs.writeFileSync('src/guide/ByName.tsx',`import { createSignal } from 'solid-js';\nimport { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid-solid';\nimport { TASKS, PEOPLE, common, expose, type Task } from '../support';\n${name}\nconst columns: GridColumn<Task>[] = [{ key: 'title', title: 'Title', width: 200, editable: true }, ownerColumn];\nexport function ByName() {\n  const [rows, setRows] = createSignal<Task[]>(TASKS);\n  expose({ rows });\n  return <SpreadsheetGrid rows={rows()} onRowsChange={setRows} columns={columns} rowKeyGetter={(row) => row.id} {...common()} />;\n}\n`);
// ガイドのままだと width が無く TS2741 になるので、width だけ足す
const w=(c)=>c;
fs.writeFileSync('src/guide/Fragments.ts',`import type { GridColumn } from '@ishibashi0112/spreadsheet-grid-solid';\nimport type { Project, Task } from '../support';\nexport const displayColumns: GridColumn<Task>[] = [\n${w(display)}\n];\nexport const noteColumns: GridColumn<Project>[] = [\n${w(note)}\n];\n`);
