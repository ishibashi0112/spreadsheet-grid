#!/bin/bash
# run.sh <variant> <script> [args] : dist/<variant> に対して台本を流す
L=/tmp/sweep/apps/L1; V=$1; S=$2; shift 2
D=$L/runs/$V; mkdir -p $D/shots; cd $D
N=$(basename $S .cjs)$(printf -- "-%s" "$@" | tr -c 'A-Za-z0-9\n-' _); [ $# = 0 ] && N=$(basename $S .cjs)
BASE=${BASE:-http://127.0.0.1:5601/$V/} timeout 170 node -r $L/tools/hook.cjs $L/$S "$@" > $D/$N.out 2>&1; echo "$V $N exit $?"
