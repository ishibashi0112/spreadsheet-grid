// 追加(後から読む機能): 全部入りの機能を描いた後に差し替える版でテストを回します(vitest.lateFeatures.ts)。
//   切り替えの時点を 2 通り(レイアウト effect / passive effect)と、入口 /lazy の SpreadsheetGrid(段 2)。引数はそのまま vp test に渡します(ファイルを絞るとき)。
import { spawnSync } from 'node:child_process';

let failed = false;
for (const mode of ['layout', 'passive', 'lazy']) {
  console.log(`\n[test:late] SSG_LATE_FEATURES=${mode}`);
  const result = spawnSync('vp', ['test', 'run', ...process.argv.slice(2)], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, SSG_LATE_FEATURES: mode },
  });
  if (result.status !== 0) {
    failed = true;
  }
}
process.exit(failed ? 1 : 0);