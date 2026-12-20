// 追加(1.14.0 / エージェントの道具): React で AI エージェントの道具を作るフックです(中身は core の createGridAgentTools)。
//   描画中に ref を関数へ渡すと React Compiler の lint(react-hooks/refs)に引っかかるので、React の利用者は
//   createGridAgentTools を useMemo で包む代わりにこれを使います(フックは ref を受け取れる)。grid / confirm / onToolCall /
//   localeText は道具を実行した時点の最新を読み、道具(定義)は列定義と設定が変わったときだけ作り直します(WebMCP の登録し直しを
//   減らす。localeText をその場で書いても作り直さない = 別視点のレビュー L-5)。
//   本体のモジュールは import しない(/ai は index とチャンクを共有しないため。useGridAsk と同じ)。
import { useEffect, useMemo, useState } from 'react';
import {
  createGridAgentTools,
  type GridAgentConfirmRequest,
  type GridAgentTarget,
  type GridAgentToolCall,
  type GridAgentTools,
  type GridAgentToolsOptions,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/gridAgentTools';

/** `useGridAgentTools` のオプション(`createGridAgentTools` と同じ。`grid` は `useRef` の ref をそのまま渡せる)。 */
export type UseGridAgentToolsOptions<T extends object> = GridAgentToolsOptions<T>;

// 道具を実行した時点の最新のオプションを読む入れ物です(ref ではない。描画中には読まない)。
const createLatestOptions = <T extends object,>(initial: GridAgentToolsOptions<T>) => {
  let latest = initial;
  return {
    update: (next: GridAgentToolsOptions<T>) => {
      latest = next;
    },
    grid: (): GridAgentTarget | null | undefined => {
      const grid = latest.grid;
      return typeof grid === 'function' ? grid() : grid.current;
    },
    confirm: (request: GridAgentConfirmRequest): boolean | Promise<boolean> =>
      latest.confirm ? latest.confirm(request) : true,
    onToolCall: (call: GridAgentToolCall) => {
      latest.onToolCall?.(call);
    },
    localeText: () => latest.localeText,
    // 追加(2.2.0): 列のグループは使うときに読みます(その場で書いた配列でも道具を作り直さない)。
    columnGroups: () => latest.columnGroups,
  };
};

// readRows / readSelection / editCells / editNotes / addRows / deleteRows を比べられる値にします(`{ maxRows: 100 }` をその場で書いても作り直さない)。
const toLimitKey = (option: boolean | { [key: string]: number | undefined } | undefined, key: string) =>
  option === undefined || typeof option === 'boolean' ? option : (option[key] ?? true);
const fromLimitKey = (value: boolean | number | undefined, key: string) =>
  typeof value === 'number' ? { [key]: value } : value;

/**
 * AI エージェントがグリッドを操作する道具を作ります(React 版。1.14.0 から)。返す値は `createGridAgentTools` と同じ
 * `{ tools, definitions, execute }` で、列定義と設定が変わったときだけ新しくなります。
 */
export const useGridAgentTools = <T extends object,>(options: UseGridAgentToolsOptions<T>): GridAgentTools => {
  const [latest] = useState(() => createLatestOptions(options));
  useEffect(() => {
    latest.update(options);
  });
  const {
    columns,
    name,
    description,
    allowFilter,
    allowSort,
    allowSearch,
    allowColumnVisibility,
    allowColumnLayout,
    allowRowSelection,
  } = options;
  // その場で書いたオブジェクト(columnHints / 上限 / now)は中身で比べます。
  const hintsKey = options.columnHints === undefined ? undefined : JSON.stringify(options.columnHints);
  const rowsKey = toLimitKey(options.readRows, 'maxRows');
  const selectionKey = toLimitKey(options.readSelection, 'maxCells');
  const editKey = toLimitKey(options.editCells, 'maxCells');
  // 追加(2.2.0): メモを書く・行を足す・行を消す道具の上限。
  const notesKey = toLimitKey(options.editNotes, 'maxNotes');
  const addRowsKey = toLimitKey(options.addRows, 'maxRows');
  const deleteRowsKey = toLimitKey(options.deleteRows, 'maxRows');
  const nowTime = options.now?.getTime();
  const hasConfirm = options.confirm !== undefined;
  return useMemo(
    () =>
      createGridAgentTools<T>({
        grid: latest.grid,
        columns,
        name,
        description,
        columnHints: hintsKey === undefined ? undefined : (JSON.parse(hintsKey) as Record<string, string | false>),
        allowFilter,
        allowSort,
        allowSearch,
        allowColumnVisibility,
        allowColumnLayout,
        allowRowSelection,
        // 道具を実行した時点の最新(core は使うときに読む)。
        get localeText() {
          return latest.localeText();
        },
        get columnGroups() {
          return latest.columnGroups();
        },
        now: nowTime === undefined ? undefined : new Date(nowTime),
        readRows: fromLimitKey(rowsKey, 'maxRows'),
        readSelection: fromLimitKey(selectionKey, 'maxCells'),
        editCells: fromLimitKey(editKey, 'maxCells'),
        editNotes: fromLimitKey(notesKey, 'maxNotes'),
        addRows: fromLimitKey(addRowsKey, 'maxRows'),
        deleteRows: fromLimitKey(deleteRowsKey, 'maxRows'),
        confirm: hasConfirm ? latest.confirm : undefined,
        onToolCall: latest.onToolCall,
      }),
    [
      latest,
      columns,
      name,
      description,
      hintsKey,
      allowFilter,
      allowSort,
      allowSearch,
      allowColumnVisibility,
      allowColumnLayout,
      allowRowSelection,
      nowTime,
      rowsKey,
      selectionKey,
      editKey,
      notesKey,
      addRowsKey,
      deleteRowsKey,
      hasConfirm,
    ],
  );
};