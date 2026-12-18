// 変更(後から読む入口 2026-12-17): 検索の「選んだ範囲だけ」の範囲の型と、その形を読む関数です(controllers/findController から
//   移した)。本体(範囲の色を塗る)も使うので、検索の機能のコントローラと同じファイルに置くと、機能を後から読む入口でも
//   ファイルごと初期 JS に入るため分けました。
// startRow / endRow は範囲の行の外枠。rows があれば範囲の行はその集まり(入れたときの行が、置換で絞り込みから外れたり
//   並びが動いたりして、続いていないとき。core controllers/findReplaceController が行のキーから決め直す)。
export type FindScope = {
  startRow: number;
  endRow: number;
  startCol: number;
  endCol: number;
  rows?: ReadonlySet<number> | undefined;
  // 追加(1.19.0 / 複数の範囲): 範囲を足した表で「選んだ範囲だけ」を入れたときの範囲ごと(上の行・列はそれらを囲む長方形)。
  //   あるときは範囲の中かをこれで決めます(どれかの範囲の中)。
  parts?: readonly FindScope[] | undefined;
};

// 追加(1.12.0): 範囲の中か(行は表のビューの行)。
export const isInFindScope = (scope: FindScope, viewRow: number, colIndex: number): boolean =>
  scope.parts !== undefined
    ? scope.parts.some((part) => isInFindScope(part, viewRow, colIndex))
    : viewRow >= scope.startRow &&
      viewRow <= scope.endRow &&
      colIndex >= scope.startCol &&
      colIndex <= scope.endCol &&
      (scope.rows === undefined || scope.rows.has(viewRow));

// 追加(1.19.0 / 複数の範囲): 範囲の色を塗る範囲ごと(範囲が 1 つならそれだけ)。
export const findScopeParts = (scope: FindScope): readonly FindScope[] => scope.parts ?? [scope];

// 追加(1.12.0): 範囲の行の続いている塊(範囲の色を塊ごとに塗る)。
export const findScopeRowRuns = (scope: FindScope): Array<{ startRow: number; endRow: number }> => {
  if (scope.rows === undefined) {
    return [{ startRow: scope.startRow, endRow: scope.endRow }];
  }
  const sorted = [...scope.rows].sort((a, b) => a - b);
  const runs: Array<{ startRow: number; endRow: number }> = [];
  for (const row of sorted) {
    const last = runs[runs.length - 1];
    if (last && row === last.endRow + 1) {
      last.endRow = row;
    } else {
      runs.push({ startRow: row, endRow: row });
    }
  }
  return runs;
};