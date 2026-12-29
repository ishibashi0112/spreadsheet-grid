// @vitest-environment jsdom
// 写して使うテンプレートが、計算の部分と表につながって動くことを確かめます。数え方そのものは src のテストの担当です。
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { readBom } from '@ishibashi0112/spreadsheet-grid-bom';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing';
import { BomCompare } from './react/BomCompare';
import { BomExplosion } from './react/BomExplosion';
import { BomWhereUsed } from './react/BomWhereUsed';
import { MASTER_AFTER, MASTER_BEFORE } from '../test-data/products';
import { readMaster } from '../test-data/read';

let restore: () => void;
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => restore());
afterEach(cleanup);

const bom = readMaster(MASTER_BEFORE);
const before = { bom, code: 'TF-100' };
const after = { bom: readMaster(MASTER_AFTER), code: 'TF-100' };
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

const rowOf = (key: string) => document.querySelector(`.ssg-body-row[data-row-key="${key}"]:has([data-ssg-col-key="difference"])`);
const place = () => document.querySelector('.bom-move output')?.textContent;

const classOf = (key: string, column: string) => rowOf(key)?.querySelector(`[data-ssg-col-key="${column}"]`)?.className ?? '';

it('比較: 項目ごとに前と後を隣に出し、違いのある行とそこまでの親だけを出す', () => {
  render(<BomCompare before={before} after={after} onOpenExplosion={() => {}} />);
  expect(screen.getByText('違い 9 か所').parentElement?.textContent).toBe('違い 9 か所(変更 7、追加 1、削除 1)。同じ組立の中の同じ違いをまとめると 8 種類です。');
  const lead = 'TF-100/A100/A350/P352';
  expect(['qty.before', 'qty.after', 'totalQty.before', 'totalQty.after', 'difference'].map((column) => cell(lead, column))).toEqual(['2', '3', '4', '9', '員数']);
  expect(cell('TF-100/A100/P110', 'difference')).toBeUndefined(); // 変わっていない行は出さない

  press('全部');
  expect(cell('TF-100/A100/P110', 'difference')).toBe('');
});

it('比較: 違う所だけに色を付け、累積数だけの違いには付けない', () => {
  render(<BomCompare before={before} after={after} onOpenExplosion={() => {}} />);
  const lead = 'TF-100/A100/A350/P352';
  expect(classOf(lead, 'qty.before')).toContain('bom-was');
  expect(classOf(lead, 'qty.after')).toContain('bom-is');
  expect(classOf(lead, 'totalQty.after')).toContain('bom-soft');
});

it('比較: 品番が替わった行は前と後の両方を、消した行と足した行は片側だけを出す', () => {
  render(<BomCompare before={before} after={after} onOpenExplosion={() => {}} />);
  const code = (key: string) => document.querySelector(`.ssg-body-row[data-row-key="${key}"] [data-ssg-col-key="code"]`);
  const bearing = 'TF-100/A100/A300/P330';
  expect([code(bearing)?.querySelector('del')?.textContent, code(bearing)?.querySelector('ins')?.textContent, cell(bearing, 'difference')]).toEqual(['P330', 'P331', '品番']);
  const knob = 'TF-100/A200/P220';
  expect([code(knob)?.querySelector('ins'), cell(knob, 'qty.before'), cell(knob, 'qty.after'), cell(knob, 'difference')]).toEqual([null, '1', '', '削除']);
});

it('比較: 列に無い項目の違いは、「違い」の列に言葉で出す', () => {
  const read = (pos: string) => readBom([{ parent: 'FAN', code: 'BOARD', name: '', pos }], { shape: 'parent', parent: 'parent', code: 'code', pos: 'pos' });
  render(<BomCompare before={{ bom: read('C1'), code: 'FAN' }} after={{ bom: read('C5'), code: 'FAN' }} onOpenExplosion={() => {}} />);
  expect(cell('FAN/BOARD', 'difference')).toBe('位置 C1 → C5');
});

it('比較: 「次の違い」「前の違い」で順に回り、端まで来たら反対の端へ移る', () => {
  render(<BomCompare before={before} after={after} onOpenExplosion={() => {}} />);
  expect(place()).toBe('– / 9');
  press('次の違い');
  expect(place()).toBe('1 / 9');
  press('前の違い');
  expect(place()).toBe('9 / 9');
  press('次の違い');
  press('次の違い');
  expect(place()).toBe('2 / 9');
});

it('比較: 変わった組立を使っている、ほかの製品へ移れる', () => {
  const onOpenExplosion = vi.fn();
  render(<BomCompare before={before} after={after} onOpenExplosion={onOpenExplosion} />);
  expect(screen.getByText('この変更は、ほかの 2 製品にも入ります')).toBeTruthy();
  expect(screen.getByText('変わった組立: A300 モーター組立、A350 配線組立')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'CF-300 サーキュレーター' }));
  expect(onOpenExplosion).toHaveBeenCalledExactlyOnceWith('CF-300');
});

it('比較: 違いが無ければそう書き、移るボタンは押せない', () => {
  render(<BomCompare before={before} after={before} onOpenExplosion={() => {}} />);
  expect(screen.getByText('違いはありません。')).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: '次の違い' }).disabled).toBe(true);
  press('全部');
  expect(cell('TF-100/A100/P110', 'qty.after')).toBe('1');
});

it('比較: 比べていない所があれば知らせる(片方にしか無い項目・中身を読み込んでいない組立)', () => {
  const read = (lines: { parent: string; code: string; supply?: string; more?: boolean }[]) =>
    readBom(lines.map((line) => ({ ...line, name: '' })), { shape: 'parent', parent: 'parent', code: 'code', hasMore: 'more' });
  const old = read([{ parent: 'FAN', code: 'HEAD', more: true }, { parent: 'FAN', code: 'BASE' }]);
  const now = read([{ parent: 'FAN', code: 'HEAD', more: true, supply: '支給' }, { parent: 'FAN', code: 'BASE', supply: '社内' }]);
  render(<BomCompare before={{ bom: old, code: 'FAN' }} after={{ bom: now, code: 'FAN' }} onOpenExplosion={() => {}} />);
  expect(screen.getByText('片方のデータにしか無いので、比べていない項目: 支給')).toBeTruthy();
  expect(screen.getByText('中身を読み込んでいない組立が 1 件あり、その下は比べていません。')).toBeTruthy();
  expect(cell('FAN/HEAD', 'difference')).toBe('中身は比べていません');
});