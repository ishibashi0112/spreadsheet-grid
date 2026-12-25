// 追加(2.8.1 / 点検アプリの確かめ直し): 親が rows を遅れて入れる間に、編集・元に戻す・やり直す・外からの更新を続けた順を
//   たくさん作り、すべて入った後の値・履歴・未保存の印が、その場で入れる親と同じ結果(下の model)になることを確かめます。
import { describe, expect, it } from 'vitest';
import type { GridColumn } from '../model/gridTypes.core';
import { createChangeTracker } from './changeTracker';
import { createHistoryController } from './historyController';

type Row = { id: number; value: string; note: string };
type Edit = { index: number; before: string; after: string };

const columns: GridColumn<Row>[] = [
  { key: 'value', title: '値', width: 100 },
  { key: 'note', title: '備考', width: 100 },
];
const rowKeyGetter = (row: Row) => row.id;
const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

// 同じ seed なら同じ順になる乱数です。
const createRandom = (seed: number) => {
  let state = seed * 7919 + 13;
  return (limit: number) => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return (state >> 8) % limit;
  };
};

const runSequence = async (seed: number, learned: boolean, withOutside: boolean) => {
  const random = createRandom(seed);
  const steps: string[] = [];
  let rows: Row[] = [0, 1, 2, 3].map((id) => ({ id, value: `a${id}`, note: '' }));
  const waiting: Row[][] = [];
  const history = createHistoryController<Row>();
  const tracker = createChangeTracker<Row>();
  const render = () => {
    const trackerArgs = { enabled: true, rows, columns, rowKeyGetter, applyRows: undefined };
    tracker.align(trackerArgs);
    tracker.update(trackerArgs);
    history.update({
      rows,
      selection: null,
      activeCell: null,
      onRowsChange: (next) => waiting.push(next),
      onGridRowsChange: tracker.noteGridRowsChange,
      onOutsideRowsChange: tracker.noteOutsideRowsChange,
      dispatch: () => {},
      enabled: true,
      limit: 100,
      onAfterRestore: () => {},
      rowKeyGetter,
    });
  };
  const deliver = async () => {
    const next = waiting.shift();
    if (next) {
      rows = next;
      render();
      await nextTask();
    }
  };
  const settle = async () => {
    for (let count = 0; count < 40 && waiting.length > 0; count += 1) {
      await deliver();
    }
  };

  const values = rows.map((row) => row.value);
  const notes = rows.map((row) => row.note);
  let past: Edit[] = [];
  let future: Edit[] = [];
  const edit = (index: number, value: string) => {
    steps.push(`${index + 1} 行目に ${value}`);
    history.handleRowsChange(rows.map((row, at) => (at === index ? { ...row, value } : row)));
    past = [...past, { index, before: values[index], after: value }];
    future = [];
    values[index] = value;
  };
  const undo = () => {
    history.undo();
    const last = past.pop();
    if (last) {
      values[last.index] = last.before;
      future.push(last);
    }
  };
  const redo = () => {
    history.redo();
    const last = future.pop();
    if (last) {
      values[last.index] = last.after;
      past.push(last);
    }
  };

  render();
  await nextTask();
  if (learned) {
    edit(3, 'L');
    await nextTask();
    await settle();
  }
  const count = 3 + random(8);
  for (let step = 0; step < count; step += 1) {
    const kind = random(withOutside ? 11 : 10);
    if (kind < 4) {
      edit(random(3), `x${step}`);
    } else if (kind < 7) {
      steps.push('元に戻す');
      undo();
    } else if (kind < 8) {
      steps.push('やり直す');
      redo();
    } else if (kind < 10) {
      steps.push('1 つ入る');
      await deliver();
    } else {
      const index = random(4);
      const note = `s${step}`;
      steps.push(`外から ${index + 1} 行目に ${note}`);
      history.applyRows((prev) => prev.map((row, at) => (at === index ? { ...row, note } : row)), { undoable: false });
      notes[index] = note;
    }
    await nextTask();
  }
  await settle();
  const unsaved = values.flatMap((value, id) => (value === `a${id}` ? [] : [`${id}:value`]));
  const result = {
    actual: {
      rows: rows.map((row) => row.value + row.note),
      history: [history.canUndo(), history.canRedo()],
      unsaved: tracker
        .getChanges()
        .rows.map(({ rowKey, columnKeys }) => `${rowKey}:${columnKeys.join('+')}`)
        .sort(),
    },
    expected: {
      rows: values.map((value, index) => value + notes[index]),
      history: [past.length > 0, future.length > 0],
      unsaved,
    },
    steps: steps.join(' → '),
  };
  history.dispose();
  tracker.dispose();
  return result;
};

describe('rows を遅れて入れる親', () => {
  it.each([
    ['遅い親と分かっているとき', true, false],
    ['まだ分からないとき', false, false],
    ['遅い親と分かっていて、外からの更新もあるとき', true, true],
  ])('続けた操作の結果が、その場で入れる親と同じ(%s)', async (_name, learned, withOutside) => {
    const results = await Promise.all(Array.from({ length: 200 }, (_, seed) => runSequence(seed, learned, withOutside)));
    for (const { actual, expected, steps } of results) {
      expect(actual, steps).toEqual(expected);
    }
  });
});