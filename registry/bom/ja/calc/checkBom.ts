// 点検: 展開や合計が狂う元になる所を探します。
import { makeIssue, type BomIssue } from './issues';
import type { Bom, BomItem } from './types';

// 全角半角・大文字小文字・空白・ハイフンの類の違いを無くした品番。
const plainCode = (code: string): string => code.normalize('NFKC').toUpperCase().replace(/[\s\-_‐‑–—−ー]/g, '');

const findLoops = <T,>(bom: Bom<T>): BomIssue[] => {
  const found: BomIssue[] = [];
  const state = new Map<BomItem<T>, 'open' | 'done'>();
  for (const start of bom.items.values()) {
    if (state.has(start)) {
      continue;
    }
    const path = [{ item: start, next: 0 }];
    state.set(start, 'open');
    while (path.length > 0) {
      const now = path[path.length - 1]!;
      const child = now.item.lines[now.next]?.child;
      now.next += 1;
      if (!child) {
        state.set(now.item, 'done');
        path.pop();
      } else if (!state.has(child)) {
        state.set(child, 'open');
        path.push({ item: child, next: 0 });
      } else if (state.get(child) === 'open') {
        // 下へたどって、まだ開いている(自分の上にある)品目へ戻ったら、輪になっています。
        const loop = path.slice(path.findIndex(({ item }) => item === child)).map(({ item }) => item.code);
        found.push(makeIssue('loop', { codes: [...loop, child.code] }, loop.length));
      }
    }
  }
  return found;
};

const findSpellings = <T,>(bom: Bom<T>): BomIssue[] => {
  const groups = new Map<string, string[]>();
  for (const code of bom.byCode.keys()) {
    const plain = plainCode(code);
    const group = groups.get(plain);
    if (group) {
      group.push(code);
    } else {
      groups.set(plain, [code]);
    }
  }
  // 記号だけの品番(「-」など)は、比べる文字が残らないので見ません。
  groups.delete('');
  return [...groups.values()].filter((codes) => codes.length > 1).map((codes) => makeIssue('spelling', { codes }, codes.length));
};

const checkLines = <T,>({ code, lines }: BomItem<T>): BomIssue[] => {
  const found: BomIssue[] = [];
  const places = new Map<string, { code: string; count: number }>();
  for (const { child, qty, pos = '' } of lines) {
    if (!(qty > 0)) {
      found.push(makeIssue('qty-not-positive', { codes: [code, child.code], values: [qty] }));
    }
    const place = JSON.stringify([child.code, pos]);
    const same = places.get(place);
    if (same) {
      same.count += 1;
    } else {
      places.set(place, { code: child.code, count: 1 });
    }
  }
  for (const same of places.values()) {
    if (same.count > 1) {
      found.push(makeIssue('duplicate', { codes: [code, same.code] }, same.count));
    }
  }
  return found;
};

/**
 * 読み込んだデータを点検します。輪・書き方だけが違う品番・0 以下の員数・同じ組立の中の見分けられない重なり・
 * 同じ品番なのに中身が違う組立を知らせます。文は `describeBomIssue` で作ります。
 */
export const checkBom = <T,>(bom: Bom<T>): BomIssue[] => {
  const found = [...findLoops(bom), ...findSpellings(bom)];
  for (const [code, items] of bom.byCode) {
    // 中身を入れていない(hasMore)品目は、違うとは言えないので数えません。
    const known = items.filter((item) => !item.hasMore);
    if (known.length > 1 && code !== '') {
      found.push(makeIssue('variants', { codes: [code] }, known.length));
    }
  }
  for (const item of bom.items.values()) {
    found.push(...checkLines(item));
  }
  return found;
};