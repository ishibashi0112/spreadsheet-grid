// 追加(2.5.0 / ポップアップの差し替え口の 3 回目): 列の自前のフィルター画面(filterType: 'custom' の列の renderFilter /
//   filterValueFormatter / collectFilterOptions)の純粋な部分です。React 版と Solid 版で共有します。
//   - 値は利用側の自由な形(JSON にできる形)なので、同じかどうかは中身で比べます(押すたびに新しい配列やオブジェクトを渡しても、
//     中身が同じなら絞り直しも通知もしない)。
//   - 条件なしとして扱う値は undefined / null / 空の文字(今の文字の入力欄を空にして適用したときと同じ)。
import { sameFields } from '../engine/memo';
import { getActiveElement } from '../utils/shadowDom';
import type { ColumnFilterValue } from '../model/gridTypes.unbound';
import type { GridFilterOptions, GridSelectFilterOption } from '../model/gridTypes.core';

// 型だけの宣言です(ブラウザに process は無く、利用側のバンドラが process.env.NODE_ENV を文字列へ置き換える)。
declare const process: { env: { NODE_ENV?: string } };

// 値を中身で比べます(配列・ふつうのオブジェクト・Date)。それ以外の物(Map やクラスの値)は参照で比べます。
//   深さが上限を超えたら「違う」とします(自分自身を指す値で終わらなくなるのを防ぐ)。
const MAX_COMPARE_DEPTH = 100;
export const isSameCustomFilterValue = (a: unknown, b: unknown, depth = 0): boolean => {
  if (Object.is(a, b)) {
    return true;
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || depth > MAX_COMPARE_DEPTH) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(a);
  if (prototype !== Object.getPrototypeOf(b)) {
    return false;
  }
  if (a instanceof Date && b instanceof Date) {
    return Object.is(a.getTime(), b.getTime());
  }
  if (!Array.isArray(a) && prototype !== Object.prototype && prototype !== null) {
    return false;
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && isSameCustomFilterValue(left[key], right[key], depth + 1))
  );
};

// 条件なしとして扱う値か。
export const isEmptyCustomFilterValue = (value: unknown): boolean => value === undefined || value === null || value === '';

// 列に掛かっている custom の条件の値(無ければ undefined)。
export const readCustomFilterValue = (value: ColumnFilterValue | undefined): unknown =>
  value?.kind === 'custom' ? value.value : undefined;

// 自前のフィルター画面を描く列か(filterType: 'custom' で renderFilter がある)。
export const hasCustomFilterView = (filterType: string | undefined, column: { renderFilter?: unknown }): boolean =>
  filterType === 'custom' && typeof column.renderFilter === 'function';

// 候補の収集の状態(selectOptionsCollector / asyncSelectOptionsSource の結果)→ ctx.options の status。
export const toFilterOptionsStatus = (status: string): GridFilterOptions['status'] =>
  status === 'ready' || status === 'error' ? status : 'loading';

const NO_FILTER_OPTIONS: readonly GridSelectFilterOption[] = [];
const NO_RETRY = (): void => {};
// ctx.options を作ります(集めている途中と失敗では候補を空に。途中の並びは確定していないため)。
export const buildFilterOptions = (
  result: { status: string; options: readonly GridSelectFilterOption[]; truncated?: boolean | undefined },
  retry: (() => void) | undefined,
): GridFilterOptions => {
  const status = toFilterOptionsStatus(result.status);
  return {
    status,
    items: status === 'ready' ? result.options : NO_FILTER_OPTIONS,
    truncated: result.truncated === true,
    retry: retry ?? NO_RETRY,
  };
};

// 作り直した候補が前と同じ中身なら前のものを返します(一部だけ違えば、同じ中身の候補は前の要素を使う)。Solid 版の <For> は要素の
//   参照で行を使い回すので、列の定義の作り直しや収集の進みで、描いたボタンが作り直されてフォーカスが外れないようにします。
export const reuseFilterOptions = (
  previous: GridFilterOptions | null | undefined,
  next: GridFilterOptions | null,
): GridFilterOptions | null => {
  if (!previous || !next) {
    return next;
  }
  let items = next.items;
  if (items !== previous.items) {
    const byValue = new Map(previous.items.map((item) => [item.value, item]));
    const reused = items.map((item) => {
      const before = byValue.get(item.value);
      return before !== undefined && sameFields(before, item) ? before : item;
    });
    const isSame =
      reused.length === previous.items.length && reused.every((item, index) => item === previous.items[index]);
    items = isSame ? previous.items : reused;
  }
  const result = { ...next, items };
  return sameFields(previous, result) ? previous : result;
};

// 画面の中の入力欄からフォーカスを外します(ctx.footer の「適用」は押してもフォーカスを奪わないので、onBlur や onChange で
//   setDraft する欄の打った値を、適用する前に打ちかけへ入れるため)。
export const blurInside = (panel: HTMLElement | null): void => {
  const active = panel === null ? null : getActiveElement(panel);
  if (active instanceof HTMLElement && active !== panel && panel?.contains(active)) {
    active.blur();
  }
};

// ctx.apply の引数がイベントか(onClick={ctx.apply} と書いたとき。イベントは値として扱わず、打ちかけを効かせる)。
export const isEventArgument = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  ((typeof Event !== 'undefined' && value instanceof Event) || 'nativeEvent' in value);

// 候補の一覧を開いている入力部品(combobox)か。開いている間の Enter は候補を選ぶキー、Escape は一覧だけを閉じるキーです
//   (Mantine の Select / MultiSelect のように、preventDefault せずに一覧を閉じる部品がある)。
export const isExpandedCombobox = (target: EventTarget | null): boolean =>
  target instanceof Element &&
  target.getAttribute('aria-expanded') === 'true' &&
  (target instanceof HTMLInputElement || target.getAttribute('role') === 'combobox');

// 入力欄の Enter で適用してよい要素か(文字や数を打つ欄・日付・つまみ。ボタンの類と複数行の欄は、その要素の Enter のまま)。
//   中身が <form> なら、Enter はその form の送信(onSubmit)に任せます。画面の外の form(ダイアログの form など)は送信させません。
const ENTER_IGNORED_INPUT_TYPES: readonly string[] = ['button', 'submit', 'reset', 'image', 'file', 'checkbox', 'radio', 'color'];
export const isApplyOnEnterTarget = (target: EventTarget | null, panel: Element): boolean =>
  target instanceof HTMLInputElement &&
  !(target.form !== null && panel.contains(target.form)) &&
  !ENTER_IGNORED_INPUT_TYPES.includes(target.type) &&
  !isExpandedCombobox(target);

let warnedCustomFilterItems: Set<string> | null = null;
// filterType が 'custom' でない列に renderFilter などを書いたら、開発時に 1 回だけ知らせます(効かない)。
//   呼び出す側も process.env.NODE_ENV で囲みます。
export const warnIgnoredCustomFilterItems = (
  columns: readonly {
    key: string;
    filterType?: string | undefined;
    renderFilter?: unknown;
    filterValueFormatter?: unknown;
    collectFilterOptions?: boolean | undefined;
  }[],
): void => {
  if (process.env.NODE_ENV === 'production') {
    return;
  }
  for (const column of columns) {
    if (column.filterType === 'custom') {
      continue;
    }
    const items = [
      column.renderFilter ? 'renderFilter' : null,
      column.filterValueFormatter ? 'filterValueFormatter' : null,
      column.collectFilterOptions ? 'collectFilterOptions' : null,
    ].filter((name) => name !== null);
    if (items.length === 0) {
      continue;
    }
    warnedCustomFilterItems ??= new Set();
    if (warnedCustomFilterItems.has(column.key)) {
      continue;
    }
    warnedCustomFilterItems.add(column.key);
    const names = items.join(' / ');
    console.warn(
      `[spreadsheet-grid] 列 \`${column.key}\` の ${names} は効きません(filterType: 'custom' の列だけで使えます)。\n` +
        `[spreadsheet-grid] ${names} on column \`${column.key}\` has no effect (only filterType: 'custom' columns use it).`,
    );
  }
};