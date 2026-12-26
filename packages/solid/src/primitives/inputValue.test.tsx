// createSettledInputValue(2.10.0): 候補(option)と値が同じ描き直しで替わる select が、いつも値どおりの候補を選んでいることを確かめます。
//   描く途中で書くと、まだ入っていない候補の値は選べず、ブラウザが先頭を選んだままになります。
import { cleanup, render } from '@solidjs/testing-library';
import { createSignal, flush, For } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';
import { createSettledInputValue } from './inputValue';

afterEach(cleanup);

const setup = (initial: string, candidates: readonly string[]) => {
  const [value, setValue] = createSignal(initial);
  const [options, setOptions] = createSignal(candidates);
  const { container } = render(() => (
    <select ref={createSettledInputValue<HTMLSelectElement>(value, options)}>
      <For each={options()}>{(option) => <option value={option}>{option}</option>}</For>
    </select>
  ));
  flush();
  return { select: container.querySelector('select')!, setValue, setOptions };
};

describe('createSettledInputValue', () => {
  it('最初から値どおりの候補を選ぶ', () => {
    expect(setup('c', ['a', 'b', 'c']).select.value).toBe('c');
  });

  it('候補と値が一緒に替わっても、新しい値の候補を選ぶ', () => {
    const { select, setValue, setOptions } = setup('b', ['a', 'b']);
    setOptions(['x', 'y', 'z']);
    setValue('z');
    flush();
    expect(select.value).toBe('z');
  });

  it('値がそのままで候補だけが作り直されても、選んだ候補のまま', () => {
    const { select, setOptions } = setup('b', ['a', 'b']);
    setOptions(['x', 'y']);
    flush();
    setOptions(['a', 'c', 'b']);
    flush();
    expect(select.value).toBe('b');
  });

  it('人が選んだ値を親が採らなければ、次に値か候補が替わるときに書き直す', () => {
    const { select, setValue } = setup('a', ['a', 'b', 'c']);
    select.value = 'b';
    setValue('c');
    flush();
    expect(select.value).toBe('c');
  });
});