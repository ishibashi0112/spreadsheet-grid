import {T,runAll} from './lib.mjs';
T('base',async p=>p.evaluate(async()=>{const g=mountGrid({rows:mk(3),columns:ck(3),rowKeyGetter:rk});await wait(500);return [g.el.innerHTML.slice(0,200),document.querySelector('.ssg-body-cell')?.outerHTML, Object.keys(g.ref.current).join(' ')]}),{max:6000});
runAll(process.argv[2]);