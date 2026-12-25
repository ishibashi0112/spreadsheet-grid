// @vitest-environment jsdom
// 追加(2.10.0): 埋めたあとのボタンを、横に見えている所へ寄せる(右端の列が切れて見えている表で、表の外に出て押せなかった)。
import { afterEach, describe, expect, it } from 'vitest';

import { keepFillOptionsChipInView } from './fillOptionsChip';

const setup = (chipLeft: number, { rightPaneLeft, inRightPane = false }: { rightPaneLeft?: number; inRightPane?: boolean } = {}) => {
  document.body.innerHTML = `
    <div class="ssg-scroll-container">
      <div class="center"><button></button></div>
      ${rightPaneLeft === undefined ? '' : '<div class="right"><div class="ssg-header-row" data-pane="right"></div></div>'}
    </div>`;
  const scroller = document.querySelector<HTMLElement>('.ssg-scroll-container')!;
  Object.defineProperties(scroller, {
    clientWidth: { value: 300 },
    clientHeight: { value: 200 },
    offsetWidth: { value: 300 },
    offsetHeight: { value: 200 },
  });
  scroller.getBoundingClientRect = () => new DOMRect(10, 0, 300, 200);
  const chip = document.querySelector('button')!;
  const right = document.querySelector<HTMLElement>('.right');
  if (right && rightPaneLeft !== undefined) {
    right.getBoundingClientRect = () => new DOMRect(rightPaneLeft, 0, 310 - rightPaneLeft, 200);
    if (inRightPane) {
      right.append(chip);
    }
  }
  chip.getBoundingClientRect = () => new DOMRect(chipLeft, 50, 36, 22);
  return chip;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('keepFillOptionsChipInView', () => {
  it('見えている所に収まっていれば動かさない', () => {
    const chip = setup(200);
    keepFillOptionsChipInView(chip);
    expect(chip.style.translate).toBe('');
  });

  it('表の右の外に出る分だけ左へ寄せる(4px 空ける)', () => {
    const chip = setup(400);
    keepFillOptionsChipInView(chip);
    // 右端 436 → 310 - 4 = 306
    expect(chip.style.translate).toBe('-130px');
  });

  it('右に固定した列の下に出るときも、その左へ寄せる', () => {
    const chip = setup(230, { rightPaneLeft: 250 });
    keepFillOptionsChipInView(chip);
    expect(chip.style.translate).toBe('-20px');
  });

  it('固定した列の中のボタンは、表の右端までで見る', () => {
    const chip = setup(262, { rightPaneLeft: 250, inRightPane: true });
    keepFillOptionsChipInView(chip);
    expect(chip.style.translate).toBe('');
  });

  it('要素が無い・表の中に無いときは何もしない', () => {
    keepFillOptionsChipInView(null);
    const loose = document.createElement('button');
    keepFillOptionsChipInView(loose);
    expect(loose.style.translate).toBeFalsy();
  });
});