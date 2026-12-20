#!/bin/bash
# 使い方: q.sh <path> < body
curl -s -X POST --data-binary @- "http://localhost:5399/$1"
echo