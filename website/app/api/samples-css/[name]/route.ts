import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// 見本帳の「CSS を見る」で出す、見本 1 つの CSS のソース。ビルド時にファイルを読んで静的な応答にする
// (見本の JS に CSS の文字まで入れず、開いたときだけ取りに行くため)。
export const dynamic = 'force-static';
export const dynamicParams = false;

const root = join(process.cwd(), 'components/showcase');

export async function generateStaticParams() {
  const files = await Promise.all(['work', 'fun'].map((dir) => readdir(join(root, dir))));
  return files.flat().filter((file) => file.endsWith('.css')).map((name) => ({ name }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const css = await readFile(join(root, 'work', name), 'utf8').catch(() => readFile(join(root, 'fun', name), 'utf8'));
  return new Response(css, { headers: { 'Content-Type': 'text/css; charset=utf-8' } });
}