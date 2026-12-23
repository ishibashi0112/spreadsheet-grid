import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GridColumn } from '../model/gridTypes.unbound';
import { blocksObjectOverwrite } from './objectValueGuard';
import { decideCellWrite, decideCommitWrite } from './validation';

type Person = { id: number; name: string };
type Row = { id: number; owner: unknown };
const tanaka: Person = { id: 1, name: '田中' };
const row: Row = { id: 1, owner: tanaka };
const column = (extra: Partial<GridColumn<Row>> = {}): GridColumn<Row> => ({ key: 'owner', title: '担当', width: 100, ...extra });

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
});

describe('オブジェクトの値の守り(2.7.0)', () => {
  it('文字・数・真偽での上書きを止め、オブジェクトと空は通す', () => {
    for (const value of ['佐藤', 5, false, ' ']) {
      expect(blocksObjectOverwrite(column(), row, value)).toBe(true);
    }
    for (const value of [{ id: 2, name: '佐藤' }, [], '', null, undefined]) {
      expect(blocksObjectOverwrite(column(), row, value)).toBe(false);
    }
  });

  it('今の値がオブジェクトでない・Date のセルは止めない。配列は止める', () => {
    for (const owner of ['田中', null, undefined, 3, new Date(0)]) {
      expect(blocksObjectOverwrite(column(), { id: 1, owner }, '佐藤')).toBe(false);
    }
    expect(blocksObjectOverwrite(column(), { id: 1, owner: ['a'] }, 'b')).toBe(true);
  });

  it('複数選択の列は区切りの文字でも値を持てるので止めない', () => {
    const multi = column({ editor: { type: 'select', multiple: true, options: [{ value: 'a', label: 'A' }] } });
    expect(blocksObjectOverwrite(multi, { id: 1, owner: ['a'] }, 'a')).toBe(false);
  });

  it('setValue は書いた後の値で見る', () => {
    const converts = column({ setValue: (r, v) => ({ ...r, owner: typeof v === 'string' ? { id: 9, name: v } : v }) });
    const plain = column({ setValue: (r, v) => ({ ...r, owner: v }) });
    expect(blocksObjectOverwrite(converts, row, '佐藤')).toBe(false);
    expect(blocksObjectOverwrite(plain, row, '佐藤')).toBe(true);
  });

  it('parseClipboardValue が文字を文字のまま返す列は止めず、オブジェクトを作る列へ生の文字を写すのは止める', () => {
    expect(blocksObjectOverwrite(column({ parseClipboardValue: (text) => text }), row, '佐藤')).toBe(false);
    expect(blocksObjectOverwrite(column({ parseClipboardValue: (text) => ({ id: 9, name: text }) }), row, '佐藤')).toBe(true);
    expect(blocksObjectOverwrite(column({ parseClipboardValue: () => null }), row, '佐藤')).toBe(true);
  });

  it('decideCellWrite は文言を付けて断り、利用側のコードが決めた値は通す', () => {
    expect(decideCellWrite(column(), row, '佐藤')).toEqual({ action: 'reject', message: '文字では書き換えられません' });
    expect(decideCellWrite(column(), row, '佐藤', undefined, true)).toEqual({ action: 'write' });
    expect(decideCommitWrite(column({ editor: { type: 'custom', render: () => null } }), row, '佐藤')).toEqual({ action: 'write' });
    expect(decideCommitWrite(column(), row, '佐藤').action).toBe('reject');
  });

  it('開発時の知らせは列ごとに 1 回', () => {
    const once = column({ key: 'once', getValue: (r) => r.owner });
    blocksObjectOverwrite(once, row, 'a');
    blocksObjectOverwrite(once, row, 'b');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain('`once`');
  });
});