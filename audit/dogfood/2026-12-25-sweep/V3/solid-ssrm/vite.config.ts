import { fileURLToPath, pathToFileURL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
const REPO = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '');
const SOLID_PACKAGE = `${REPO}/packages/solid`;
const SOLID_ENTRY = `${SOLID_PACKAGE}/src/index.ts`;
const { default: solid } = (await import(pathToFileURL(`${SOLID_PACKAGE}/node_modules/@solidjs/vite-plugin/dist/esm/index.mjs`).href)) as { default: (options?: Record<string, unknown>) => Plugin };
const FROM = /^(solid-js|@solidjs\/web|@ishibashi0112\/spreadsheet-grid-core)(\/.*)?$/;
const resolveFrom = (): Plugin => ({ name: 'v3-resolve', enforce: 'pre', async resolveId(source, importer, options) {
  if (!FROM.test(source) || importer === undefined || importer.startsWith(SOLID_PACKAGE)) return null;
  return this.resolve(source, SOLID_ENTRY, { ...options, skipSelf: true });
} });
const PROD = process.env.V3_PROD === '1';
export default defineConfig({
  define: { 'process.env.NODE_ENV': PROD ? '"production"' : '"development"' },
  root: fileURLToPath(new URL('.', import.meta.url)),
  cacheDir: `${REPO}/node_modules/.vite-v3-solid-ssrm`,
  plugins: [resolveFrom(), solid({ performanceTracks: false, ...(PROD ? { dev: false } : { dev: true }) })],
  resolve: { alias: [
    { find: /^@ishibashi0112\/spreadsheet-grid-solid$/, replacement: SOLID_ENTRY },
    { find: /^@ishibashi0112\/spreadsheet-grid\/style\.css$/, replacement: `${REPO}/packages/react/src/styles.css` },
  ] },
  build: { outDir: PROD ? '/tmp/audit28/v3-dist-ssrm-solid-prod' : '/tmp/audit28/v3-dist-ssrm-solid', emptyOutDir: true, minify: false },
  logLevel: 'warn',
});