// Row keys: the part numbers joined from the top down (TF-100/A100/P330). Reloading the data gives the same key to the same place.
//   Screens can use them to remember open and selected rows.

// Escaped like JSON Pointer, so a separator inside a part number does not clash.
const escapeCode = (code: string): string => code.replaceAll('~', '~0').replaceAll('/', '~1').replaceAll('#', '~2');

/** Creates a function that gives keys to the rows under one parent. From the second row of the same part number on, `#2` and so on is added. */
export const createSiblingKeys = (parentKey: string | null): ((code: string) => string) => {
  const used = new Map<string, number>();
  return (code) => {
    const nth = (used.get(code) ?? 0) + 1;
    used.set(code, nth);
    return `${parentKey === null ? '' : `${parentKey}/`}${escapeCode(code)}${nth > 1 ? `#${nth}` : ''}`;
  };
};