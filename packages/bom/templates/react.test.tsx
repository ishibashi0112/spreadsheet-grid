// @vitest-environment jsdom
// 写して使うテンプレートが、計算の部分と表につながって動くことを確かめます。数え方そのものは src のテストの担当です。
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { readBom } from '@ishibashi0112/spreadsheet-grid-bom';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing';
import { BomExplosion } from './react/BomExplosion';
import { BomWhereUsed } from './react/BomWhereUsed';
import { MASTER_BEFORE } from '../test-data/products';
import { readMaster } from '../test-data/read';

let restore: () => void;
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => restore());
afterEach(cleanup);

const bom = readMaster(MASTER_BEFORE);
const cell = (key: string, column: string) => document.querySelector(`.ssg-body-row[data-row-key="${key}"] [data-ssg-col-key="${column}"]`)?.textContent;
const count = () => document.querySelectorAll('.ssg-body-row:has([data-ssg-col-key="name"])').length;
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

it('正展開: 階層・員数・累積数・支給を出し、台数を掛ける', () => {
  render(<BomExplosion bom={bom} code="A110" onOpenWhereUsed={() => {}} />);
  const row = 'A110/A350/P352';
  expect(['level', 'qty', 'totalQty', 'supply'].map((column) => cell(row, column))).toEqual(['2', '2', '4', '社内']);
  fireEvent.change(screen.getByLabelText('台数'), { target: { value: '20' } });
  expect(['qty', 'totalQty'].map((column) => cell(row, column))).toEqual(['2', '80']);
  expect(screen.getByText('累積数(20 台分)')).toBeTruthy();
});

it('正展開: 台数の欄は打つ途中で空にでき、離れると 1 に戻る', () => {
  render(<BomExplosion bom={bom} code="A110" onOpenWhereUsed={() => {}} />);
  const units = screen.getByLabelText<HTMLInputElement>('台数');
  fireEvent.change(units, { target: { value: '' } });
  expect(units.value).toBe('');
  expect(cell('A110/A350/P352', 'totalQty')).toBe('4');
  fireEvent.blur(units);
  expect(units.value).toBe('1');
});

it('正展開: 段数を絞ると、下に続きがある組立に印が付く', () => {
  render(<BomExplosion bom={bom} code="TF-100" onOpenWhereUsed={() => {}} />);
  fireEvent.change(screen.getByLabelText('段数'), { target: { value: '1' } });
  expect(cell('TF-100/A100', 'name')).toContain('続きあり');
  expect(cell('TF-100/A100/A110', 'code')).toBeUndefined();
});

it('正展開: 部品ごとの合計は 1 品番 1 行で、使われている所から逆展開へ移れる', () => {
  const onOpenWhereUsed = vi.fn();
  render(<BomExplosion bom={bom} code="TF-100" onOpenWhereUsed={onOpenWhereUsed} />);
  press('部品ごとの合計');
  const link = screen.getByRole('button', { name: 'P330 が使われている所を見る' });
  expect(link.textContent).toBe('3 製品');
  fireEvent.click(link);
  expect(onOpenWhereUsed).toHaveBeenCalledExactlyOnceWith('P330');
});

it('正展開: 途中の組立からも始められ、無い品番はそう書く', () => {
  const { rerender } = render(<BomExplosion bom={bom} code="A110" onOpenWhereUsed={() => {}} />);
  expect(['level', 'totalQty'].map((column) => cell('A110', column))).toEqual(['0', '1']);
  rerender(<BomExplosion bom={bom} code="NONE" onOpenWhereUsed={() => {}} />);
  expect(screen.getByText('NONE は、読み込んだデータにありません')).toBeTruthy();
});

it('正展開: 親子が輪になっていれば、行と上の知らせの両方で分かる', () => {
  const lines = [{ parent: 'FAN', code: 'HEAD' }, { parent: 'HEAD', code: 'MOTOR' }, { parent: 'MOTOR', code: 'HEAD' }];
  const loop = readBom(lines.map((line) => ({ ...line, name: '' })), { shape: 'parent', parent: 'parent', code: 'code' });
  render(<BomExplosion bom={loop} code="FAN" onOpenWhereUsed={() => {}} />);
  expect(screen.getByText(/合計が足りません/)).toBeTruthy();
  expect(screen.getByText('親子が輪になっています')).toBeTruthy();
});

it('逆展開: 探す品目を一番上に、製品までたどる。3 つのたどり方を切り替える', () => {
  const onOpenExplosion = vi.fn();
  render(<BomWhereUsed bom={bom} code="P330" onOpenExplosion={onOpenExplosion} />);
  expect(cell('P330', 'kind')).toBe('探す品目');
  expect(screen.getByText(/3 製品で使っています/)).toBeTruthy();
  expect(count()).toBe(7);

  press('すぐ上の親だけ');
  expect([...document.querySelectorAll('[data-ssg-col-key="level"].ssg-body-cell')].every((item) => Number(item.textContent) <= 1)).toBe(true);

  press('製品だけ');
  expect(count()).toBe(3);
  fireEvent.click(screen.getByRole('button', { name: 'CF-300 の構成を開く' }));
  expect(onOpenExplosion).toHaveBeenCalledExactlyOnceWith('CF-300');
});

it('CSV は、いま見ている方の表を保存する', async () => {
  const saved: string[] = [];
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved.push(this.download);
  });
  URL.createObjectURL = () => 'blob:test';
  URL.revokeObjectURL = () => {};
  render(<BomExplosion bom={bom} code="TF-100" onOpenWhereUsed={() => {}} />);
  await act(async () => press('CSV で保存'));
  press('部品ごとの合計');
  await act(async () => press('CSV で保存'));
  expect(saved).toEqual(['TF-100-正展開.csv', 'TF-100-部品合計.csv']);
  click.mockRestore();
});