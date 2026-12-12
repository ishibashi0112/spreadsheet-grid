// エントリと、静的に読み込むチャンクだけの gzip の合計
const fs = require('fs'); const path = require('path'); const zlib = require('zlib');
const dir = process.argv[2]; const entry = process.argv[3];
const seen = new Set(); let total = 0;
function walk(f) {
  if (seen.has(f)) return; seen.add(f);
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  total += zlib.gzipSync(src, { level: 9 }).length;
  const re = /(?:import|export)\s*(?:[^'"()]*?from\s*)?["'](\.\/[^"']+)["']/g; let m;
  while ((m = re.exec(src))) walk(path.normalize(path.join(path.dirname(f), m[1])));
}
walk(entry);
console.log(dir, 'files', seen.size, 'gzip', total);
