#!/bin/bash
# P2 の付属スクリプトを両版で
cd /tmp/sweep/apps/U1/p2_202
for t in t1-load t2-missing t3-tree-edit t4-owner t5-filter-sort-page t6-diff t7-editors t8-dark t9-mobile t9b t9c-fonts t10-combo t10b t11-groupedit t11b t12-misc t13-sort; do
 for v in 5645 5646; do timeout 150 node $t.cjs http://127.0.0.1:$v > /tmp/sweep/apps/U1/drv/out/scr-p2-$t-$v.log 2>&1; echo "exit $?" >> /tmp/sweep/apps/U1/drv/out/scr-p2-$t-$v.log; done
 sed 's/564[56]/PORT/g' drv/x 2>/dev/null
 if diff <(sed 's/5645/PORT/g' ../drv/out/scr-p2-$t-5645.log) <(sed 's/5646/PORT/g' ../drv/out/scr-p2-$t-5646.log) > ../drv/out/scr-p2-$t.diff; then echo "$t same $(wc -l < ../drv/out/scr-p2-$t-5645.log)"; else echo "$t DIFF $(grep -c '^[<>]' ../drv/out/scr-p2-$t.diff)"; fi
done
echo DONE
