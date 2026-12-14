#!/bin/sh
# 使い方: serve.sh <pub|rc> <dev|preview>  — vite を直接 node で動かし PID を記録する
cd /tmp/dogfood-afp/AF6/$1 || exit 1
if [ "$2" = "preview" ]; then
  exec node node_modules/vite/bin/vite.js preview --port 5816 --strictPort
else
  exec node node_modules/vite/bin/vite.js --port 5816 --strictPort
fi
