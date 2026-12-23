const { chromium } = require('playwright')
exports.sleep=(ms)=>new Promise(r=>setTimeout(r,ms))
exports.launch=(o)=>chromium.launch(o)
exports.open=async(b,url,o={})=>{
  const ctx=await b.newContext({viewport:{width:1500,height:900},...o}); await ctx.grantPermissions(['clipboard-read','clipboard-write'])
  const page=await ctx.newPage(); const logs=[],reqs=[]
  page.on('console',m=>logs.push(`[${m.type()}] ${m.text()}`)); page.on('pageerror',e=>logs.push('[pageerror] '+(e.stack||e.message)))
  page.on('response',r=>{const u=new URL(r.url()).pathname; if(/\.js$/.test(u))reqs.push([r.status(),u])})
  if(o.init)await page.addInitScript(o.init)
  await page.goto(url,{waitUntil:'commit'}); return {ctx,page,logs,reqs}
}
