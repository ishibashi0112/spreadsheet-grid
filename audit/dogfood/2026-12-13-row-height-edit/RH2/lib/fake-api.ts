'use client';
import type { Report } from './data';

// In-browser fake server: 300–800ms latency, fails ~1 in 10 (or always, when forced from tests).
export type FakeServerLog = { at: number; kind: 'saveRow' | 'submitDay'; ids: number[]; ok: boolean };

declare global {
  interface Window {
    __fakeServer?: { failNext: number; okNext: number; log: FakeServerLog[]; db: Map<number, Report> };
  }
}

function server() {
  if (typeof window === 'undefined') throw new Error('client only');
  window.__fakeServer ??= { failNext: 0, okNext: 0, log: [], db: new Map() };
  return window.__fakeServer;
}

function delay() {
  return new Promise((resolve) => setTimeout(resolve, 300 + Math.random() * 500));
}

function shouldFail() {
  const s = server();
  if (s.failNext > 0) {
    s.failNext--;
    return true;
  }
  if (s.okNext > 0) {
    s.okNext--;
    return false;
  }
  return Math.random() < 0.1;
}

export async function saveReport(row: Report): Promise<Report> {
  await delay();
  const fail = shouldFail();
  server().log.push({ at: Date.now(), kind: 'saveRow', ids: [row.id], ok: !fail });
  if (fail) throw new Error('503 Service Unavailable');
  server().db.set(row.id, row);
  return row;
}

export async function submitReports(rows: Report[]): Promise<number> {
  await delay();
  const fail = shouldFail();
  server().log.push({ at: Date.now(), kind: 'submitDay', ids: rows.map((r) => r.id), ok: !fail });
  if (fail) throw new Error('Network error');
  for (const r of rows) server().db.set(r.id, r);
  return rows.length;
}
