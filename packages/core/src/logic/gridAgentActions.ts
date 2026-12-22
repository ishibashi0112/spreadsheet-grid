// 追加(2.6.0 / カスタムした表も AI が扱えるように): アプリの操作(「承認する」など)を AI の道具にする形です(React 非依存)。
//   画面のボタンと AI の道具で同じ run を使えるように、行・入力・中断だけを渡します。道具にするのは gridAgentTools です。
import type { GridAiSchema, GridRowKey } from '../model/gridTypes.core';

/** 操作を行うときに渡るもの(`GridAgentAction` の `run` の引数。2.6.0 から)。 */
export type GridAgentActionContext<T extends object> = {
  /** 対象の行(`target: 'table'` のときは空)。確認の後に読み直した行。 */
  rows: T[];
  /** 対象の行のキー(`rows` と同じ順)。 */
  rowKeys: GridRowKey[];
  /** AI の書いた入力(`input` の形で検査した後の値。`input` が無ければ undefined)。 */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- 入力の形は input のスキーマが決めるので、利用側が型を書けるようにします。
  input: any;
  /** AI の側で止めたときに abort する。 */
  signal?: AbortSignal | undefined;
};

/**
 * AI に使わせるアプリの操作(道具のオプション `actions`。2.6.0 から)。1 つごとに道具 `<name>_<action.name>` になる。
 * 行を変える操作は、実行の前に道具の `confirm` で人に聞く(`confirm` を渡していなければ実行しない)。
 */
export type GridAgentAction<T extends object> = {
  /** 道具の名前の後ろに付く名前(英数字と `_`、`-`)。例: `approve`。 */
  name: string;
  /** 画面での呼び名(確認の文に出る)。例: 「承認する」。 */
  title: string;
  /** 何をする操作か(AI への説明)。 */
  description: string;
  /** 行に行う操作(既定)か、表全体の操作か。 */
  target?: 'rows' | 'table' | undefined;
  /** 1 回で行う行の上限(既定 100)。 */
  maxRows?: number | undefined;
  /** その行で今できるか。できないときは理由の文字(AI に返る)か `false`。省くとすべての行でできる。 */
  available?: ((row: T) => boolean | string) | undefined;
  /** 操作に要る入力の形。 */
  input?: GridAiSchema | undefined;
  /** 何も変えない操作(確認を聞かない)。 */
  readOnly?: boolean | undefined;
  /** 実行の前に人に聞くか(既定 `true`。`readOnly` なら聞かない)。 */
  confirm?: boolean | undefined;
  /** 操作の中身。返した値は AI に返る(JSON にできる値)。投げると、そのメッセージが AI に返る。 */
  run: (context: GridAgentActionContext<T>) => unknown;
};

/** その行で操作できるか(できないときは理由)。available が投げたらできない扱いにします(ほかの行は続ける)。 */
export const readActionAvailability = <T extends object,>(action: GridAgentAction<T>, row: T): true | string => {
  if (!action.available) {
    return true;
  }
  try {
    const result = action.available(row);
    return result === true ? true : typeof result === 'string' && result !== '' ? result : 'Not available for this row.';
  } catch {
    return 'Not available for this row.';
  }
};