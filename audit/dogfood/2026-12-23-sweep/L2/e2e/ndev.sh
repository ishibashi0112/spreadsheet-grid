cd /tmp/sweep/apps/L2/$1; DIST=.next-dev$3 NEXT_TELEMETRY_DISABLED=1 nohup node node_modules/next/dist/bin/next dev $3 -p $2 > ../e2e/out/dev.$1$3.log 2>&1 &
sleep 12; cd /tmp/sweep/apps/L2/e2e; timeout 110 node ndev.cjs $2 "$1 dev${3:- turbo}" 2>&1 | cut -c1-900; k=$(bash portpid.sh $2); [ -n "$k" ] && kill $k; sleep 1
