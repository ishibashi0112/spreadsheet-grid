// 録った読み上げ(.out/*.json)を、GitHub Actions の注記(notice)としても出す。成果物の置き場(blob.core.windows.net)に届かない
//   クラウドの作業環境から、`gh api repos/<所有者>/<リポジトリ>/check-runs/<ジョブの ID>/annotations` で読めるようにするため。
//   注記は 1 つ 4,096 バイト・1 ステップ 10 個までなので、行の切れ目で分ける。
import { readFileSync, readdirSync } from 'node:fs';

const OUT = new URL('./.out/', import.meta.url);
const text = readdirSync(OUT)
  .filter((name) => name.endsWith('.json'))
  .map((name) => `## ${name.replace('.json', '')}\n${JSON.parse(readFileSync(new URL(name, OUT), 'utf8')).map((s) => `${s.step} ⇒ ${s.said.join(' ⏎ ')}${s.active.includes('→') ? ` 〔${s.active.split('→')[1].trim()}〕` : ` 〔フォーカス: ${s.active.slice(0, 60)}〕`}${s.keys?.length ? ` {${s.keys.join(' ')}}` : ''}`).join('\n')}`)
  .join('\n');
const SIZE = 3900;
const chunks = [''];
for (const line of text.split('\n')) {
  const last = chunks[chunks.length - 1];
  if (last !== '' && Buffer.byteLength(`${last}\n${line}`) > SIZE) chunks.push(line);
  else chunks[chunks.length - 1] = last === '' ? line : `${last}\n${line}`;
}
const part = Number(process.argv[2] ?? 0);
for (let index = part * 10; index < Math.min(chunks.length, part * 10 + 10); index += 1) {
  const chunk = chunks[index];
  console.log(`::notice title=読み上げ ${String(index + 1).padStart(2, '0')}::${chunk.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}`);
}