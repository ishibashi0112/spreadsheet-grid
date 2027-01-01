// 追加(2.12.0 の遅れの直し 2027-01-01): 公開前の速さの確認(check-speed.mjs)の記録が、今のソースのものかを調べます。
//   版上げ(bump-version.mjs)と check-speed.mjs が使います。ソースはコミットしたファイルのハッシュで見分け、テストは除きます
//   (ドキュメント・CHANGELOG・テストだけのコミットでは測り直しになりません)。
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const SPEED_RECORD_PATH = 'scripts/speed-check.json';
const SOURCE_DIRS = ['packages/core/src', 'packages/react/src', 'packages/solid/src'];

const TEST_FILE = /\.test\.tsx?$|__snapshots__\/|^packages\/solid\/src\/parity\//;

const git = (root, args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();

// 3 つのパッケージのソースのハッシュ。コミットしていない変更があれば null。
export const readSourceTrees = (root) => {
  if (git(root, ['status', '--porcelain', '--', ...SOURCE_DIRS]) !== '') {
    return null;
  }
  return Object.fromEntries(
    SOURCE_DIRS.map((dir) => {
      // 1 行 = 「種類 blob ハッシュ<TAB>パス」
      const files = git(root, ['ls-tree', '-r', 'HEAD', '--', dir])
        .split('\n')
        .filter((line) => !TEST_FILE.test(line.slice(line.indexOf('\t') + 1)));
      return [dir, createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 16)];
    }),
  );
};

// 版上げを止める理由。記録が今のソースを公開済みの今の版(version)と比べたものなら null。
export const explainMissingSpeedCheck = (root, version) => {
  const path = join(root, SPEED_RECORD_PATH);
  if (!existsSync(path)) {
    return '速さの確認の記録がありません';
  }
  const record = JSON.parse(readFileSync(path, 'utf8'));
  if (record.base !== version) {
    return `速さの確認の記録は ${record.base} と比べたもので、今の版 ${version} と比べていません`;
  }
  const trees = readSourceTrees(root);
  if (trees === null || SOURCE_DIRS.some((dir) => record.sources[dir] !== trees[dir])) {
    return '速さの確認の後にソースが変わっています';
  }
  return null;
};