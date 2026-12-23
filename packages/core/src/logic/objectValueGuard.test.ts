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

  it('setValue の無い列は、getValue が名前を返していても行の下のオブジェクトを守る', () => {
    expect(blocksObjectOverwrite(column({ getValue: (r) => (r.owner as Person).name }), row, '佐藤')).toBe(true);
    expect(blocksObjectOverwrite(column({ key: 'ownerName', getValue: (r) => (r.owner as Person).name }), row, '佐藤')).toBe(false);
  });

  it('自分の文字の形を持つクラスの値(Decimal / Dayjs など)は止めない。toString の無いクラスとプロトタイプの無いオブジェクトは守る', () => {
    class Decimal {
      toString() {
        return '1.5';
      }
    }
    class Plain {
      id = 1;
    }
    expect(blocksObjectOverwrite(column(), { id: 1, owner: new Decimal() }, 12)).toBe(false);
    expect(blocksObjectOverwrite(column(), { id: 1, owner: new Plain() }, 'x')).toBe(true);
    expect(blocksObjectOverwrite(column(), { id: 1, owner: Object.assign(Object.create(null), tanaka) }, 'x')).toBe(true);
  });

  it('オブジェクトをコピーした [object Object] は、空のセルにも書かない', () => {
    expect(blocksObjectOverwrite(column(), { id: 1, owner: null }, String(tanaka))).toBe(true);
  });

  it('利用側の validate(reject)を先に見る: メッセージを保ち、setValue の例外で止まらない', () => {
    const strict = column({
      setValue: (r, v) => {
        if (v !== '田中') throw new Error('unknown');
        return r;
      },
      validate: ({ value }) => value === '田中' || '未登録',
      validationMode: 'reject',
    });
    expect(decideCellWrite(strict, row, '佐藤')).toEqual({ action: 'reject', message: '未登録' });
  });

  it('decideCellWrite は文言を付けて断り、利用側のコードが決めた値は通す', () => {
    expect(decideCellWrite(column(), row, '佐藤')).toEqual({ action: 'reject', message: '文字では書き換えられません' });
    expect(decideCellWrite(column(), row, '佐藤', undefined, true)).toEqual({ action: 'write' });
    expect(decideCommitWrite(column({ editor: { type: 'custom', render: () => null } }), row, '佐藤')).toEqual({ action: 'write' });
    expect(decideCommitWrite(column(), row, '佐藤').action).toBe('reject');
  });

  it('開発時の知らせは列ごとに 1 回', () => {
    const once = column({ key: 'once', getValue: (r) => r.owner, setValue: (r, v) => ({ ...r, owner: v }) });
    blocksObjectOverwrite(once, row, 'a');
    blocksObjectOverwrite(once, row, 'b');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain('`once`');
  });
});