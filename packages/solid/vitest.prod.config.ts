// 追加(2026-12-15): Solid 版のテストを本番のビルドと同じ JSX の変換で回す(`pnpm --filter ./packages/solid run test:prod`)。
//   中身は vitest.config.ts の solidTestConfig。
import { solidTestConfig } from './vitest.config';

export default solidTestConfig(true);