const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const dir = process.argv[2]; const entry = process.argv[3];
const seen = new Set(); let buf = '';
function walk(f) {
  if (seen.has(f)) return; seen.add(f);
  const src = fs.readFileSync(path.join(dir, f), 'utf8'); buf += src;
  const re = /(?:import|export)\s*(?:[^'"()]*?from\s*)?["'](\.\/[^"']+)["']/g; let m;
  while ((m = re.exec(src))) walk(path.normalize(path.join(path.dirname(f), m[1])));
}
walk(entry);
const g = zlib.gzipSync(buf, { level: 9 }).length;
console.log(dir, 'concat gzip', g, (g / 1024).toFixed(2) + ' KiB');
