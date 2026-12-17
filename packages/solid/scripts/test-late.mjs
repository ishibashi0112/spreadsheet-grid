// 追加(後から読む入口 段 5): 全部入りの機能を描いた後に差し替える版で Solid 版のテストを回します(vitest.lateFeatures.ts)。
//   追加(段 6): 入口 /lazy の SpreadsheetGrid に替えた版(lazy)も回します。引数はそのまま vitest に渡します(ファイルを絞るとき)。
import { spawnSync } from 'node:child_process';

let failed = false;
for (const mode of ['mount', 'lazy']) {
  console.log(`\n[test:late] SSG_LATE_FEATURES=${mode}`);
  const result = spawnSync('vitest', ['run', '--config', 'vitest.config.ts', ...process.argv.slice(2)], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, SSG_LATE_FEATURES: mode },
  });
  if (result.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);