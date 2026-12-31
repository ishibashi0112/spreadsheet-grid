// スクリーンリーダーは 1 台に 1 つなので、1 本ずつ画面を出して動かす(withGuidepup がそう決める)。
//   ページは前もって書き出した .dist/ を、小さなサーバー(server.mjs)で配る。
import { devices } from '@playwright/test';
import { withGuidepup } from '@guidepup/playwright';

const mac = process.platform === 'darwin';
export default withGuidepup({
  testDir: './tests',
  timeout: 6 * 60 * 1000,
  retries: 1,
  reportSlowTests: null,
  reporter: [['list']],
  outputDir: './.out/playwright',
  use: { baseURL: 'http://127.0.0.1:5191', trace: 'off' },
  webServer: { command: 'node server.mjs', url: 'http://127.0.0.1:5191/index.html', reuseExistingServer: true },
  projects: [mac ? { name: 'webkit', use: { ...devices['Desktop Safari'] } } : { name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});