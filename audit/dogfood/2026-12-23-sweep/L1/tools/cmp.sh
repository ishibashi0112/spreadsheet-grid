#!/bin/bash
# cmp.sh <app> : full-log と lazy-log の出力・通知の違い(ID と時刻を除く)
R=/tmp/sweep/apps/L1/runs; n='s/"t": [0-9]+/T/; s/"[0-9]+ (getRows|updateRows)/"T \1/; s/N[a-z0-9]{8}-[0-9]+/NEWID/g; s/[0-9]{1,2}:[0-9]{2}:[0-9]{2}( [AP]M)?/TIME/g; s#/P?(1|3|4|OV1)-(full|lazy)-log/##g'
for f in $R/$1-full-log/*.out $R/$1-full-log/*.cb; do b=$(basename $f); d=$(diff <(sed -E "$n" $f) <(sed -E "$n" $R/$1-lazy-log/$b)); if [ -z "$d" ]; then echo "same $b ($(wc -l <$f) lines)"; else echo "DIFF $b"; echo "$d" | cut -c1-${W:-300} | head -${H:-12}; fi; done
