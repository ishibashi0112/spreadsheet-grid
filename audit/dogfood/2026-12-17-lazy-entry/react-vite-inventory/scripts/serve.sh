#!/bin/sh
# 使い方: serve.sh dev|preview lazy|full
cd /tmp/dogfood-lazy/react-vite-inventory
if [ -f /tmp/dogfood-lazy/srv.pid ]; then kill $(cat /tmp/dogfood-lazy/srv.pid) 2>/dev/null; sleep 1; fi
if [ "$1" = dev ]; then
  GRID_ENTRY=$2 nohup node node_modules/vite/bin/vite.js > /tmp/dogfood-lazy/srv.log 2>&1 &
else
  OUT=dist; [ "$2" = full ] && OUT=dist-full
  nohup node node_modules/vite/bin/vite.js preview --outDir $OUT > /tmp/dogfood-lazy/srv.log 2>&1 &
fi
echo $! > /tmp/dogfood-lazy/srv.pid
sleep 4
cat /tmp/dogfood-lazy/srv.log
