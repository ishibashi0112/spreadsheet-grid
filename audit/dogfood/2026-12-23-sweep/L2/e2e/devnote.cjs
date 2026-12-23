const L=require('./lib.cjs');(async()=>{const b=await L.launch();const {page,logs}=await L.open(b,'http://127.0.0.1:5619/#'+process.argv[2]);await page.waitForSelector('.ssg-body-row[data-pane=center][data-row-key]',{timeout:60000});await L.sleep(2500);
console.log(process.argv[2],logs.filter(l=>!/\[vite\]|\[info\]/.test(l)).map(l=>l.slice(0,260)).join('\n')||'(none)');await b.close()})()
