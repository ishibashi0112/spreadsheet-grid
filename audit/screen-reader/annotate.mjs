// 録った読み上げ(.out/*.json)を、GitHub Actions の注記(notice)としても出す。成果物の置き場(blob.core.windows.net)に届かない
//   クラウドの作業環境から、`gh api repos/<所有者>/<リポジトリ>/check-runs/<ジョブの ID>/annotations` で読めるようにするため。
//   注記は 1 つ 4,096 文字・1 ステップ 10 個までなので、詰めて分ける。
import { readFileSync, readdirSync } from 'node:fs';

const OUT = new URL('./.out/', import.meta.url);
const text = readdirSync(OUT)
  .filter((name) => name.endsWith('.json'))
  .map((name) => `## ${name.replace('.json', '')}\n${JSON.parse(readFileSync(new URL(name, OUT), 'utf8')).map((s) => `${s.step} ⇒ ${s.said.join(' ⏎ ')}`).join('\n')}`)
  .join('\n');
const SIZE = 3900;
const part = Number(process.argv[2] ?? 0);
for (let i = 0; i < 10; i += 1) {
  const index = part * 10 + i;
  const chunk = text.slice(index * SIZE, (index + 1) * SIZE);
  if (chunk === '') break;
  console.log(`::notice title=読み上げ ${String(index + 1).padStart(2, '0')}::${chunk.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}`);
}