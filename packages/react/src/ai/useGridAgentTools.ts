// 追加(1.14.0 / エージェントの道具): React で AI エージェントの道具を作るフックです(中身は core の createGridAgentTools)。
//   描画中に ref を関数へ渡すと React Compiler の lint(react-hooks/refs)に引っかかるので、React の利用者は
//   createGridAgentTools を useMemo で包む代わりにこれを使います(フックは ref を受け取れる)。grid / confirm / onToolCall /
//   localeText は道具を実行した時点の最新を読み、道具(定義)は列定義と設定が変わったときだけ作り直します(WebMCP の登録し直しを
//   減らす。localeText をその場で書いても作り直さない = 別視点のレビュー L-5)。
//   本体のモジュールは import しない(/ai は index とチャンクを共有しないため。useGridAsk と同じ)。
import { useEffect, useMemo, useState } from 'react';
import { toJsonSchema } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/aiSchema';
import type { GridAgentAction } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/gridAgentActions';
import {
  createGridAgentTools,
  type GridAgentConfirmRequest,
  type GridAgentTarget,
  type GridAgentToolCall,
  type GridAgentTools,
  type GridAgentToolsOptions,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/gridAgentTools';
import type { GridAiSchema } from '@ishibashi0112/spreadsheet-grid-core/internal/model/gridTypes.core';

/** `useGridAgentTools` のオプション(`createGridAgentTools` と同じ。`grid` は `useRef` の ref をそのまま渡せる)。 */
export type UseGridAgentToolsOptions<T extends object> = GridAgentToolsOptions<T>;

// 道具を実行した時点の最新のオプションを読む入れ物です(ref ではない。描画中には読まない)。
const NO_CONFIRM =
  'This needs a confirmation from the user, and the app no longer has a way to ask. Nothing was done. Tell the user to do it in the app.';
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
    // 変更(2.7.1 / 2.7 の総点検 R3-12): 道具を作ったときにあった confirm が無くなっていたら、聞かずに行わず断ります。
    confirm: (request: GridAgentConfirmRequest): boolean | Promise<boolean> => {
      if (!latest.confirm) {
        throw new Error(NO_CONFIRM);
      }
      return latest.confirm(request);
    },
    onToolCall: (call: GridAgentToolCall) => {
      latest.onToolCall?.(call);
    },
    localeText: () => latest.localeText,
    // 追加(2.2.0): 列のグループは使うときに読みます(その場で書いた配列でも道具を作り直さない)。
    columnGroups: () => latest.columnGroups,
    // 追加(2.6.0): アプリの操作の available と run は、使うときに最新のものを名前で読みます。
    action: (name: string) => latest.actions?.find((action) => action.name === name),
  };
};

// 追加(2.6.0): アプリの操作のうち、道具の定義に出るもの(関数は有無だけ)を比べられる文字にします。その場で書いた
//   actions でも、中身が同じなら道具を作り直しません。入力の形は JSON Schema にして比べます。
type ActionDefinition = Pick<GridAgentAction<object>, 'name' | 'title' | 'description' | 'target' | 'maxRows' | 'readOnly' | 'confirm'> & {
  hasAvailable: boolean;
  schema: Record<string, unknown> | null;
  isStandard: boolean;
};
const toActionsKey = <T extends object,>(actions: GridAgentToolsOptions<T>['actions']): string | undefined =>
  actions === undefined
    ? undefined
    : JSON.stringify(
        actions.map(
          ({ name, title, description, target, maxRows, readOnly, confirm, available, input }): ActionDefinition => ({
            name,
            title,
            description,
            target,
            maxRows,
            readOnly,
            confirm,
            hasAvailable: available !== undefined,
            schema: input === undefined ? null : toJsonSchema(input),
            isStandard: input !== undefined && '~standard' in input,
          }),
        ),
      );
// 文字から道具に渡す操作を作ります。関数(run / available / 入力の検査)は、呼ばれた時点の最新のものを名前で読みます。
const fromActionsKey = <T extends object,>(
  key: string | undefined,
  actionOf: (name: string) => GridAgentAction<T> | undefined,
): GridAgentAction<T>[] | undefined =>
  key === undefined
    ? undefined
    : (JSON.parse(key) as ActionDefinition[]).map(({ hasAvailable, schema, isStandard, ...definition }) => {
        const { name } = definition;
        return {
          ...definition,
          available: hasAvailable ? (row: T) => actionOf(name)?.available?.(row) ?? true : undefined,
          // Zod などの検査は、渡された部品の validate で行います(JSON Schema なら core が確かめる)。
          input:
            schema === null
              ? undefined
              : isStandard
                ? {
                    '~standard': {
                      jsonSchema: { input: () => schema },
                      validate: (value: unknown) => validateStandard(actionOf(name)?.input, value),
                    },
                  }
                : schema,
          run: (context) => {
            const action = actionOf(name);
            if (!action) {
              throw new Error('The app no longer has this action.');
            }
            return action.run(context);
          },
        };
      });
const validateStandard = (input: GridAiSchema | undefined, value: unknown): unknown => {
  const standard = (input as { '~standard'?: { validate?: (value: unknown) => unknown } } | undefined)?.['~standard'];
  return standard?.validate ? standard.validate(value) : { value };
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
  const actionsKey = toActionsKey(options.actions);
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
        // 追加(2.6.0): アプリの操作。
        actions: fromActionsKey(actionsKey, latest.action),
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
      actionsKey,
    ],
  );
};