'use client';
// Playwright から読むための記録(window.__events)
declare global {
  interface Window {
    __events?: { t: number; msg: string }[];
  }
}

export function logEvent(msg: string): void {
  if (typeof window === 'undefined') return;
  (window.__events ??= []).push({ t: Math.round(performance.now()), msg });
}
