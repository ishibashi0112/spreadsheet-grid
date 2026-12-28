import {createElement as h,useState,useCallback} from 'react';import {createRoot} from 'react-dom/client';
import {SpreadsheetGrid} from 'LAZY';
const N=+(new URLSearchParams(location.search).get('n')||10000);
const init=Array.from({length:N},(_,i)=>({id:i,name:'品目 '+i,qty:(i*7)%100,price:(i*13)%1000,city:['東京','大阪','名古屋'][i%3]}));
const mk=(k,t,o={})=>({key:k,title:t,width:130,editable:true,filterType:'text',...o});
const cols0=[mk('name','名前'),mk('qty','数量',{filterType:'number',editor:{type:'number'}}),mk('price','単価',{filterType:'number',editor:{type:'number'}}),mk('city','都市',{filterType:'select'}),...Array.from({length:12},(_,i)=>mk('c'+i,'列'+i,{getValue:r=>r.id+i,editable:false}))];
(window as any).longs=[];(window as any).cls=0;(window as any).frames=[];
new PerformanceObserver(l=>l.getEntries().forEach((e:any)=>{(window as any).cls+=e.value;(window as any).longs.push(['shift',Math.round(e.startTime),e.value])})).observe({type:'layout-shift',buffered:true} as any);
new PerformanceObserver(l=>l.getEntries().forEach((e:any)=>(window as any).longs.push(['task',Math.round(e.startTime),Math.round(e.duration)]))).observe({type:'longtask',buffered:true} as any);
let p=performance.now();const f=()=>{const n=performance.now();(window as any).frames.push([Math.round(n),Math.round(n-p)]);p=n;requestAnimationFrame(f)};requestAnimationFrame(f);
function App(){const[rows,setRows]=useState(init);const[cols,setCols]=useState(cols0);(window as any).rows=rows;(window as any).cols=cols;
return h('div',{style:{height:600}},h(SpreadsheetGrid as any,{rows,columns:cols,onRowsChange:setRows,onColumnsChange:setCols,rowKeyGetter:(r:any)=>r.id,height:600,enableRangeSelection:true,enableColumnReorder:true}))}
createRoot(document.getElementById('root')!).render(h(App));
