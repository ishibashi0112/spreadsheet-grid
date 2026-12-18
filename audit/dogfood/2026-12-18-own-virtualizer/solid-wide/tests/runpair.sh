#!/bin/sh
# 使い方: runpair.sh <dsf> <round>  前の版 → 後の版の順に同じ操作を流す
DSF=$1; RD=$2
cd /tmp/df-vc/solid-wide/tests
export NODE_PATH=/opt/node22/lib/node_modules
node run.cjs http://localhost:4413/ old-$RD-dsf$DSF $DSF /tmp/df-vc/results/old-$RD-dsf$DSF.json > /tmp/df-vc/results/old-$RD-dsf$DSF.log 2>&1
node run.cjs http://localhost:4414/ new-$RD-dsf$DSF $DSF /tmp/df-vc/results/new-$RD-dsf$DSF.json > /tmp/df-vc/results/new-$RD-dsf$DSF.log 2>&1