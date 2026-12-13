const zlib = require('zlib');
const BASE = 'http://localhost:3802';
(async () => {
  const pages = ['nogrid', 'plain', 'std', 'heights', 'edit', 'both', 'validateonly', 'plainboth'];
  const result = {};
  const sets = {};
  for (const p of pages) {
    const html = await (await fetch(`${BASE}/variants/${p}`)).text();
    const srcs = [...new Set([...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((m) => m[1]))];
    let total = 0;
    for (const s of srcs) {
      const body = Buffer.from(await (await fetch(BASE + s)).arrayBuffer());
      total += zlib.gzipSync(body, { level: 9 }).length;
    }
    sets[p] = srcs;
    result[p] = { scripts: srcs.length, gzipKB: +(total / 1024).toFixed(2) };
  }
  console.log(result);
  const base = result.nogrid.gzipKB;
  for (const p of pages) console.log(p.padEnd(15), (result[p].gzipKB - base).toFixed(2), 'KB over nogrid');
  console.log('heights-std', (result.heights.gzipKB - result.std.gzipKB).toFixed(2), 'edit-std', (result.edit.gzipKB - result.std.gzipKB).toFixed(2), 'both-std', (result.both.gzipKB - result.std.gzipKB).toFixed(2), 'plainboth-plain', (result.plainboth.gzipKB - result.plain.gzipKB).toFixed(2));
})();
