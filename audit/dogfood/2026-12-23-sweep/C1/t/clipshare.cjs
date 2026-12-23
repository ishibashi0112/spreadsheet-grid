const { open } = require('./lib.cjs');
(async () => { const a = await open(), b = await open(); await a.clip('AAA'); console.log('別ブラウザで読む:', JSON.stringify(await b.readClip().catch((e) => e.message))); 
await a.browser.close(); await b.browser.close(); })();
