// Finds the separator of a path (111_222_333, 001002003) or outline number (1.2.3) and splits it.
import { failRead } from '../issues';
import { toHalfWidth } from '../numbers';

export type PathKeys = {
  /** Removes spaces and extra separators at both ends. */
  clean: (key: string) => string;
  /** The path right above. '' at the top. */
  up: (key: string) => string;
  /** The last piece of the path. */
  tail: (key: string) => string;
  join: (up: string, tail: string) => string;
};

const SIGNS = ['_', '/', '>', '→', '|', '\\', '.', '-'];
const escapeSigns = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');

const cutter = (by: string | number): PathKeys => {
  const glue = typeof by === 'number' ? '' : by;
  const up = (key: string): string => key.slice(0, Math.max(0, typeof by === 'number' ? key.length - by : key.lastIndexOf(by)));
  const sign = escapeSigns(glue);
  const around = new RegExp(`\\s*${sign}\\s*`, 'g');
  const ends = new RegExp(`^(?:${sign})+|(?:${sign})+$`, 'g');
  return {
    clean: (key) => {
      const text = toHalfWidth(key).trim();
      return glue === '' ? text : text.replace(around, () => glue).replace(ends, '');
    },
    up,
    tail: (key) => {
      const above = up(key);
      return above === '' ? key : key.slice(above.length + glue.length);
    },
    join: (above, tail) => (above === '' ? tail : above + glue + tail),
  };
};

// Without a given separator, find it from the values. The best clue: the path right above is in the list too.
const findSeparator = (values: readonly string[]): string | number | undefined => {
  const score = (by: string | number) => {
    const keys = cutter(by);
    const all = new Set(values.map(keys.clean));
    const deep = [...all].filter((key) => keys.up(key) !== '');
    return { by, deep: deep.length, hit: deep.filter((key) => all.has(keys.up(key))).length / (deep.length || 1), share: deep.length / all.size };
  };
  const found = SIGNS.map(score)
    .filter(({ by, deep, hit }) => {
      if (deep === 0) {
        return false;
      }
      // "-" and "." are common inside part numbers, so they count as separators only if the path above is in the list (numbers like 1.1 and 1.2 aside).
      return hit > 0 || (by !== '-' && by !== '.') || (by === '.' && values.every((value) => /^\d{1,3}(?:\.\d{1,3})*\.?$/.test(value.trim())));
    })
    .sort((a, b) => b.hit - a.hit || b.share - a.share);
  if (found[0]) {
    return found[0].by;
  }
  const texts = [...new Set(values.map((value) => toHalfWidth(value).trim()))];
  if (texts.length === 1) {
    return '_';
  }
  const lengths = [...new Set(texts.map((text) => text.length))];
  const width = Math.min(...lengths);
  const fixed = lengths.length > 1 && width >= 2 && lengths.every((length) => length % width === 0);
  return fixed && score(width).hit > 0 ? width : undefined;
};

export const readPathKeys = (values: readonly string[], separator: string | number | undefined): PathKeys => {
  const by = typeof separator === 'string' ? toHalfWidth(separator).trim() || separator : separator;
  const given = values.filter((value) => value !== '');
  return cutter(by ?? (given.length > 0 ? findSeparator(given) : '_') ?? failRead('separator-unknown'));
};