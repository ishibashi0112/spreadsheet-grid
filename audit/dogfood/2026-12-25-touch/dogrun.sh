#!/bin/bash
# dogrun.sh <TA1|TA2|TA3> [files...]: 台本を順に回し、/tmp/dog210/out/<T>/<名前>.log へ
t=$1; shift; o=/tmp/dog210/out/$t; mkdir -p $o; cd /tmp/dog210/$t/checks
files=${@:-$(ls *.mjs | grep -v '^lib')}
for f in $files; do s=$(date +%s); timeout 240 node $f > $o/${f%.mjs}.log 2>&1; c=$?; echo "$t $f exit=$c $(( $(date +%s)-s ))s FAIL=$(grep -cE '^\s*(FAIL|NG|✗|×)' $o/${f%.mjs}.log)"; done; echo "$t DONE"
