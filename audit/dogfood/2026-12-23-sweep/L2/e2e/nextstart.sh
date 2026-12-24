#!/bin/bash
# nextstart.sh turbo|webpack : nxf を 5617、nx を 5618 で起動(前のものは止める)
for p in 5617 5618; do k=$(/tmp/sweep/apps/L2/e2e/portpid.sh $p); [ -n "$k" ] && kill $k; done; sleep 1
cd /tmp/sweep/apps/L2/nxf; DIST=.next-$1 nohup node node_modules/next/dist/bin/next start -p 5617 > ../e2e/nxf.log 2>&1 &
cd /tmp/sweep/apps/L2/nx; DIST=.next-$1 nohup node node_modules/next/dist/bin/next start -p 5618 > ../e2e/nx.log 2>&1 &
sleep 4
