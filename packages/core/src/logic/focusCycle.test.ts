// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { resolveFocusWrapTarget } from './focusCycle';

const setup = () => {
  const container = document.createElement('div');
  container.innerHTML = `
    <input id="a" />
    <button id="skip" tabindex="-1">x</button>
    <button id="disabled" disabled>x</button>
    <label><input id="b" type="checkbox" /> b</label>
    <button id="c">c</button>
  `;
  document.body.appendChild(container);
  const get = (id: string) => container.querySelector<HTMLElement>(`#${id}`)!;
  return { container, get };
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('resolveFocusWrapTarget(AP-32)', () => {
  it('最後の要素で Tab なら先頭へ、先頭で Shift+Tab なら最後へ', () => {
    const { container, get } = setup();
    expect(resolveFocusWrapTarget(container, get('c'), false)).toBe(get('a'));
    expect(resolveFocusWrapTarget(container, get('a'), true)).toBe(get('c'));
  });

  it('途中の要素ではブラウザの既定の移動に任せる(null)', () => {
    const { container, get } = setup();
    expect(resolveFocusWrapTarget(container, get('a'), false)).toBeNull();
    expect(resolveFocusWrapTarget(container, get('b'), true)).toBeNull();
    expect(resolveFocusWrapTarget(container, get('c'), true)).toBeNull();
  });

  it('tabindex="-1" の要素にあるときは文書の順で決める', () => {
    const { container, get } = setup();
    expect(resolveFocusWrapTarget(container, get('skip'), false)).toBeNull();
    expect(resolveFocusWrapTarget(container, get('skip'), true)).toBeNull();
    const tail = document.createElement('button');
    tail.tabIndex = -1;
    container.appendChild(tail);
    expect(resolveFocusWrapTarget(container, tail, false)).toBe(get('a'));
  });

  it('外の要素や null のときは何もしない', () => {
    const { container } = setup();
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    expect(resolveFocusWrapTarget(container, outside, false)).toBeNull();
    expect(resolveFocusWrapTarget(container, null, false)).toBeNull();
  });
});

describe('resolveFocusWrapTarget: 描いた中身の部品(2.5.0)', () => {
  const mount = (html: string) => {
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    return { container, get: (id: string) => container.querySelector<HTMLElement>(`#${id}`)! };
  };

  it('ラジオの組は、選んである 1 つだけで止まる', () => {
    const { container, get } = mount(`
      <input type="radio" name="r" id="r1" /><input type="radio" name="r" id="r2" checked /><input type="radio" name="r" id="r3" />
    `);
    expect(resolveFocusWrapTarget(container, get('r2'), false)).toBe(get('r2'));
    expect(resolveFocusWrapTarget(container, get('r2'), true)).toBe(get('r2'));
  });

  it('選んでいないラジオの組は、フォーカスのあるものを止まる所と見る', () => {
    const { container, get } = mount(`
      <input type="radio" name="r" id="r1" /><input type="radio" name="r" id="r2" /><button id="b">b</button>
    `);
    expect(resolveFocusWrapTarget(container, get('r2'), true)).toBe(get('b'));
    expect(resolveFocusWrapTarget(container, get('r2'), false)).toBeNull();
    expect(resolveFocusWrapTarget(container, get('b'), false)).toBe(get('r1'));
  });

  it('name の無いラジオと別の form のラジオは別々に止まる', () => {
    const { container, get } = mount(`
      <input type="radio" id="n1" /><form><input type="radio" name="r" id="r1" checked /></form>
      <form><input type="radio" name="r" id="r2" checked /></form>
    `);
    expect(resolveFocusWrapTarget(container, get('r2'), false)).toBe(get('n1'));
    expect(resolveFocusWrapTarget(container, get('r1'), false)).toBeNull();
  });

  it('contenteditable でも回る', () => {
    const { container, get } = mount('<button id="a">a</button><div id="e" contenteditable="true"></div>');
    expect(resolveFocusWrapTarget(container, get('e'), false)).toBe(get('a'));
  });
});