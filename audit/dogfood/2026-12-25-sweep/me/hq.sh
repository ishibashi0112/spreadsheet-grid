#!/bin/bash
# usage: hq.sh <browser> <react|solid>
B=$1; F=$2; E=/tmp/audit28/ff/env; OUT=/tmp/audit28/h/$B-$F; mkdir -p $OUT; : > $OUT/summary.txt
export PATH=$E/bin:$PATH SSG_AUDIT_FIREFOX=$E/bin/FirefoxApp/firefox SSG_AUDIT_BROWSER=$B DISPLAY=:99
[ $F = solid ] && export SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/
cd /home/user/spreadsheet-grid
for t in ${3:-$(grep '"audit:test"' package.json | grep -oE 't-[a-z0-9-]+\.mjs')}; do
 s=$(date +%s); timeout 900 node audit/harness/$t > $OUT/$t.log 2>&1; c=$?
 echo "$t exit=$c $(( $(date +%s)-s ))s ok=$(grep -cE '^\s*(PASS|OK|ok|✓)' $OUT/$t.log) fail=$(grep -cE '^\s*(FAIL|✗)' $OUT/$t.log) skip=$(grep -c SKIP $OUT/$t.log)" >> $OUT/summary.txt
done; echo DONE >> $OUT/summary.txt