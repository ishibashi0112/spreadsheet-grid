// 追加(1.20.0 / 行の検査 validateRow): 行の検査の読み方と、まとめて書く操作の行の検査の決まり(logic/rowEdit)を固定します。
import { describe, expect, it } from 'vitest';
import type { GridColumn } from '../model/gridTypes.unbound';
import {
  checkRowWrite,
  collectWrittenKeys,
  filterRowWritesByValidation,
  filterServerSideEditsByValidation,
  findNewRowValidationError,
  isSameRowValidation,
  readRowValidation,
  runRowValidation,
} from './rowEdit';

type Row = { id: number; name: string; qty: number; note?: string };
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 80 },
  { key: 'qty', title: '数量', width: 80 },
  { key: 'note', title: 'メモ', width: 80 },
];
// 名前は必須・数量は 0 以上・名前が「x」なら行の全体のエラー。
const validateRow = (row: Row) => {
  if (row.name === 'x') {
    return '名前に x は使えません';
  }
  return {
    name: row.name === '' ? '名前は必須です' : undefined,
    qty: row.qty < 0 ? '0 以上にしてください' : undefined,
  };
};

describe('readRowValidation', () => {
  it('文字の無い値は通った', () => {
    expect(readRowValidation(undefined)).toBeNull();
    expect(readRowValidation(null)).toBeNull();
    expect(readRowValidation('')).toBeNull();
    expect(readRowValidation({})).toBeNull();
    expect(readRowValidation({ name: undefined, qty: '' })).toBeNull();
    expect(readRowValidation(['a'])).toBeNull();
    expect(readRowValidation(3)).toBeNull();
  });

  it('文字は行の全体のエラー、オブジェクトは列ごとのエラー(文の無いキーは通った)', () => {
    expect(readRowValidation('だめ')).toEqual({ row: 'だめ', fields: new Map() });
    const read = readRowValidation({ name: '必須', qty: undefined, note: 1 });
    expect(read?.row).toBeNull();
    expect(Array.from(read?.fields ?? [])).toEqual([['name', '必須']]);
  });

  it('runRowValidation は validateRow が無ければ null', () => {
    expect(runRowValidation<Row>(undefined, { id: 1, name: '', qty: 0 })).toBeNull();
    expect(runRowValidation(validateRow, { id: 1, name: '', qty: 0 })?.fields.get('name')).toBe('名前は必須です');
  });

  it('isSameRowValidation は中身で比べる', () => {
    const a = readRowValidation({ name: '必須' });
    const b = readRowValidation({ name: '必須' });
    const c = readRowValidation({ name: '別' });
    expect(isSameRowValidation(a, b)).toBe(true);
    expect(isSameRowValidation(a, c)).toBe(false);
    expect(isSameRowValidation(null, null)).toBe(true);
    expect(isSameRowValidation(a, null)).toBe(false);
    expect(isSameRowValidation(readRowValidation('x'), readRowValidation('y'))).toBe(false);
  });
});

describe('checkRowWrite(書いて新しく出たエラーだけ拒む)', () => {
  const base: Row = { id: 1, name: 'a', qty: 1 };

  it('通る書き込みは null', () => {
    expect(checkRowWrite(validateRow, base, { ...base, qty: 5 }, columns)).toBeNull();
  });

  it('書いた列のエラーは拒む', () => {
    expect(checkRowWrite(validateRow, base, { ...base, qty: -1 }, columns)).toBe('0 以上にしてください');
  });

  it('前から出ていたほかの列のエラーは、関係のない列を書くのを止めない', () => {
    const broken: Row = { id: 1, name: '', qty: 1 };
    expect(checkRowWrite(validateRow, broken, { ...broken, note: 'メモ' }, columns)).toBeNull();
  });

  it('前から出ていた列のエラーでも、その列へ書いて通らなければ拒む', () => {
    const broken: Row = { id: 1, name: 'a', qty: -1 };
    expect(checkRowWrite(validateRow, broken, { ...broken, qty: -2 }, columns)).toBe('0 以上にしてください');
  });

  it('行の全体のエラーは新しく出たら拒む(前から同じ文なら拒まない)', () => {
    expect(checkRowWrite(validateRow, base, { ...base, name: 'x' }, columns)).toBe('名前に x は使えません');
    const whole: Row = { id: 1, name: 'x', qty: 1 };
    expect(checkRowWrite(validateRow, whole, { ...whole, note: 'メモ' }, columns)).toBeNull();
  });

  it('書く前の行が無い(足す行)ときは出たエラーはすべて新しい', () => {
    expect(checkRowWrite(validateRow, undefined, { id: 9, name: '', qty: 0 }, columns)).toBe('名前は必須です');
  });

  it('collectWrittenKeys と findNewRowValidationError', () => {
    expect(Array.from(collectWrittenKeys(base, { ...base, qty: 2, note: 'n' }, columns))).toEqual(['qty', 'note']);
    expect(findNewRowValidationError(null, null, new Set())).toBeNull();
    expect(findNewRowValidationError(readRowValidation({ name: 'A' }), readRowValidation({ name: 'A' }), new Set())).toBeNull();
    expect(findNewRowValidationError(readRowValidation({ name: 'A' }), readRowValidation({ name: 'A' }), new Set(['name']))).toBe('A');
  });
});

describe('filterRowWritesByValidation', () => {
  const prev: Row[] = [
    { id: 1, name: 'a', qty: 1 },
    { id: 2, name: 'b', qty: 2 },
    { id: 3, name: 'c', qty: 3 },
  ];

  it('通らない行は前の行へ戻し、数と最初の文を返す', () => {
    const next = [{ ...prev[0], qty: 10 } as Row, { ...prev[1], qty: -5 } as Row, { ...prev[2], name: '' } as Row];
    const result = filterRowWritesByValidation(prev, next, validateRow, columns);
    expect(result.rejected).toBe(2);
    expect(result.message).toBe('0 以上にしてください');
    expect(result.rows[0]).toBe(next[0]);
    expect(result.rows[1]).toBe(prev[1]);
    expect(result.rows[2]).toBe(prev[2]);
  });

  it('すべて通れば渡した配列のまま', () => {
    const next = [prev[0] as Row, { ...prev[1], qty: 9 } as Row, prev[2] as Row];
    const result = filterRowWritesByValidation(prev, next, validateRow, columns);
    expect(result.rows).toBe(next);
    expect(result.rejected).toBe(0);
  });

  it('末尾に足した行(貼り付け)の通らない行は外す', () => {
    const next = [...prev, { id: 4, name: '', qty: 1 }, { id: 5, name: 'e', qty: 1 }];
    const result = filterRowWritesByValidation(prev, next, validateRow, columns);
    expect(result.rejected).toBe(1);
    expect(result.rows.map((row) => row.id)).toEqual([1, 2, 3, 5]);
  });

  it('行が減った(消す操作)ときは見ない', () => {
    const next = [prev[0] as Row];
    expect(filterRowWritesByValidation(prev, next, validateRow, columns).rows).toBe(next);
  });
});

describe('filterServerSideEditsByValidation', () => {
  const rows: Row[] = [
    { id: 1, name: 'a', qty: 1 },
    { id: 2, name: 'b', qty: 2 },
  ];
  const qty = columns[1] as GridColumn<Row>;
  const name = columns[0] as GridColumn<Row>;

  it('行ごとに重ねて検査し、通らない行の変更を外す', () => {
    const edits = [
      { viewIndex: 0, column: qty, value: 5 },
      { viewIndex: 0, column: name, value: 'z' },
      { viewIndex: 1, column: qty, value: -1 },
    ];
    const result = filterServerSideEditsByValidation(edits, (i) => rows[i], validateRow, columns);
    expect(result.rejected).toBe(1);
    expect(result.message).toBe('0 以上にしてください');
    expect(result.edits).toEqual(edits.slice(0, 2));
  });

  it('すべて通れば渡した配列のまま', () => {
    const edits = [{ viewIndex: 1, column: qty, value: 3 }];
    expect(filterServerSideEditsByValidation(edits, (i) => rows[i], validateRow, columns).edits).toBe(edits);
  });
});