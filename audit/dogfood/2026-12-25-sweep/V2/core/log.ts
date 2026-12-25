// @ts-nocheck
import { appendFileSync } from 'node:fs';
export const log = (...a) => appendFileSync((process.env.LOGF ?? '/tmp/audit28/v2.log'), a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ') + '\n');