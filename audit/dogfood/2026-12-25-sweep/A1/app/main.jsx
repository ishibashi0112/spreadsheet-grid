import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
const V=new URLSearchParams(location.search).get('v');
const ssg = await ({270:()=>import('g270'),202:()=>import('g202'),1211:()=>import('g1211')}[V]??(()=>import('@ishibashi0112/spreadsheet-grid')))();
await ({270:()=>import('g270/style.css'),202:()=>import('g202/style.css'),1211:()=>import('g1211/style.css')}[V]??(()=>import('@ishibashi0112/spreadsheet-grid/style.css')))();
const { localeTextEn } = await import('@ishibashi0112/spreadsheet-grid/locales/en');
class EB extends React.Component{state={e:null};static getDerivedStateFromError(e){return{e}}componentDidCatch(e){window.__crash=String(e&&e.message||e).slice(0,400)+' @ '+String(e&&e.stack||'').split('\n').slice(1,4).join('|').slice(0,500)}render(){return this.state.e?<div id="CRASHED">CRASH</div>:this.props.children}}
window.__crash=null;window.__long=0;
new PerformanceObserver(l=>{for(const e of l.getEntries())window.__long=Math.max(window.__long,e.duration)}).observe({entryTypes:['longtask']});
window.React=React;window.ssg=ssg;window.localeTextEn=localeTextEn;window.flushSync=flushSync;
let n=0;
window.mountGrid=(init,opt={})=>{
  const el=document.createElement('div');el.id='g'+(n++);document.getElementById('root').appendChild(el);
  const root=createRoot(el);
  const g={el,root,ref:React.createRef(),renders:0,log:[],props:init,opt};
  function App(){
    const [p,setP]=React.useState(init);
    g.renders++;g.props=p;g.setP=setP;
    const onRowsChange=React.useCallback(r=>{g.log.push(['rows',r.length]);setP(q=>({...q,rows:r}))},[]);
    const onColumnsChange=React.useCallback(c=>{setP(q=>({...q,columns:c}))},[]);
    const extra={};
    if(opt.controlled!==false){extra.onRowsChange=onRowsChange;extra.onColumnsChange=onColumnsChange}
    const q=opt.each?opt.each(p):p;
    return <ssg.SpreadsheetGrid ref={g.ref} {...extra} {...q}/>;
  }
  g.set=patch=>new Promise(res=>{flushSync(()=>g.setP(q=>({...q,...(typeof patch==='function'?patch(q):patch)})));requestAnimationFrame(()=>requestAnimationFrame(res))});
  g.rows=()=>g.props.rows;
  g.unmount=()=>{root.unmount();el.remove()};
  root.render(<EB><App/></EB>);
  window.G=g;return g;
};
window.wait=ms=>new Promise(r=>setTimeout(r,ms));
window.mk=(n,cols=5)=>Array.from({length:n},(_,i)=>{const o={id:'r'+i};for(let c=0;c<cols;c++)o['c'+c]=c===1?i:`${i}-${c}`;return o});
window.ck=(cols=5,w=100)=>Array.from({length:cols},(_,c)=>({key:'c'+c,title:'C'+c,width:w,...(c===1?{editor:{type:'number'}}:{})}));
window.rk=r=>r.id;
window.ready=true;