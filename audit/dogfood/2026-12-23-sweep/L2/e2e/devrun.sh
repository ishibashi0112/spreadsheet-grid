#!/bin/bash
# p5 を dev で /lazy の台本
cd /tmp/sweep/apps/L2/p5
ENTRY=lazy node node_modules/vite/bin/vite.js --port 5619 --strictPort --host 127.0.0.1 > ../e2e/dev-p5.log 2>&1 & P=$!
sleep 4
curl -s http://127.0.0.1:5619/src/StockScreen.tsx | grep -o "spreadsheet-grid-solid[^\"]*" | head -3
for h in stock orders arrivals; do node ../e2e/devnote.cjs $h; done
for s in s02-stock-edit s04-orders s13-orders2 s14-newrow s06-arrivals s07b; do BASE=http://127.0.0.1:5619 timeout 150 node scripts/$s.cjs > ../e2e/out/dev.$s.lazy.txt 2>&1; done
kill $P
cd ../e2e/out; for s in s02-stock-edit s04-orders s13-orders2 s14-newrow s06-arrivals s07b; do echo "== $s"; diff <(sed -E 's/"t":[0-9]+//g' dev.$s.full.txt) <(sed -E 's/"t":[0-9]+//g' dev.$s.lazy.txt) | cut -c1-300 | head -12; done;grep -ohE "[A-Z]{3,}(_[A-Z]+){1,}" dev.*.lazy.txt | sort | uniq -c
