// 試作(A シート): API リファレンスの props のページ(content/docs/api/props.mdx。API_REFERENCE.md から生成)の
// 最初の表「SpreadsheetGrid props」を行の配列にする。グリッドの表(components/sheet/api-props-sheet.tsx)に渡す。
import { plainText } from '@/components/sheet/inline-md';

export type ApiPropRow = {
  id: number;
  name: string;
  type: string;
  defaultValue: string;
  since: string;
  /** セルと絞り込みに使う文字(Markdown の印を外したもの)。 */
  description: string;
  /** 数式バーの「全文」に出す元の Markdown。 */
  source: string;
};

function splitRow(line: string): string[] {
  // 先頭と末尾の | を外し、\| ではない | で切る。
  const body = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return body.split(/(?<!\\)\|/).map((cell) => cell.trim());
}

export function readApiPropsRows(markdown: string): ApiPropRow[] {
  const lines = markdown.split('\n');
  const start = lines.findIndex((line) => line.startsWith('## SpreadsheetGrid props'));
  if (start < 0) return [];
  const rows: ApiPropRow[] = [];
  let inTable = false;
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    if (line.startsWith('## ') || line.startsWith('### ')) break;
    if (!line.startsWith('|')) {
      if (inTable) break;
      continue;
    }
    inTable = true;
    const cells = splitRow(line);
    if (cells[0] === 'Name' || /^-+$/.test(cells[0]?.replace(/\s/g, '') ?? '')) continue;
    const [name = '', type = '', defaultValue = '', ...rest] = cells;
    const source = rest.join(' | ');
    // 「(1.10.0 から)」/「(since 1.10.0)」の最初のもの。書いていない prop は 1.0 より前からあるもの。
    const since = /(\d+\.\d+\.\d+)\s*から/.exec(source)?.[1] ?? /since\s+(\d+\.\d+\.\d+)/i.exec(source)?.[1] ?? '';
    rows.push({
      id: rows.length,
      name: plainText(name),
      type: plainText(type),
      defaultValue: plainText(defaultValue),
      since,
      description: plainText(source),
      source,
    });
  }
  return rows;
}