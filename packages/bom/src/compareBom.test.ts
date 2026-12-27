import { describe, expect, it } from 'vitest';
import { AFTER, BEFORE, toNested, toPlaces, TOP, type Place } from '../test-data/fan';
import { MASTER_AFTER, MASTER_BEFORE } from '../test-data/products';
import { bomOf, createRandom, readMaster } from '../test-data/read';
import { affectedProducts, compareBom, explode, readBom, type Bom, type BomComparison, type CompareBomOptions } from './index';

/** 違いのある行だけを「親/品番 種類 項目」の文字にします。 */
const differences = ({ rows }: BomComparison<never>): string[] =>
  rows
    .filter(({ kind, parentKey }) => kind === 'changed' || (kind !== 'same' && rows.find(({ key }) => key === parentKey)?.kind !== kind))
    .map(({ kind, before, after, changes }) => {
      const what = changes.map(({ field, before: old, after: now }) => `${field} ${String(old || '-')}>${String(now || '-')}`).join(', ');
      return `${(before ?? after)!.parent ?? ''}/${(before ?? after)!.code} ${kind}${what && ` ${what}`}`;
    });
const compare = <T,>(before: Bom<T>, after: Bom<T>, options?: CompareBomOptions<T>, top = 'F') => compareBom(explode(before, top), explode(after, top), options);
const diff = <T,>(...args: Parameters<typeof compare<T>>) => differences(compare(...args) as BomComparison<never>);

const FAN_DIFFERENCES = [
  'A100/A350 changed qty 2>3',
  'A350/P352 changed qty 2>3',
  'A100/S900 changed qty 6>4',
  'A300/P330 changed code P330>P331',
  'A200/P220 removed',
  'A400/P410 changed 支給 社内>支給',
  'A400/P430 changed qty 4>5',
  'A400/A450 added',
  'A350/P352 changed qty 2>3',
];

describe('比較', () => {
  const before = readMaster(MASTER_BEFORE);
  const after = readMaster(MASTER_AFTER);
  const fields = { 支給: 'supply' } as const;
  const result = compareBom(explode(before, TOP), explode(after, TOP), { fields });

  it('見本の卓上ファンの違い', () => {
    expect(differences(result as BomComparison<never>).sort()).toEqual([...FAN_DIFFERENCES].sort());
    expect(result.summary).toEqual({ same: 27, changed: 7, added: 1, removed: 1, distinct: 8, uncompared: 0 });
    expect(result.changedAssemblies.sort()).toEqual(['A100', 'A200', 'A300', 'A350', 'A400']);
    expect(result).toMatchObject({ tops: [TOP], skippedFields: [], truncated: false });
  });
  it('行は木の順で、親のキーと、下にある違いの数を持つ', () => {
    const keys = result.rows.map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const [index, { key, parentKey, level }] of result.rows.entries()) {
      expect(parentKey === null ? -1 : keys.indexOf(parentKey)).toBeLessThan(index);
      expect(level).toBe(key.split('/').length - 1);
    }
    expect(result.rows[0]).toMatchObject({ key: TOP, kind: 'same', changesBelow: 9 });
    expect(result.rows.find(({ key }) => key === `${TOP}/A400`)).toMatchObject({ kind: 'same', changesBelow: 4 });
  });
  it('同じものどうしなら違いは 0', () => {
    expect(compareBom(explode(before, TOP), explode(before, TOP), { fields, totalQty: true }).summary).toEqual({ same: 35, changed: 0, added: 0, removed: 0, distinct: 0, uncompared: 0 });
  });
  it('持ち方が違うデータどうしでも、同じ違いになる', () => {
    const common = { code: 'code', qty: 'qty', pos: 'pos', replaces: 'replaces' } as const;
    type Read = (rows: Place[]) => Bom<Pick<Place, 'supply'>>;
    const reads: Read[] = [
      (rows) => readBom(rows, { shape: 'id', id: 'id', parentId: 'parentId', ...common }),
      (rows) => readBom(rows, { shape: 'level', level: 'level', ...common }),
      (rows) => readBom(rows, { shape: 'path', path: 'outline', ...common }),
      (rows) => readBom(rows, { shape: 'path', path: 'trail', qty: 'qty', pos: 'pos', replaces: 'replaces' }),
      (rows) => readBom(toNested(rows), { shape: 'nested', children: 'parts', ...common }),
      (rows) => readBom(rows, { shape: 'parent', parent: 'parent', ...common }),
      (rows) => readBom(rows, { shape: 'level', level: 'level', ...common, qty: 'total', qtyPer: 'top' }),
      (rows) => {
        const sent = JSON.parse(JSON.stringify(explode(readBom(rows, { shape: 'level', level: 'level', ...common }), TOP).rows));
        return readBom<Pick<Place, 'supply'>>(sent, { shape: 'ready' });
      },
    ];
    for (const readBefore of reads) {
      for (const readAfter of reads) {
        const both = compareBom(explode(readBefore(toPlaces(BEFORE)), TOP), explode(readAfter(toPlaces(AFTER)), TOP), { fields });
        expect(differences(both as BomComparison<never>)).toEqual(differences(result as BomComparison<never>));
        expect(both.summary).toEqual(result.summary);
      }
    }
  });
  it('途中の組立だけでも比べられる', () => {
    const part = compareBom(explode(before, 'A400'), explode(after, 'A400'), { fields });
    expect(part.rows[0]).toMatchObject({ key: 'A400', level: 0, changesBelow: 4 });
    expect(part.tops).toEqual(['A400']);
  });
  it('影響する、ほかの製品', () => {
    const others = affectedProducts(before, result);
    expect(others.map(({ code, assemblies, data }) => [code, [...assemblies].sort(), data?.soldAt])).toEqual([
      ['CF-300', ['A300', 'A350'], '通販'],
      ['WF-200', ['A100', 'A300', 'A350'], '量販店、施設'],
    ]);
    // モジュールだけを比べたときは、それを使う製品がすべて出ます。
    expect(affectedProducts(before, compareBom(explode(before, 'A300'), explode(after, 'A300'))).map(({ code }) => code)).toEqual(['CF-300', 'TF-100', 'WF-200']);
    expect(affectedProducts(before, compareBom(explode(before, TOP), explode(before, TOP)))).toEqual([]);
  });
});

describe('同じ親の下の対の決め方', () => {
  it('同じ品番が何行もあれば、位置で対にする', () => {
    expect(diff(bomOf('F > C x2 @C1', 'F > C x1 @C5'), bomOf('F > C x1 @C5', 'F > C x2 @C1'))).toEqual([]);
    expect(diff(bomOf('F > C x2 @C1', 'F > C x1 @C5'), bomOf('F > C x3 @C5'))).toEqual(['F/C removed', 'F/C changed qty 1>3']);
  });
  it('位置が変わっただけなら、位置の違いになる', () => {
    expect(diff(bomOf('F > C @C1', 'F > D @D1'), bomOf('F > C @C9', 'F > D @D1'))).toEqual(['F/C changed pos C1>C9']);
  });
  it('並べ替えただけなら違いにしない', () => {
    expect(diff(bomOf('F > A', 'F > B', 'B > S'), bomOf('F > B', 'B > S', 'F > A'))).toEqual([]);
  });
  it('旧品番でつながる後継品は 1 行にし、中身も比べる', () => {
    const old = bomOf('F > A1', 'A1 > S x2');
    const now = bomOf('F > A2 ^A1', 'A2 > S x3');
    expect(diff(old, now)).toEqual(['F/A1 changed code A1>A2', 'A1/S changed qty 2>3']);
    // 前と後を入れ替えても、同じ所が対になります。
    expect(diff(now, old)).toEqual(['F/A2 changed code A2>A1', 'A2/S changed qty 3>2']);
    expect(diff(old, now, { successors: false })).toEqual(['F/A1 removed', 'F/A2 added']);
    // 後継品になった組立は別の品目なので、「中身の変わった組立」には入れません。
    expect(compare(old, now).changedAssemblies).toEqual(['F']);
  });
  it('後継品が何か所にもあれば、同じ位置のものを先に対にする', () => {
    const old = bomOf('F > P1 @左', 'F > P1 x2 @右');
    expect(diff(old, bomOf('F > P2 x2 @右 ^P1', 'F > P2 @左 ^P1'))).toEqual(['F/P1 changed code P1>P2', 'F/P1 changed code P1>P2']);
  });
  it('旧品番がまだ残っていれば、後継品は足した行になる', () => {
    expect(diff(bomOf('F > P1 x2'), bomOf('F > P1 x1', 'F > P2 x1 ^P1'))).toEqual(['F/P1 changed qty 2>1', 'F/P2 added']);
  });
  it('足した行は、後の並びの場所に入る', () => {
    const order = (from: Bom<object>, to: Bom<object>) => compare(from, to).rows.map(({ key }) => key.replace('F/', ''));
    expect(order(bomOf('F > A', 'F > B', 'F > C'), bomOf('F > N1', 'F > A', 'F > N2', 'F > N3', 'F > B', 'F > C', 'F > N4'))).toEqual(['F', 'N1', 'A', 'N2', 'N3', 'B', 'C', 'N4']);
    expect(order(bomOf('F > A', 'F > X', 'F > B'), bomOf('F > A', 'F > N', 'F > B'))).toEqual(['F', 'A', 'X', 'N', 'B']);
  });
});

describe('場所ごとの違い', () => {
  it('同じ組立が何か所にあっても、場所ごとに出し、種類の数は 1 つに数える', () => {
    const lines = ['F > A', 'F > B', 'A > M', 'B > M x2'];
    const result = compare(bomOf(...lines, 'M > S x4'), bomOf(...lines, 'M > S x5'));
    expect(result.rows.filter(({ kind }) => kind === 'changed').map(({ key }) => key)).toEqual(['F/A/M/S', 'F/B/M/S']);
    expect(result.summary).toMatchObject({ changed: 2, distinct: 1 });
    expect(result.changedAssemblies).toEqual(['M']);
  });
  it('展開済みの表で 1 か所だけ変わっていれば、その場所だけに出る', () => {
    const read = (qty: number) =>
      readBom([[0, 'F', 1], [1, 'A', 1], [2, 'M', 1], [3, 'S', 4], [1, 'B', 1], [2, 'M', 1], [3, 'S', qty]].map(([level, code, value]) => ({ level, code, qty: value })), {
        shape: 'level',
        level: 'level',
        code: 'code',
        qty: 'qty',
      });
    expect(compare(read(4), read(6)).rows.filter(({ kind }) => kind === 'changed').map(({ key }) => key)).toEqual(['F/B/M/S']);
  });
  it('足した組立・消した組立は、上の 1 行だけを数える', () => {
    const result = compare(bomOf('F > A', 'A > S'), bomOf('F > A', 'A > S', 'F > N', 'N > S', 'N > T'));
    expect(result.rows.filter(({ kind }) => kind === 'added').map(({ key, level }) => [key, level])).toEqual([['F/N', 1], ['F/N/S', 2], ['F/N/T', 2]]);
    expect(result.summary).toMatchObject({ added: 1, distinct: 1 });
  });
  it('累積数の違いは、頼んだときだけ出す', () => {
    const [old, now] = [bomOf('F > A', 'A > S x4'), bomOf('F > A x2', 'A > S x4')];
    expect(diff(old, now)).toEqual(['F/A changed qty 1>2']);
    const result = compare(old, now, { totalQty: true });
    expect(differences(result as BomComparison<never>)).toEqual(['F/A changed qty 1>2, totalQty 1>2', 'A/S changed totalQty 4>8']);
    // 伝わっただけの違いは、種類の数にも、中身の変わった組立にも入れません。
    expect(result.summary.distinct).toBe(1);
    expect(result.changedAssemblies).toEqual(['F']);
  });
  it('一番上の品番が違うものどうし(似た製品)も比べる', () => {
    const result = compareBom(explode(bomOf('F1 > A', 'F1 > B'), 'F1'), explode(bomOf('F2 > A', 'F2 > C'), 'F2'));
    expect(differences(result as BomComparison<never>)).toEqual(['/F1 changed code F1>F2', 'F1/B removed', 'F2/C added']);
    expect(result).toMatchObject({ tops: ['F1', 'F2'], changedAssemblies: [], summary: { distinct: 3 } });
  });
  it('片方が空なら、全部が足した行・消した行になる', () => {
    const bom = bomOf('F > A');
    expect(compareBom(explode(bom, 'F'), explode(bom, 'ZZZ')).summary).toMatchObject({ removed: 1, same: 0 });
    expect(compareBom(explode(bom, 'ZZZ'), explode(bom, 'F')).rows.map(({ kind }) => kind)).toEqual(['added', 'added']);
    expect(compareBom(explode(bom, 'ZZZ'), explode(bom, 'ZZZ')).rows).toEqual([]);
  });
});

describe('比べられない所を、違いにしない', () => {
  it('片方の表にしか無い項目は比べず、名前を返す', () => {
    const result = compare(bomOf('F > A', 'F > B'), bomOf('F > A @左', 'F > B @右'));
    expect(result).toMatchObject({ summary: { changed: 0 }, skippedFields: ['pos'] });
  });
  it('空の書き方・数と文字・日付の違いは、違いにしない', () => {
    const read = (values: unknown[]) => readBom(values.map((value, index) => ({ up: 'F', code: `P${index}`, value })), { shape: 'parent', parent: 'up', code: 'code' });
    const old = read(['', 12, new Date(0), ' 鉄 ', { a: 1 }, 'x']);
    const now = read([null, '12', '1970-01-01T00:00:00.000Z', '鉄', { a: 1 }, 'y']);
    expect(compare(old, now, { fields: { 値: 'value' } }).rows.flatMap(({ changes }) => changes)).toEqual([{ field: '値', before: 'x', after: 'y' }]);
  });
  it('前と後で列が違っても、読む所を分ければ比べられる', () => {
    const design = readBom([{ up: 'F', no: 'A', 材質: '鉄', 版: 1n }, { up: 'F', no: 'B', 材質: '銅', 版: 1n }], { shape: 'parent', parent: 'up', code: 'no' });
    const factory = readBom(
      [{ level: 0, item: 'F' }, { level: 1, item: 'A', spec: { material: '鉄', rev: 2n } }, { level: 1, item: 'B', spec: { material: '真鍮', rev: 1n } }],
      { shape: 'level', level: 'level', code: 'item' },
    );
    const result = compareBom(explode(design, 'F'), explode(factory, 'F'), {
      fields: {
        材質: { before: '材質', after: (row) => row.spec?.material },
        版: { before: '版', after: (row) => row.spec?.rev },
      },
    });
    expect(result.rows.map(({ changes }) => changes)).toEqual([
      [],
      [{ field: '版', before: 1n, after: 2n }],
      [{ field: '材質', before: '銅', after: '真鍮' }],
    ]);
    expect(result.summary.distinct).toBe(2);
  });
  it('中身を渡していない組立の下は比べず、そう知らせる', () => {
    const result = compare(bomOf('F > A', 'A > S'), bomOf('F > A+'));
    expect(result.summary).toEqual({ same: 2, changed: 0, added: 0, removed: 0, distinct: 0, uncompared: 1 });
    expect(result.rows[1]).toMatchObject({ key: 'F/A', kind: 'same', uncompared: true });
    const bom = bomOf('F > A', 'A > S');
    expect(compareBom(explode(bom, 'F', { depth: 1 }), explode(bom, 'F', { depth: 1 })).summary.uncompared).toBe(1);
  });
  it('輪になっていても止まる', () => {
    expect(diff(bomOf('F > A', 'A > B', 'B > A'), bomOf('F > A', 'A > B x2', 'B > A'))).toEqual(['A/B changed qty 1>2']);
  });
  it('行の数の上限で切れた一覧は、そう知らせる', () => {
    const bom = bomOf('F > A', 'F > B');
    expect(compareBom(explode(bom, 'F', { maxRows: 2 }), explode(bom, 'F')).truncated).toBe(true);
  });
});

describe('でたらめに直した構成で確かめる', () => {
  for (const seed of [11, 12, 13, 14, 15, 16]) {
    it(`種 ${seed}: 直した所だけが違いになり、前と後を入れ替えると向きが逆になる`, () => {
      const random = createRandom(seed);
      const old: string[] = [];
      const now: string[] = [];
      const want: string[] = [];
      for (let from = 0; from < 16; from += 1) {
        for (let to = from + 1; to < 16; to += 1) {
          if (random() < 0.2 || to === from + 1) {
            const qty = 1 + Math.floor(random() * 5);
            const dice = random();
            const line = `N${from} > N${to}`;
            old.push(`${line} x${qty}`);
            if (dice < 0.06) {
              want.push(`N${from}/N${to} changed qty ${qty}>${qty + 1}`);
              now.push(`${line} x${qty + 1}`);
            } else if (dice < 0.1 && to > from + 1) {
              want.push(`N${from}/N${to} removed`);
            } else {
              now.push(`${line} x${qty}`);
            }
          }
        }
      }
      now.push('N3 > NEW x2');
      want.push('N3/NEW added');
      const forward = compare(bomOf(...old), bomOf(...now), {}, 'N0');
      const found = [...new Set(differences(forward as BomComparison<never>))];
      expect(found.sort()).toEqual(want.sort());
      expect(forward.summary.distinct).toBe(want.length);
      const back = compare(bomOf(...now), bomOf(...old), {}, 'N0');
      const { added, removed, ...rest } = forward.summary;
      expect(back.summary).toEqual({ ...rest, added: removed, removed: added });
    });
  }
});