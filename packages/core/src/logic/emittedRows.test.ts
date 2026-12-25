import { describe, expect, it } from 'vitest';
import { createEmittedRowsLedger, isAdoptedRows } from './emittedRows';

type Row = { id: number; v: unknown };
const row = (id: number, v: unknown = id): Row => ({ id, v });
const afterTask = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('isAdoptedRows', () => {
  const from = [row(1), row(2), row(3)];
  const emitted = [from[0] as Row, row(2, { at: new Date(5), tags: ['x'] }), from[2] as Row];

  it('同じ配列か、変わっていない行が前の参照のまま、変わった行が同じ中身なら採ったもの', () => {
    expect(isAdoptedRows(emitted, emitted, null)).toBe(true);
    expect(isAdoptedRows([...emitted], emitted, from)).toBe(true);
    const shared = [from[0] as Row, row(2, { at: new Date(5), tags: ['x'] }), from[2] as Row];
    expect(isAdoptedRows(shared, emitted, from)).toBe(true);
  });

  it('中身が違う・行の数が違う・変わっていない行まで新しいなら外からの行', () => {
    expect(isAdoptedRows([from[0] as Row, row(2, 'z'), from[2] as Row], emitted, from)).toBe(false);
    expect(isAdoptedRows(emitted.slice(0, 2), emitted, from)).toBe(false);
    expect(isAdoptedRows(emitted.map((item) => ({ ...item })), emitted, from)).toBe(false);
    expect(isAdoptedRows([...emitted], emitted, null)).toBe(false);
  });
});

describe('createEmittedRowsLedger', () => {
  it('続けて渡した rows が 1 つずつ描かれても、どれも自分の変更で、後の控えは残る', async () => {
    const ledger = createEmittedRowsLedger<Row, string>();
    const base = [row(1)];
    const a = [row(1, 'a')];
    const b = [row(1, 'b')];
    expect(ledger.follow(base).kind).toBe('external');
    ledger.note(a, 'a');
    ledger.note(b, 'b');
    await afterTask();
    expect(ledger.follow(base).kind).toBe('unchanged');
    expect(ledger.follow(a)).toEqual({ kind: 'adopted', data: 'a' });
    expect(ledger.isLate()).toBe(true);
    expect(ledger.last()?.rows).toBe(b);
    expect(ledger.follow(b)).toEqual({ kind: 'adopted', data: 'b' });
    expect(ledger.last()).toBeUndefined();
  });

  it('途中を飛ばして描いたら、それより前の控えも外れる。外からの行ならすべて外れる', async () => {
    const ledger = createEmittedRowsLedger<Row>();
    ledger.follow([row(1)]);
    const a = [row(1, 'a')];
    const b = [row(1, 'b')];
    ledger.note(a, null);
    ledger.note(b, null);
    expect(ledger.follow(b).kind).toBe('adopted');
    expect(ledger.entries()).toEqual([]);
    ledger.note(a, null);
    expect(ledger.follow([row(9)]).kind).toBe('external');
    expect(ledger.entries()).toEqual([]);
  });

  it('同じ処理の中で前の rows へ戻ったら、採ったことを取り消す(Solid 版の楽観の行)', async () => {
    const ledger = createEmittedRowsLedger<Row, string>();
    const base = [row(1)];
    const a = [row(1, 'a')];
    ledger.follow(base);
    ledger.note(a, 'a');
    expect(ledger.follow(a).kind).toBe('adopted');
    expect(ledger.follow(base).kind).toBe('reverted');
    expect(ledger.last()?.rows).toBe(a);
    await afterTask();
    expect(ledger.follow(a)).toEqual({ kind: 'adopted', data: 'a' });
    // 後の処理で前の rows へ戻ったら、外からの差し替え。
    expect(ledger.follow(base).kind).toBe('external');
  });
});