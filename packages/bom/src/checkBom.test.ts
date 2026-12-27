import { describe, expect, it } from 'vitest';
import { MASTER_AFTER, MASTER_BEFORE } from '../test-data/products';
import { bomOf, readMaster } from '../test-data/read';
import { checkBom, describeBomIssue, readBom, type Bom } from './index';

const texts = (bom: Bom<object>) => checkBom(bom).map((issue) => describeBomIssue(issue));

describe('点検', () => {
  it('見本のデータには何も無い', () => {
    expect(checkBom(readMaster(MASTER_BEFORE))).toEqual([]);
    expect(checkBom(readMaster(MASTER_AFTER))).toEqual([]);
  });
  it('混ぜた間違いを見つける', () => {
    const row = (parent: string, code: string, qty: number) => ({ ...MASTER_BEFORE[4]!, parent, code, qty });
    const bom = readMaster([...MASTER_BEFORE, row('A110', 'P-120', 1), row('A300', 'A100', 1), row('A410', 'S900', 2), row('A210', 'P213', 0)]);
    expect(checkBom(bom).map(({ kind, codes, count }) => [kind, codes, count])).toEqual([
      ['loop', ['A100', 'A300', 'A100'], 2],
      ['spelling', ['P120', 'P-120'], 2],
      ['qty-not-positive', ['A210', 'P213'], 1],
      ['duplicate', ['A410', 'S900'], 2],
    ]);
    expect(texts(bom)).toMatchInlineSnapshot(`
      [
        "親子が輪になっています: A100 の下に A300 の下に A100",
        "書き方だけが違う品番があります: 「P120」と「P-120」",
        "員数が 0 です: A210 の中の P213",
        "同じ組立に同じ品番が 2 行あり、位置でも見分けられません: A410 の中の S900",
      ]
    `);
  });
  it('自分の中に自分が入っている', () => {
    expect(checkBom(bomOf('F > A', 'A > A')).map(({ kind, codes }) => [kind, codes])).toEqual([['loop', ['A', 'A']]]);
  });
  it('書き方だけが違う品番(全角・小文字・ハイフン)', () => {
    expect(checkBom(bomOf('F > AB-10', 'F > ab10', 'F > ＡＢ－１０', 'F > AB-11'))[0]).toMatchObject({ kind: 'spelling', codes: ['AB-10', 'ab10', 'ＡＢ－１０'] });
  });
  it('位置が違えば、同じ品番が 2 行あってもよい', () => {
    expect(checkBom(bomOf('F > C @左', 'F > C @右'))).toEqual([]);
  });
  it('同じ品番なのに、所によって中身が違う', () => {
    const read = (more: boolean) =>
      readBom(
        [[0, 'X'], [1, 'A'], [2, 'B'], [1, 'Y'], [2, 'A']].map(([level, code], index) => ({ level, code, more: more && index === 4 })),
        { shape: 'level', level: 'level', code: 'code', hasMore: 'more' },
      );
    expect(checkBom(read(false)).map(({ kind, codes, count }) => [kind, codes, count])).toEqual([['variants', ['A'], 2]]);
    // 中身を渡していないと分かっている組立は、違うとは言えません。
    expect(checkBom(read(true))).toEqual([]);
  });
});