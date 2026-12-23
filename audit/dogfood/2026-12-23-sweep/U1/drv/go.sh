#!/bin/bash
# go.sh portA portB prefix from to steps  "url list tag=path"
A=$1; B=$2; P=$3; F=$4; T=$5; S=$6; shift 6
for x in "$@"; do timeout 3000 node fuzz.cjs "http://127.0.0.1:$A${x#*=}" "http://127.0.0.1:$B${x#*=}" $F $T $S "$P-${x%%=*}"; done >/dev/null 2>>go.err
