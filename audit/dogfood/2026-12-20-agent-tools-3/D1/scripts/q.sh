#!/bin/bash
# 使い方: q.sh <path> < body(ドライバーへ送る)
curl -s -X POST --data-binary @- "http://localhost:5411/$1"
echo