// Data check: finds what would break an explosion or its totals.
import { makeIssue, type BomIssue } from './issues';
import type { Bom, BomItem } from './types';

// The part number without differences in full / half width, case, spaces and hyphens.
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
        // Going down and meeting an item that is still open (above us) means a loop.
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
  // Part numbers made of symbols only (such as "-") leave nothing to compare, so they are skipped.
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
 * Checks the loaded data: loops, part numbers that differ only in spelling, quantities of 0 or less, repeated lines in one assembly
 * that nothing tells apart, and assemblies with the same number but different contents. `describeBomIssue` turns them into sentences.
 */
export const checkBom = <T,>(bom: Bom<T>): BomIssue[] => {
  const found = [...findLoops(bom), ...findSpellings(bom)];
  for (const [code, items] of bom.byCode) {
    // Items whose contents were not loaded (hasMore) cannot be called different, so they are not counted.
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