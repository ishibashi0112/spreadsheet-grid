#!/bin/bash
cd /tmp/audit28/wt-v3
NODE_ENV=development node_modules/.bin/vp build --mode development --config audit/v3/react/vite.config.ts audit/v3/react 2>&1 | tail -5
ls -la /tmp/audit28/v3-dist /tmp/audit28/v3-dist/assets | head -20
grep -c "react-dom-client.development" /tmp/audit28/v3-dist/assets/*.js