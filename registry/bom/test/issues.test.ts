import { describe, expect, it } from 'vitest';
import * as english from '../en/calc/issues';
import { BomReadError, explode, readBom, type BomIssueKind, type BomRowInput } from '../ja/calc';
import * as japanese from '../ja/calc/issues';
import { bomOf } from './data/read';

describe('知らせる文', () => {
  it('どの種類にも日本語と英語の文があり、値が無くても壊れない', () => {
    for (const kind of Object.keys(japanese.TEXTS) as BomIssueKind[]) {
      const issue = { kind, count: 2, rows: [0, 3], codes: ['A', 'B'], values: [1, 2] };
      const [ja, en] = [japanese.describeBomIssue(issue), english.describeBomIssue(issue)];
      expect(ja, kind).toMatch(/[ぁ-ん]/);
      expect(en, kind).not.toMatch(/[ぁ-んァ-ヶ一-龠。、]/);
      const empty = { kind, count: 1, rows: [], codes: [], values: [] };
      for (const text of [ja, en, japanese.describeBomIssue(empty), english.describeBomIssue(empty)]) {
        expect(text, kind).not.toMatch(/undefined|NaN|null|\[object/);
      }
    }
  });
});

describe('決まった形(ready)の検査', () => {
  const ROWS: BomRowInput<never>[] = explode(bomOf('F > H x2', 'H > M x3', 'M > S x4', 'H > S', 'F > B', 'B > M'), 'F').rows.map(({ level, code, parent, qty }) => ({ level, code, parent, qty }));
  const read = (rows: unknown) => readBom(rows as BomRowInput<never>[], { shape: 'ready' });
  const change = (index: number, patch: object) => ROWS.map((row, at) => (at === index ? { ...row, ...patch } : row));
  const messageOf = (rows: unknown): string => {
    try {
      read(rows);
    } catch (error) {
      return (error as BomReadError).message.split('\n')[0]!;
    }
    return '';
  };
  it('行の数を確かめる', () => expect(ROWS).toHaveLength(8));
  it('文字で届いた数も読み、累積数を計算し直す', () => {
    const bom = read(ROWS.map((row) => ({ ...row, level: String(row.level), qty: `${row.qty}.00`, parent: row.parent ?? '' })));
    expect(explode(bom, 'F').rows.map(({ totalQty }) => totalQty)).toEqual([1, 2, 6, 24, 2, 1, 1, 4]);
    expect(bom.notices).toEqual([]);
  });
  it('形が違えば、どの行の何が違うかを知らせて止める', () => {
    expect(messageOf(change(3, { level: 5 }))).toContain('4 行目: 階層が 2 から 5 へ');
    expect(messageOf(change(4, { code: '' }))).toContain('5 行目: 品番');
    expect(messageOf(change(4, { qty: '四' }))).toContain('5 行目: 員数');
    expect(messageOf(change(4, { parent: undefined }))).toContain('5 行目: 親の品番(parent)がありません');
    expect(messageOf([...ROWS].sort((a, b) => a.level - b.level))).toContain('4 行目: 親は「H」とありますが、並びの順では「B」の下');
    expect(messageOf(ROWS.slice(1))).toContain('最初の行の下に入らない');
  });
  it('間違いは 5 つまでまとめて出す', () => {
    const error = (() => {
      try {
        return read(ROWS.map((row) => ({ ...row, code: '' })));
      } catch (caught) {
        return caught as BomReadError;
      }
    })() as BomReadError;
    expect(error.issues).toHaveLength(5);
    expect(error.name).toBe('BomReadError');
  });
  it('累積数が合わなければ知らせて、計算した方を使う', () => {
    const bom = read(change(3, { totalQty: 99 }));
    expect(bom.notices).toMatchObject([{ kind: 'total-mismatch', count: 1, rows: [3] }]);
    expect(explode(bom, 'F').rows[3]!.totalQty).toBe(24);
  });
  it('何台分かで計算した行も、1 台分に直して読む', () => {
    const sent = explode(bomOf('F > H x2', 'H > M x3'), 'F', { units: 50 }).rows;
    const bom = readBom(sent, { shape: 'ready' });
    expect(bom.notices).toEqual([]);
    expect(explode(bom, 'F').rows.map(({ totalQty }) => totalQty)).toEqual([1, 2, 6]);
  });
  it('「組立・組立・中身・中身」の順で届いたら知らせる', () => {
    const row = (level: number, code: string, parent: string | null) => ({ level, code, parent, qty: 1 });
    const kinds = (rows: unknown) => read(rows).notices.map(({ kind }) => kind);
    expect(kinds([row(0, 'F', null), row(1, 'M', 'F'), row(1, 'M', 'F'), row(2, 'S', 'M'), row(2, 'S', 'M')])).toEqual(['contents-order']);
    expect(kinds([row(0, 'F', null), row(1, 'M', 'F'), row(2, 'S', 'M'), row(1, 'M', 'F'), row(2, 'S', 'M')])).toEqual([]);
  });
});