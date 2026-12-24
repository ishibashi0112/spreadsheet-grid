import '@testing-library/jest-dom/vitest';
import { afterEach, beforeAll } from 'vitest';
import { cleanup } from '@testing-library/react';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing';
import { preloadGridPopups } from '@ishibashi0112/spreadsheet-grid';

// Mantine が使う matchMedia(jsdom に無い)
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});

beforeAll(async () => {
  installJsdomLayoutStubs({ width: 1800, height: 800 });
  await preloadGridPopups();
});
afterEach(() => cleanup());
