#!/bin/bash
# 自分の開発サーバーだけを止めて立て直す
cd /tmp/audit28/wt-v3
if [ -f /tmp/audit28/v3-dev.pid ]; then for p in $(cat /tmp/audit28/v3-dev.pid); do for c in $(ps -o pid= --ppid $p); do for d in $(ps -o pid= --ppid $c); do kill $d; done; kill $c; done; kill $p; done; sleep 1; fi 2>/dev/null
nohup node_modules/.bin/vp dev --config audit/v3/react/vite.config.ts audit/v3/react > /tmp/audit28/v3-dev.log 2>&1 &
echo $! > /tmp/audit28/v3-dev.pid
sleep 5; ps -ef | grep "audit/v3/react" | grep -v grep