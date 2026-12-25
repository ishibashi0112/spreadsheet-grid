#!/bin/bash
# par.sh out mode query steps seeds... : 2 並列
out=$1; mode=$2; q=$3; st=$4; a=$5; n=$6
(timeout 900 node t/fuzz.cjs $mode "$q" $a $n $st > $out.a 2>&1 & timeout 900 node t/fuzz.cjs $mode "$q" $((a+n)) $n $st > $out.b 2>&1 & wait)