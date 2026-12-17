// 追加(後から読む入口 段 5): 全部入りの機能を描いた後に差し替える版で Solid 版のテストを回します(vitest.lateFeatures.ts)。
//   引数はそのまま vitest に渡します(ファイルを絞るとき)。
import { spawnSync } from 'node:child_process';

const result = spawnSync('vitest', ['run', '--config', 'vitest.config.ts', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, SSG_LATE_FEATURES: 'mount' },
});
process.exit(result.status ?? 1);