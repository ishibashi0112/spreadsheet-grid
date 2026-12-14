#!/bin/sh
# src-app を pub と rc へ写す(rc は rc-extra の上書きも)
for d in pub rc; do
  rm -rf /tmp/dogfood-afp/AF6/$d/src
  cp -r /tmp/dogfood-afp/AF6/src-app/src /tmp/dogfood-afp/AF6/$d/src
  cp /tmp/dogfood-afp/AF6/src-app/index.html /tmp/dogfood-afp/AF6/src-app/vite.config.ts /tmp/dogfood-afp/AF6/src-app/tsconfig.json /tmp/dogfood-afp/AF6/$d/
done
