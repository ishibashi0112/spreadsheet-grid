#!/bin/bash
cd /tmp/audit28/wt-v3
NODE_ENV=development node_modules/.bin/vp build --mode development --config audit/v3/solid/vite.config.ts audit/v3/solid 2>&1 | tail -5
V3_PROD=1 NODE_ENV=production node_modules/.bin/vp build --config audit/v3/solid/vite.config.ts audit/v3/solid 2>&1 | tail -5
ls /tmp/audit28/v3-dist-solid /tmp/audit28/v3-dist-solid-prod