// 追加(2.0.0): 合わせ直し(導く値)の仕組みの検査。記録は docs/audits/2026-12-15-solid-idioms/README.md の「2.0.0」。
import { describe, expect, it, vi } from 'vitest';
import { createStateAligner, isSameAlignmentInputs, type GridAlignmentStep } from './stateAlignment';
import { gridActions } from '../model/gridActions';
import { createInitialGridUiState, gridUiReducer } from '../model/gridReducer';
import type { GridUiState } from '../model/gridTypes.unbound';

type Inputs = { lastPage: number };

// ページを最後のページへ寄せる合わせ直し(ページ送りの寄せと同じ形)。
const clampPage: GridAlignmentStep<Inputs> = ({ inputs, getUiState, dispatch }) => {
  const page = getUiState().page ?? 0;
  if (page > inputs.lastPage) {
    dispatch(gridActions.setPage(inputs.lastPage, undefined));
  }
};

const withPage = (page: number): GridUiState => ({ ...createInitialGridUiState(), page });

describe('createStateAligner', () => {
  it('入力に合わせ直した値を導き、持っている値は変えない', () => {
    const aligner = createStateAligner<Inputs>(gridUiReducer, [clampPage]);
    const raw = withPage(5);
    const aligned = aligner.align(raw, { lastPage: 2 });
    expect(aligned.page).toBe(2);
    expect(raw.page).toBe(5);
    expect(aligner.present(raw)).toBe(aligned);
    // 最後に導いた元と違う値は、そのまま(次の描画で合わせ直す)。
    const other = withPage(1);
    expect(aligner.present(other)).toBe(other);
  });

  it('同じ持っている値と同じ入力なら steps を呼ばずに前の結果(同じ参照)を返す', () => {
    const step = vi.fn(clampPage);
    const aligner = createStateAligner<Inputs>(gridUiReducer, [step]);
    const raw = withPage(5);
    const first = aligner.align(raw, { lastPage: 2 });
    const calls = step.mock.calls.length;
    // 描くたびに新しい入力のオブジェクトでも、項目が同じなら同じ。
    expect(aligner.align(raw, { lastPage: 2 })).toBe(first);
    expect(step.mock.calls.length).toBe(calls);
  });

  it('入力だけが変わったら前に導いた値から続ける(前の位置から合わせる = A1)', () => {
    const aligner = createStateAligner<Inputs>(gridUiReducer, [clampPage]);
    const raw = withPage(5);
    expect(aligner.align(raw, { lastPage: 2 }).page).toBe(2);
    // 行が増えて最後のページが 9 になっても、持っている 5 ではなく導いた 2 のまま。
    expect(aligner.align(raw, { lastPage: 9 }).page).toBe(2);
  });

  it('書き戻しがあれば steps をもう 1 回まわし、変わらなくなったら止める(最大 8 回)', () => {
    let calls = 0;
    // 1 回まわるごとに 1 つずつ下げる(これまでの「書き戻す → 描き直す → effect」の連鎖と同じ順)。
    const stepDown: GridAlignmentStep<Inputs> = ({ inputs, getUiState, dispatch }) => {
      calls += 1;
      const page = getUiState().page ?? 0;
      if (page > inputs.lastPage) {
        dispatch(gridActions.setPage(page - 1, undefined));
      }
    };
    const aligner = createStateAligner<Inputs>(gridUiReducer, [stepDown]);
    expect(aligner.align(withPage(4), { lastPage: 1 }).page).toBe(1);
    expect(calls).toBe(4);
    calls = 0;
    // 止まらない作りでも 8 回で止める。
    expect(aligner.align(withPage(100), { lastPage: 0 }).page).toBe(92);
    expect(calls).toBe(8);
  });

  it('2 段のとき: 前の段は base(後の段まで導いた値)から続け、後の段は前の段の結果が自分の結果なら前の結果のまま', () => {
    let later: { raw: GridUiState; aligned: GridUiState } | null = null;
    const first = createStateAligner<Inputs>(gridUiReducer, [clampPage], (raw) => (later !== null && later.raw === raw ? later.aligned : null));
    // 後の段: 1 ページの行の数が決まっていなければ 25 にする(どちらの段の変化か見分けられる値)。
    const setSize: GridAlignmentStep<Inputs> = ({ getUiState, dispatch }) => {
      if (getUiState().pageSize === undefined) {
        dispatch(gridActions.setPage(getUiState().page ?? 0, 25));
      }
    };
    const second = createStateAligner<Inputs>(gridUiReducer, [setSize]);
    const draw = (raw: GridUiState, inputs: Inputs) => {
      const pageState = first.align(raw, inputs);
      const aligned = second.align(pageState, inputs);
      later = { raw, aligned };
      return aligned;
    };
    const raw = withPage(5);
    const a = draw(raw, { lastPage: 2 });
    expect(a).toMatchObject({ page: 2, pageSize: 25 });
    // 入力だけが変わった: 前の段は後の段まで導いた値(pageSize 25)から続けるので、後の段の変化を捨てない。
    const b = draw(raw, { lastPage: 1 });
    expect(b).toMatchObject({ page: 1, pageSize: 25 });
    // 前の段が何も変えなければ、後の段は前の結果そのもの。
    expect(draw(raw, { lastPage: 1 })).toBe(b);
  });
});

describe('isSameAlignmentInputs', () => {
  it('項目ごとに Object.is で比べる', () => {
    const rows: unknown[] = [];
    expect(isSameAlignmentInputs({ rows, n: 1 }, { rows, n: 1 })).toBe(true);
    expect(isSameAlignmentInputs({ rows, n: 1 }, { rows: [], n: 1 })).toBe(false);
    expect(isSameAlignmentInputs({ n: Number.NaN }, { n: Number.NaN })).toBe(true);
    expect(isSameAlignmentInputs<{ n: number; m?: number }>({ n: 1 }, { n: 1, m: 2 })).toBe(false);
  });
});