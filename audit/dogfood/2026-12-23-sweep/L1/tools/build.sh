cd /tmp/sweep/apps/L1/$1
for e in full lazy; do for l in "" 1; do n=$1-$e; [ -n "$l" ] && n=$n-log
 SSG_ENTRY=$e SSG_LOG=$l npx vite build --outDir ../dist/$n > ../out/build-$n.log 2>&1; echo "$n $?"; done; done
