// @vitest-environment jsdom
// 本体のセルの要素を探す部品(行のキー / 行の番号 と列のキー)のテストです。
import { describe, expect, it } from 'vitest';
import { findBodyCellElement, findBodyCellElementAt } from './bodyCellElement';

const build = (): HTMLElement => {
  const root = document.createElement('div');
  root.innerHTML = [
    // グループ行は行のキーを持たない(1.19.0 の実アプリの点検 MR3-01)。
    '<div class="ssg-body-row" data-row-index="0"><div class="ssg-body-cell" data-ssg-col-key="name" id="group"></div></div>',
    '<div class="ssg-body-row" data-row-index="1" data-row-key="a"><div class="ssg-body-cell" data-ssg-col-key="name" id="a"></div></div>',
    // 展開行のカードの中の表は見ない。
    '<div data-ssg-detail><div class="ssg-body-row" data-row-index="2" data-row-key="b"><div class="ssg-body-cell" data-ssg-col-key="name" id="inner"></div></div></div>',
  ].join('');
  return root;
};

describe('bodyCellElement', () => {
  it('行のキーで探す(グループ行と展開行のカードの中は当たらない)', () => {
    const root = build();
    expect(findBodyCellElement(root, 'a', 'name')?.id).toBe('a');
    expect(findBodyCellElement(root, 'b', 'name')).toBeNull();
  });

  it('行の番号で探す(行のキーの無いグループ行も当たる)', () => {
    const root = build();
    expect(findBodyCellElementAt(root, 0, 'name')?.id).toBe('group');
    expect(findBodyCellElementAt(root, 1, 'name')?.id).toBe('a');
    expect(findBodyCellElementAt(root, 2, 'name')).toBeNull();
    expect(findBodyCellElementAt(root, 0, 'other')).toBeNull();
  });
});