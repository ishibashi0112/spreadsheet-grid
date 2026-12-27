import { describe, expect, it } from 'vitest';
import { AFTER, BEFORE, toMaster, toNested, toPlaces, TOP, type Line } from '../test-data/fan';
import { BomReadError, describeBomIssue, explode, partTotals, readBom, type Bom, type ReadBomOptions } from './index';

type Row = Record<string, string | number | null>;
/** 「列 列 列」と「値 値 値」の並びから行を作ります。- は空です。 */
const table = (columns: string, ...rows: string[]): Row[] =>
  rows.map((row) => Object.fromEntries(row.split(' ').map((cell, index) => [columns.split(' ')[index]!, cell === '-' ? '' : cell])));
const outline = <T,>(bom: Bom<T>): string[] =>
  bom.products.flatMap(({ id }) => explode(bom, id).rows.map((row) => `${'  '.repeat(row.level)}${row.code} x${row.qty} =${row.totalQty}`));
const notices = <T,>(bom: Bom<T>): string[] => bom.notices.map(({ kind, count }) => `${kind} ${count}`);
const errorOf = (read: () => unknown): BomReadError => {
  try {
    read();
  } catch (error) {
    expect(error).toBeInstanceOf(BomReadError);
    return error as BomReadError;
  }
  throw new Error('エラーになりませんでした');
};
const kindOf = (read: () => unknown) => errorOf(read).issues.map(({ kind }) => kind);

const FIELDS = { code: 'code', qty: 'qty', pos: 'pos', replaces: 'replaces' } as const;
const SHAPES: Record<string, (lines: readonly Line[]) => Bom<object>> = {
  '親子(構成マスタ)': (lines) => readBom(toMaster(lines), { shape: 'parent', parent: 'parent', ...FIELDS }),
  '展開済みの一覧に親の品番': (lines) => readBom(toPlaces(lines), { shape: 'parent', parent: 'parent', ...FIELDS }),
  '行の ID': (lines) => readBom(toPlaces(lines), { shape: 'id', id: 'id', parentId: 'parentId', ...FIELDS }),
  深さ: (lines) => readBom(toPlaces(lines), { shape: 'level', level: 'level', ...FIELDS }),
  '点つきの深さ': (lines) => readBom(toPlaces(lines), { shape: 'level', level: (row) => `${'.'.repeat(row.level)}${row.level}`, ...FIELDS }),
  階層番号: (lines) => readBom(toPlaces(lines), { shape: 'path', path: 'outline', ...FIELDS }),
  '品番をつないだキー': (lines) => readBom(toPlaces(lines), { shape: 'path', path: 'trail', qty: 'qty', pos: 'pos', replaces: 'replaces' }),
  階層ごとの列: (lines) =>
    readBom(toPlaces(lines), { shape: 'columns', columns: [0, 1, 2, 3].map((n) => (row) => (row.level === n ? row.code : '')), qty: 'qty', pos: 'pos', replaces: 'replaces' }),
  '階層ごとの列(上の階層も書いてある)': (lines) =>
    readBom(toPlaces(lines), { shape: 'columns', columns: [0, 1, 2, 3].map((n) => (row) => row.trail.split('_')[n]), qty: 'qty', pos: 'pos', replaces: 'replaces' }),
  入れ子: (lines) => readBom(toNested(toPlaces(lines)), { shape: 'nested', children: 'parts', ...FIELDS }),
  '累積数だけの深さの表': (lines) => readBom(toPlaces(lines), { shape: 'level', level: 'level', ...FIELDS, qty: 'total', qtyPer: 'top' }),
  '決まった形': (lines) => readBom(explode(readBom(toMaster(lines), { shape: 'parent', parent: 'parent', ...FIELDS }), TOP).rows, { shape: 'ready' }),
};

describe('どの持ち方から読んでも、同じ展開になる', () => {
  // 行の中身(data)と品目の id は、持ち方によって違うので比べません。
  const strip = (bom: Bom<object>) => explode(bom, TOP).rows.map((row) => ({ ...row, data: undefined, id: undefined }));
  for (const [name, read] of Object.entries(SHAPES)) {
    it(name, () => {
      for (const lines of [BEFORE, AFTER]) {
        const want = strip(SHAPES['親子(構成マスタ)']!(lines));
        const bom = read(lines);
        expect(strip(bom)).toEqual(want);
        expect(bom.products.map(({ code }) => code)).toEqual([TOP]);
        expect(notices(bom)).toEqual(name === '展開済みの一覧に親の品番' ? ['read-as-exploded 1'] : []);
      }
    });
  }

  it('行の ID なら、行の並びがばらばらでもよい', () => {
    const bom = readBom(toPlaces(BEFORE).reverse(), { shape: 'id', id: 'id', parentId: 'parentId', ...FIELDS });
    // 同じ親の下の同じ品番(P530 が 2 行)は、先に出た方のキーが短いので、キーは比べません。
    const places = (from: Bom<object>) => strip(from).map(({ parentKey, code, pos, level, qty, totalQty }) => [parentKey, code, pos, level, qty, totalQty].join(' ')).sort();
    expect(places(bom)).toHaveLength(35);
    expect(places(bom)).toEqual(places(SHAPES['深さ']!(BEFORE)));
  });

  it('同じ組立は、何か所に出ても 1 つの品目になる', () => {
    for (const read of Object.values(SHAPES)) {
      const bom = read(BEFORE);
      expect(bom.items.size).toBe(27);
      expect(bom.items.get('A350')!.usedIn.map(({ parent, qty }) => `${parent.code} ${qty}`).sort()).toEqual(['A100 2', 'A400 1']);
    }
  });
});

describe('同じ品番が何か所にも出る構成', () => {
  // 製品 F の中に、ヘッド H が 2 つ(中にモーター M が 3 つとねじ S)と、台 B(中にモーター M が 1 つとねじ S)。
  const LEVELS = ['0 F 1', '1 H 2', '2 M 3', '3 S 4', '2 S 1', '1 B 1', '2 M 1', '3 S 4', '2 S 5'];
  const WANT = ['F x1 =1', '  H x2 =2', '    M x3 =6', '      S x4 =24', '    S x1 =2', '  B x1 =1', '    M x1 =1', '      S x4 =4', '    S x5 =5'];
  const parent: ReadBomOptions<Row> = { shape: 'parent', parent: 'up', code: 'code', qty: 'qty' };
  const TABLES: [string, Row[], ReadBomOptions<Row>][] = [
    ['構成マスタ', table('up code qty', 'F H 2', 'F B 1', 'H M 3', 'H S 1', 'B M 1', 'B S 5', 'M S 4'), parent],
    ['構成マスタ(並びがばらばら)', table('up code qty', 'M S 4', 'F H 2', 'B M 1', 'H M 3', 'F B 1', 'B S 5', 'H S 1'), parent],
    ['展開済みの一覧', table('up code qty', '- F 1', 'F H 2', 'H M 3', 'M S 4', 'H S 1', 'F B 1', 'B M 1', 'M S 4', 'B S 5'), parent],
    ['展開済みの一覧(製品の行なし)', table('up code qty', 'F H 2', 'H M 3', 'M S 4', 'H S 1', 'F B 1', 'B M 1', 'M S 4', 'B S 5'), parent],
    ['深さ', table('level code qty', ...LEVELS), { shape: 'level', level: 'level', code: 'code', qty: 'qty' }],
    [
      '階層キー',
      table('key qty', 'F 1', 'F_H 2', 'F_H_M 3', 'F_H_M_S 4', 'F_H_S 1', 'F_B 1', 'F_B_M 1', 'F_B_M_S 4', 'F_B_S 5'),
      { shape: 'path', path: 'key', qty: 'qty' },
    ],
    [
      '階層ごとの列',
      table('L1 L2 L3 L4 qty', 'F - - - 1', '- H - - 2', '- - M - 3', '- - - S 4', '- - S - 1', '- B - - 1', '- - M - 1', '- - - S 4', '- - S - 5'),
      { shape: 'columns', columns: ['L1', 'L2', 'L3', 'L4'], qty: 'qty' },
    ],
  ];
  for (const [name, rows, options] of TABLES) {
    it(name, () => {
      const bom = readBom(rows, options);
      expect(bom.products.flatMap(({ id }) => outline({ ...bom, products: [bom.items.get(id)!] }))).toHaveLength(9);
      const lines = outline(bom);
      expect(name.includes('ばらばら') ? [...lines].sort() : lines).toEqual(name.includes('ばらばら') ? [...WANT].sort() : WANT);
      expect(partTotals(bom, 'F').rows.map(({ code, totalQty, places }) => `${code}=${totalQty} (${places})`)).toEqual(['S=35 (4)']);
    });
  }

  it('同じ組立の下に、同じ組立が 2 つあってもよい', () => {
    const want = ['F x1 =1', '  M x1 =1', '    S x4 =4', '  M x1 =1', '    S x4 =4'];
    const path = { shape: 'path', path: 'key', qty: 'qty', pos: 'pos' } as const;
    expect(outline(readBom(table('key pos qty', 'F - 1', 'F_M 左 1', 'F_M_S - 4', 'F_M 右 1', 'F_M_S - 4'), path))).toEqual(want);
    const master = { ...parent, pos: 'pos' } as ReadBomOptions<Row>;
    expect(outline(readBom(table('up code pos qty', 'F M 左 1', 'F M 右 1', 'M S - 4'), master))).toEqual(want);
    expect(outline(readBom(table('up code pos qty', 'F M 左 1', 'M S - 4', 'F M 右 1', 'M S - 4'), master))).toEqual(want);
  });

  it('並びから決めきれない表は知らせる', () => {
    expect(notices(readBom(table('up code qty', 'B M 1', 'F H 2', 'F B 1', 'H M 3', 'M S 4', 'M S 4'), parent))).toEqual(['line-repeated 1']);
    const keys = table('key pos qty', 'F - 1', 'F_M 左 1', 'F_M 右 1', 'F_M_S - 4', 'F_M_S - 4');
    expect(notices(readBom(keys, { shape: 'path', path: 'key', qty: 'qty', pos: 'pos' }))).toEqual(['path-ambiguous 1']);
  });

  it('使う所ごとに中身が違う展開済みの一覧は、違う品目として読む', () => {
    const rows = table('up code qty', '- F 1', 'F H 1', 'H M 1', 'M S 4', 'F B 1', 'B M 1', 'M S 6');
    const auto = readBom(rows, parent);
    expect(notices(auto)).toEqual(['maybe-exploded 1']);
    expect(auto.items.get('M')!.lines).toHaveLength(2);
    const listed = readBom(rows, { ...parent, exploded: true } as ReadBomOptions<Row>);
    expect(notices(listed)).toEqual([]);
    expect(outline(listed)).toEqual(['F x1 =1', '  H x1 =1', '    M x1 =1', '      S x4 =4', '  B x1 =1', '    M x1 =1', '      S x6 =6']);
    expect(listed.byCode.get('M')!.map(({ lines }) => lines[0]!.qty)).toEqual([4, 6]);
    expect(readBom(rows, { ...parent, exploded: false } as ReadBomOptions<Row>).notices).toEqual([]);
    expect(kindOf(() => readBom(table('up code qty', '- F 1', 'H M 1', 'F H 1'), { ...parent, exploded: true } as ReadBomOptions<Row>))).toEqual(['exploded-order']);
  });
});

describe('階層キーのいろいろな書き方', () => {
  const read = (rows: Row[], options: Partial<ReadBomOptions<Row>> = {}) => {
    const bom = readBom(rows, { shape: 'path', path: 'key', code: 'code', qty: 'qty', ...options } as ReadBomOptions<Row>);
    return [...outline(bom).map((line) => line.replace(/ =.*/, '')), ...notices(bom)];
  };
  it('番号をつないだキーと、別の列の品番', () => {
    const rows = table('key code qty', '111 FAN 1', '111_222 HEAD 1', '111_222_333 MOTOR 2', '111_222_333_444 SCREW 4', '111_555 BASE 1');
    const want = ['FAN x1', '  HEAD x1', '    MOTOR x2', '      SCREW x4', '  BASE x1'];
    expect(read(rows)).toEqual(want);
    const order = [4, 2, 0, 3, 1].map((index) => rows[index]!);
    expect(read(order).sort()).toEqual([...want].sort());
  });
  it('品番をつないだキーだけなら、一番後ろを品番にする', () => {
    const codeless = { code: undefined };
    expect(read(table('key qty', '111 1', '111_222 1', '111_222_333 2', '111_555 1', '111_555_333 6'), codeless)).toEqual(['111 x1', '  222 x1', '    333 x2', '  555 x1', '    333 x6']);
    expect(read(table('key qty', 'P-1 1', 'P-1_A-100 1', 'P-1_A-100_S-3 4'), codeless)).toEqual(['P-1 x1', '  A-100 x1', '    S-3 x4']);
    expect(read(table('key qty', '/FAN 1', '/FAN/HEAD/ 1', 'FAN/HEAD/S 4'), codeless)).toEqual(['FAN x1', '  HEAD x1', '    S x4']);
  });
  it('行の無い階層は、キーが品番ならキーから補い、番号なら上へ付けて知らせる', () => {
    expect(read(table('key code qty', '111_222_333 333 4', '111_222_335 335 1', '111_555 555 6'))).toEqual([
      '111 x1',
      '  222 x1',
      '    333 x4',
      '    335 x1',
      '  555 x6',
      'path-filled 2',
    ]);
    expect(read(table('key code qty', '1 FAN 1', '1.1.1 SCREW 4'))).toEqual(['FAN x1', '  SCREW x4', 'path-parent-missing 1']);
    expect(read(table('key code qty', '111 FAN 1', '111_222_333 SCREW 4'))).toEqual(['FAN x1', '  SCREW x4', 'path-parent-missing 1']);
  });
  it('親のキーと、自分の品番', () => {
    const want = ['111 x1', '  222 x1', '    333 x2', '      444 x4', '  555 x1'];
    const rows = table('key code qty', '- 111 1', '111 222 1', '111_222 333 2', '111_222_333 444 4', '111 555 1');
    expect(read(rows, { pathOf: 'parent' })).toEqual(want);
    expect(read(rows.slice(1), { pathOf: 'parent' })).toEqual([...want, 'path-filled 1']);
    expect(kindOf(() => read(rows, { pathOf: 'parent', code: undefined }))).toEqual(['path-without-code']);
  });
  it('桁の数で区切るキー', () => {
    const rows = table('key code qty', '001 FAN 1', '001002 HEAD 1', '001002003 MOTOR 2', '001005 BASE 1');
    const want = ['FAN x1', '  HEAD x1', '    MOTOR x2', '  BASE x1'];
    expect(read(rows)).toEqual(want);
    expect(read(rows, { separator: 3 })).toEqual(want);
    expect(read(table('key code qty', '001 A 1', '001_001 B 1', '001_002 C 2', '001_002_001 D 2'))).toEqual(['A x1', '  B x1', '  C x2', '    D x2']);
  });
  it('区切りを渡せば、どんな文字でも読む', () => {
    const rows = [{ key: 'A : B : C', qty: 2 }, { key: 'A', qty: 1 }, { key: 'A: B', qty: 1 }];
    expect(read(rows, { separator: ':', code: undefined })).toEqual(['A x1', '  B x1', '    C x2']);
    expect(read([{ key: 'A', qty: 1 }, { key: 'A B', qty: 3 }], { separator: ' ', code: undefined })).toEqual(['A x1', '  B x3']);
  });
  it('決められないときは、読まずに止める', () => {
    expect(kindOf(() => read(table('key qty', '1 1', '1.1 1', '1.1.1 2'), { code: undefined }))).toEqual(['path-without-code']);
    expect(kindOf(() => read(table('key code qty', '001002 A 1', '001003 B 1')))).toEqual(['separator-unknown']);
  });
  it('1 行だけ・空の表でも読む', () => {
    expect(read(table('key code qty', '111 FAN 1'))).toEqual(['FAN x1']);
    expect(read([])).toEqual([]);
  });
});

describe('途中の装置・モジュールだけのデータ', () => {
  const want = (bom: Bom<object>) => explode(bom, 'A400').rows.map(({ key, qty, totalQty }) => `${key} ${qty} ${totalQty}`);
  const all = readBom(toPlaces(BEFORE), { shape: 'level', level: 'level', ...FIELDS });
  const start = toPlaces(BEFORE).findIndex(({ code }) => code === 'A400');
  const part = toPlaces(BEFORE).filter(({ trail }) => /_A400(_|$)/.test(trail));
  it('階層 1 から始まる行・途中の親の ID・決まった形のどれでも、そのモジュールを 0 段目として読む', () => {
    expect(start).toBeGreaterThan(0);
    const expected = want(all);
    expect(expected).toHaveLength(15);
    expect(want(readBom(part, { shape: 'level', level: 'level', ...FIELDS }))).toEqual(expected);
    const byId = readBom(part, { shape: 'id', id: 'id', parentId: 'parentId', ...FIELDS });
    expect(want(byId)).toEqual(expected);
    expect(notices(byId)).toEqual(['parent-row-missing 1']);
    const ready = readBom(explode(all, TOP).rows.filter(({ key }) => /\/A400(\/|$)/.test(key)), { shape: 'ready' });
    expect(want(ready)).toEqual(expected);
    expect(ready.products.map(({ code }) => code)).toEqual(['A400']);
    expect(notices(ready)).toEqual(['starts-below 1']);
  });
  it('中身を渡していない組立は、印を付けると部品と区別できる', () => {
    const rows = [
      { parent: '', code: 'F', qty: 1 },
      { parent: 'F', code: 'H', qty: 2, more: true },
      { parent: 'F', code: 'S', qty: 4 },
    ];
    const bom = readBom(rows, { shape: 'parent', parent: 'parent', code: 'code', qty: 'qty', hasMore: 'more' });
    expect(explode(bom, 'F').rows.map(({ code, hasMore }) => [code, hasMore])).toEqual([['F', false], ['H', true], ['S', false]]);
    expect(partTotals(bom, 'F').rows.map(({ code, isAssembly, hasMore }) => [code, isAssembly, hasMore])).toEqual([['H', true, true], ['S', false, false]]);
  });
});

describe('読んだ行は、そのまま返る', () => {
  it('同じ組立でも、場所ごとの行を失わない', () => {
    const rows = toPlaces(BEFORE);
    const bom = readBom(rows, { shape: 'id', id: 'id', parentId: 'parentId', ...FIELDS });
    expect(explode(bom, TOP).rows.map(({ data }) => data?.id)).toEqual(rows.map(({ id }) => id));
  });
  it('製品の行は品目の情報になり、無ければ undefined', () => {
    const rows = [{ up: null, code: 'F', name: 'ファン' }, { up: 'F', code: 'S', name: 'ねじ' }];
    expect(readBom(rows, { shape: 'parent', parent: 'up', code: 'code' }).items.get('F')!.data?.name).toBe('ファン');
    expect(readBom(rows.slice(1), { shape: 'parent', parent: 'up', code: 'code' }).items.get('F')!.data).toBeUndefined();
  });
  it('製品がほかの製品の中に入っていてもよい', () => {
    const rows = [{ up: '', code: 'F' }, { up: '', code: 'H' }, { up: 'F', code: 'H' }, { up: 'H', code: 'S' }];
    expect(readBom(rows, { shape: 'parent', parent: 'up', code: 'code' }).products.map(({ code }) => code)).toEqual(['F', 'H']);
  });
});

describe('値の読み方', () => {
  const read = (qty: unknown) => readBom([{ up: 'F', code: 'S', qty }], { shape: 'parent', parent: 'up', code: 'code', qty: 'qty' });
  it('員数', () => {
    const values = { '0.250': 0.25, '1,200': 1200, '4 個': 4, '１２': 12, '.5': 0.5, '1.5e3': 1500, '-1': -1 };
    for (const [text, want] of Object.entries(values)) {
      expect([text, read(text).items.get('S')!.usedIn[0]!.qty]).toEqual([text, want]);
    }
    expect(read(3n).items.get('S')!.usedIn[0]!.qty).toBe(3);
    expect(notices(read(''))).toEqual(['qty-empty 1']);
    for (const text of ['適量', '0,5', '1/2', '1.2.3', true]) {
      expect([text, notices(read(text))]).toEqual([text, ['qty-unreadable 1']]);
    }
  });
  it('深さは、数字のかたまりが 1 つのときだけ読む', () => {
    const level = (...levels: unknown[]) =>
      outline(readBom(levels.map((value, index) => ({ value, code: 'ABCD'[index]! })), { shape: 'level', level: 'value', code: 'code' })).map((line) => line.replace(/ x.*/, ''));
    expect(level(0, 1, 2, 1)).toEqual(['A', '  B', '    C', '  D']);
    expect(level('1', '.2', '..3', '.2')).toEqual(['A', '  B', '    C', '  D']);
    expect(level('レベル1', 'レベル２')).toEqual(['A', '  B']);
    for (const bad of ['1.2', '', 'x', -1, 1.5]) {
      expect(kindOf(() => level(0, bad))).toEqual(['level-unreadable']);
    }
  });
  it('累積数が割り切れない表は知らせる', () => {
    const rows = table('level code total', '0 F 1', '1 H 2', '2 S 3');
    expect(notices(readBom(rows, { shape: 'level', level: 'level', code: 'code', qty: 'total', qtyPer: 'top' }))).toEqual(['qty-uneven 1']);
  });
  it('親の ID が 0 の行は一番上に置き、輪になった行は外す', () => {
    const rows = table('id up code', '1 0 F', '2 1 S', '3 4 X', '4 3 Y', '4 1 Z');
    const bom = readBom(rows, { shape: 'id', id: 'id', parentId: 'up', code: 'code' });
    expect(outline(bom)).toEqual(['F x1 =1', '  S x1 =1', '  Z x1 =1']);
    expect(notices(bom)).toEqual(['id-duplicate 1', 'loop-removed 2']);
    expect(bom.notices[1]!.rows).toEqual([2, 3]);
  });
  it('下の方の空の行は読み飛ばし、品番だけが空の行は知らせる', () => {
    const rows = table('level code', '0 F', '1 -', '- -');
    expect(notices(readBom(rows, { shape: 'level', level: 'level', code: 'code' }))).toEqual(['code-empty 1']);
    expect(notices(readBom(table('up code', 'F S', 'F -', '- -'), { shape: 'parent', parent: 'up', code: 'code' }))).toEqual(['code-empty 1']);
  });
});

describe('読めないデータは、どこが違うかを知らせて止める', () => {
  it('行の配列でない', () => {
    expect(kindOf(() => readBom({ rows: [] } as unknown as object[], { shape: 'ready' } as never))).toEqual(['not-rows']);
    expect(kindOf(() => readBom([{ code: 'A' }, null] as unknown as { code: string }[], { shape: 'level', level: 'code', code: 'code' }))).toEqual(['not-a-row']);
  });
  it('列の名前の書き間違い', () => {
    const rows: Row[] = [{ 親品番: 'F', 品番: 'S', 員数: 1 }];
    const error = errorOf(() => readBom(rows, { shape: 'parent', parent: '親品番', code: '子品番' }));
    expect(error.message).toBe(
      'code に書いた「子品番」という列が、どの行にもありません。ある列: 親品番, 品番, 員数\nNo row has the column "子品番" given as code. Columns found: 親品番, 品番, 員数',
    );
    expect(kindOf(() => readBom(rows, { shape: 'parent', parent: '親品番', code: '品番', qty: '数' }))).toEqual(['field-missing']);
    expect(kindOf(() => readBom(rows, { shape: 'columns', columns: ['L1', 'L2'] }))).toEqual(['field-missing']);
  });
  it('品番がオブジェクト', () => {
    const rows = [{ up: 'F', part: { code: 'S' } }];
    expect(describeBomIssue(errorOf(() => readBom(rows, { shape: 'parent', parent: 'up', code: 'part' })).issues[0]!)).toContain('1 行目: code(part) の値がオブジェクト');
    expect(readBom(rows, { shape: 'parent', parent: 'up', code: (row) => row.part.code }).items.has('S')).toBe(true);
  });
  it('行番号を階層として読んだ・入れ子が輪になっている', () => {
    const rows = Array.from({ length: 1200 }, (_, index) => ({ no: index, code: `P${index}` }));
    expect(kindOf(() => readBom(rows, { shape: 'level', level: 'no', code: 'code' }))).toEqual(['too-deep']);
    const loop: { code: string; parts: unknown[] } = { code: 'F', parts: [] };
    loop.parts.push(loop);
    expect(kindOf(() => readBom([loop], { shape: 'nested', children: 'parts', code: 'code' }))).toEqual(['too-deep']);
  });
  it('入れ子の子が配列でない・子の列の名前が違う', () => {
    expect(kindOf(() => readBom([{ code: 'F', parts: 'S' }], { shape: 'nested', children: 'parts', code: 'code' }))).toEqual(['children-not-array']);
    const rows: Row[] = [{ code: 'F' }];
    expect(notices(readBom(rows, { shape: 'nested', children: 'parts', code: 'code' }))).toEqual(['children-missing 1']);
  });
});