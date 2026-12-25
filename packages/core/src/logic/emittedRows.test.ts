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
    ledger.note(a, 'a', true);
    ledger.note(b, 'b', true);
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

  it('同じ配列を 2 回渡したら(元に戻す)、後の処理では古い方、同じ処理の中では新しい方を採る', async () => {
    const a = [row(1, 'a')];
    const b = [row(1, 'b')];
    const late = createEmittedRowsLedger<Row, string>();
    late.follow([row(1)]);
    late.note(a, 'a');
    late.note(b, 'b');
    late.note(a, '戻した a');
    await afterTask();
    expect(late.follow(a)).toEqual({ kind: 'adopted', data: 'a' });
    expect(late.follow(b)).toEqual({ kind: 'adopted', data: 'b' });
    expect(late.follow(a)).toEqual({ kind: 'adopted', data: '戻した a' });
    const sync = createEmittedRowsLedger<Row, string>();
    sync.follow([row(1)]);
    sync.note(a, 'a');
    sync.note(b, 'b');
    sync.note(a, '戻した a');
    expect(sync.follow(a)).toEqual({ kind: 'adopted', data: '戻した a' });
    expect(sync.entries()).toEqual([]);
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

  it('遅れて入れる親と読むのは人の操作の書き込みだけで、すべて写して入れる親もその場で入れる親と読む', async () => {
    const ledger = createEmittedRowsLedger<Row>();
    const second = row(2);
    ledger.follow([row(1), second]);
    const a = [row(1, 'a'), second];
    ledger.note(a, null);
    await afterTask();
    expect(ledger.follow(a).kind).toBe('adopted');
    expect(ledger.isLate()).toBeUndefined();
    const b = [row(1, 'b'), second];
    ledger.note(b, null, true);
    expect(ledger.follow(b.map((item) => ({ ...item }))).kind).toBe('external');
    expect(ledger.isLate()).toBe(false);
    // その場で入れる親が入れなかったもの(断った変更)は、3 つまで残す。
    for (let index = 0; index < 6; index += 1) {
      ledger.note([row(1, index), row(2)], null, true);
      await afterTask();
    }
    expect(ledger.entries()).toHaveLength(4);
  });
});