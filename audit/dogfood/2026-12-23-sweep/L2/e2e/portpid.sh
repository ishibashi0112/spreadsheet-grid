#!/bin/bash
# 指定ポートで待ち受けている PID を出す
h=$(printf '%04X' $1)
for i in $(cat /proc/net/tcp | awk -v h=":$h" '$2 ~ h"$" && $4=="0A"{print $10}'); do for f in /proc/[0-9]*/fd/*; do [ "$(readlink $f 2>/dev/null)" = "socket:[$i]" ] && echo $f | cut -d/ -f3; done; done | sort -u
