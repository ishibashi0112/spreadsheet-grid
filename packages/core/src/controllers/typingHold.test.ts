// 打鍵の止め(controllers/typingHold)の検証。
import { describe, expect, it } from 'vitest';
import { classifyTypingKey, createTypingHold, TYPING_IDLE_MS } from './typingHold';

const a = { rowKey: 1, columnKey: 'name' };
const b = { rowKey: 2, columnKey: 'name' };

describe('createTypingHold', () => {
  it('手が止まるまで受けない。止まった後は同じセルなら受け、別のセルなら選び直すまで受けない', () => {
    let now = 0;
    const hold = createTypingHold(() => now);
    expect(hold.check('text', a)).toBeNull();
    hold.begin('loading', a);
    now = TYPING_IDLE_MS - 1;
    expect(hold.check('text', a)).toBe('loading');
    now += TYPING_IDLE_MS - 1;
    expect(hold.check('erase', a)).toBe('loading');
    now += TYPING_IDLE_MS;
    expect(hold.check('text', b)).toBe('loading');
    now += TYPING_IDLE_MS;
    expect(hold.check('text', a)).toBeNull();
    expect(hold.check('text', b)).toBeNull();
  });

  it('手が止まった後の Enter / Tab はいつでも受けて解く。押し続けても数え直さない', () => {
    let now = 0;
    const hold = createTypingHold(() => now);
    hold.begin('moved', a);
    for (now = 100; now < TYPING_IDLE_MS; now += 100) {
      expect(hold.check('leave', b)).toBe('moved');
    }
    expect(hold.check('leave', b)).toBeNull();
    expect(hold.check('text', b)).toBeNull();
  });

  it('release ですぐ受ける。行の分からないセルは手が止まれば受ける', () => {
    let now = 0;
    const hold = createTypingHold(() => now);
    hold.begin('moved', a);
    hold.release();
    expect(hold.check('text', b)).toBeNull();
    hold.begin('loading', null);
    expect(hold.check('text', b)).toBe('loading');
    now = TYPING_IDLE_MS;
    expect(hold.check('text', b)).toBeNull();
  });
});

describe('classifyTypingKey', () => {
  it.each([
    ['a', 'text'],
    [' ', 'text'],
    ['Enter', 'leave'],
    ['Tab', 'leave'],
    ['Delete', 'erase'],
    ['Backspace', 'erase'],
    ['ArrowDown', null],
    ['F2', null],
    ['Process', null],
  ])('%s → %s', (key, kind) => {
    expect(classifyTypingKey({ key, ctrlKey: false, metaKey: false, altKey: false })).toBe(kind);
  });
  it('修飾キーつき(コピーなど)は止めない', () => {
    expect(classifyTypingKey({ key: 'c', ctrlKey: true, metaKey: false, altKey: false })).toBeNull();
  });
});