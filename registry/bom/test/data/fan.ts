// テストで使う見本のデータです(架空の卓上ファンの、前と後の構成)。
//   構成の行(LINES)を正本にして、同じ中身から、いろいろな持ち方のデータを作ります。

export type Line = { parent: string; code: string; qty: number; pos?: string; supply?: string };

export const TOP = 'TF-100';
export const NAMES: Record<string, string> = {
  'TF-100': '卓上ファン',
  A100: 'ヘッド組立',
  A200: '支柱組立',
  A300: 'モーター組立',
  A350: '配線組立',
  A400: '台座組立',
  A450: 'USB 給電組立',
  A500: '操作基板組立',
  S900: 'ねじ M3×8',
};
/** 旧品番(この品番が置き換えたもの)。 */
export const REPLACES: Record<string, string> = { P331: 'P330' };

const line = (parent: string, code: string, qty: number, extra: Partial<Line> = {}): Line => ({ parent, code, qty, ...extra });

export const BEFORE: Line[] = [
  line('TF-100', 'A100', 1),
  line('TF-100', 'A200', 1),
  line('TF-100', 'A400', 1),
  line('TF-100', 'P600', 1, { supply: '支給' }),
  line('A100', 'P110', 1),
  line('A100', 'P120', 1),
  line('A100', 'P121', 1),
  line('A100', 'A300', 1),
  line('A100', 'A350', 2),
  line('A100', 'S900', 6),
  line('A300', 'P310', 1),
  line('A300', 'P320', 1),
  line('A300', 'P330', 2),
  line('A300', 'S900', 4),
  line('A350', 'P351', 1),
  line('A350', 'P352', 2),
  line('A350', 'P353', 2),
  line('A200', 'P210', 1),
  line('A200', 'P220', 1),
  line('A200', 'S900', 2),
  line('A400', 'P410', 1),
  line('A400', 'P420', 1),
  line('A400', 'P430', 4),
  line('A400', 'A500', 1),
  line('A400', 'A350', 1),
  line('A400', 'S900', 8),
  line('A500', 'P510', 1),
  line('A500', 'P520', 1),
  line('A500', 'P530', 2, { pos: 'C1' }),
  line('A500', 'P530', 1, { pos: 'C5' }),
  line('A500', 'P540', 3),
];
export const AFTER: Line[] = [
  line('TF-100', 'A100', 1),
  line('TF-100', 'A200', 1),
  line('TF-100', 'A400', 1),
  line('TF-100', 'P600', 1, { supply: '支給' }),
  line('A100', 'P110', 1),
  line('A100', 'P120', 1),
  line('A100', 'P121', 1),
  line('A100', 'A300', 1),
  line('A100', 'A350', 3),
  line('A100', 'S900', 4),
  line('A300', 'P310', 1),
  line('A300', 'P320', 1),
  line('A300', 'P331', 2),
  line('A300', 'S900', 4),
  line('A350', 'P351', 1),
  line('A350', 'P352', 3),
  line('A350', 'P353', 2),
  line('A200', 'P210', 1),
  line('A200', 'S900', 2),
  line('A400', 'P410', 1, { supply: '支給' }),
  line('A400', 'P420', 1),
  line('A400', 'P430', 5),
  line('A400', 'A500', 1),
  line('A400', 'A450', 1),
  line('A400', 'A350', 1),
  line('A400', 'S900', 8),
  line('A450', 'P451', 1),
  line('A450', 'P452', 1),
  line('A500', 'P510', 1),
  line('A500', 'P520', 1),
  line('A500', 'P530', 1, { pos: 'C5' }),
  line('A500', 'P530', 2, { pos: 'C1' }),
  line('A500', 'P540', 3),
];

/** 展開した 1 行。どの持ち方の列も入っているので、読む側は要る列だけを使います。 */
export type Place = {
  id: number;
  parentId: number | null;
  level: number;
  code: string;
  parent: string | null;
  qty: number;
  total: number;
  /** 1 つの親の中での順番をつないだ番号(1.2.3)。 */
  outline: string;
  /** 品番をつないだキー(TF-100_A100_P110)。同じ親の下の同じ品番は、同じキーになります。 */
  trail: string;
  pos: string;
  replaces: string;
  supply: string;
  name: string;
};

const detail = ({ code, pos = '', supply = '社内' }: Line) => ({ pos, supply, replaces: REPLACES[code] ?? '', name: NAMES[code] ?? code });

export const toPlaces = (lines: readonly Line[], top = TOP): Place[] => {
  const places: Place[] = [];
  const go = (item: Line, above: Place | undefined, outline: string) => {
    const place: Place = {
      id: 1001 + places.length,
      parentId: above?.id ?? null,
      level: above ? above.level + 1 : 0,
      code: item.code,
      parent: above?.code ?? null,
      qty: item.qty,
      total: (above?.total ?? 1) * item.qty,
      outline,
      trail: above ? `${above.trail}_${item.code}` : item.code,
      ...detail(item),
    };
    places.push(place);
    lines.filter(({ parent }) => parent === item.code).forEach((child, index) => go(child, place, `${outline}.${index + 1}`));
  };
  go({ parent: '', code: top, qty: 1 }, undefined, '1');
  return places;
};

export type Nested = Omit<Place, 'parent' | 'id' | 'parentId'> & { parts: Nested[] };
export const toNested = (places: readonly Place[]): Nested[] => {
  const nodes = places.map((place) => ({ ...place, parts: [] as Nested[] }));
  for (const node of nodes) {
    nodes.find(({ id }) => id === node.parentId)?.parts.push(node);
  }
  return nodes.filter(({ parentId }) => parentId === null);
};

export type Master = ReturnType<typeof toMaster>[number];
/** 構成マスタの形(組立の中身は 1 回だけ)。 */
export const toMaster = (lines: readonly Line[]) => lines.map((item) => ({ parent: item.parent, code: item.code, qty: item.qty, ...detail(item) }));