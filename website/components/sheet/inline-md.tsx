import type { ReactNode } from 'react';

// 試作(A シート): API リファレンスの表のセルにある Markdown の一部(`code` / **太字** / [リンク](url))を描く。
// それ以外の書き方は文字のまま出す。表の中の `\|` は `|` に戻す。
const TOKEN = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g;

export function plainText(source: string): string {
  return source
    .replace(/\\\|/g, '|')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1')
    .replace(/<br\s*\/?>/g, ' ');
}

export function InlineMarkdown({ source }: { source: string }) {
  const text = source.replace(/\\\|/g, '|').replace(/<br\s*\/?>/g, ' ');
  const parts: ReactNode[] = [];
  let last = 0;
  let index = 0;
  for (const match of text.matchAll(TOKEN)) {
    const token = match[0];
    const start = match.index ?? 0;
    if (start > last) parts.push(text.slice(last, start));
    if (token.startsWith('`')) {
      parts.push(<code key={index}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith('**')) {
      parts.push(<strong key={index}>{token.slice(2, -2)}</strong>);
    } else {
      const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
      parts.push(
        link ? (
          <a key={index} href={link[2]}>
            {link[1]}
          </a>
        ) : (
          token
        ),
      );
    }
    last = start + token.length;
    index += 1;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}