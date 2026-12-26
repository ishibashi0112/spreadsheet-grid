// 追加(2.10.0 / カード表示 view="cards"): カードを押すと開く 1 件の編集画面の、状態と見せるもの(純粋な計算)です。React 版と Solid 版の
//   編集画面(後から読む)だけが使います。状態を変えるのは controllers/cardFormController。
//   - 下書きは行単位の編集と同じ「元の行 + 直した欄」(logic/rowDraft)。編集の間に外から行が変わっても、直していない欄は外の値を
//     見せ、保存でも残します。
//   - 打った文字はそのまま見せ(texts)、値は貼り付けやセルの編集と同じ読み方で下書きへ入れます。計算の列・候補・書けるかどうか・
//     行ごとのエディタは下書きの行で決めます。
//   - 'reject' の検査に通らない値は下書きに重ねません(計算の列を壊さない)。欄の文字はそのまま残し、離れたら文を出します。
import type { GridLocaleText } from '../model/gridTypes.core';
import type {
  GridCardFieldGroup,
  GridColumn,
  GridColumnEditor,
  GridRowKey,
  GridSelectEditorOption,
  RowModel,
  SpreadsheetGridProps,
} from '../model/gridTypes.unbound';
import { getCellValue, isCellEditable } from '../utils/permissions';
import { resolveCardTitleColumn } from './cardView';
import { formatCellText } from './cellText';
import { resolveColumnEditor } from './columnEditor';
import { isSyntheticColumnKey } from './detailRow';
import { toDateInputValue, toEditorStartText } from './editorValues';
import { isMultiSelectEditor, resolveSelectEditorOptions, toMultiSelectValues } from './multiSelect';
import type { CardFormLocaleText } from './localeTextCards';
import { formatLocaleText } from './localeTextFilters';
import { isFragileObject } from './objectValueGuard';
import { applyRowDraftOps, columnOpId, rowDraftOpDiffers, rowDraftOpId, type RowDraftOp } from './rowDraft';
import { runRowValidation, type RowValidationErrors } from './rowEdit';
import { isSearchSelectEditor } from './selectEditorState';
import type { SelectSearchResult } from './selectSearch';
import { decideCommitWrite, getInvalidMessage, type ValidationLocaleText } from './validation';

// 編集画面から離れる先。
export type CardFormMove = { to: 'list' } | { to: 'previous' } | { to: 'next' } | { to: 'row'; rowKey: GridRowKey };

// 候補を選ぶ画面(検索・loadOptions・自由な文字・複数選択)。選んだ印は下書きの値から決めます。
export type CardPickerState = {
  columnKey: string;
  // 検索の欄の文字(IME の変換中の文字も)と、絞り込みに使う文字(変換中は前のまま)。
  text: string;
  query: string;
  // loadOptions の結果(null = まだ取れていない)と状態。loadOptions の無い列では null / 'idle' のまま。
  loaded: readonly GridSelectEditorOption[] | null;
  status: 'idle' | 'loading' | 'error';
  errorMessage: string | null;
};

// 編集画面の上に出す案内: 読み込みが終わるのを待って保存する / 描き終わっていない間の入力を取り消した / 開いている行の保存に失敗した
//   (行の題名)/ 書けなくなったので元の値へ戻した欄の名前。
export type CardFormNotice = 'waiting' | 'canceled' | { failed: string } | { reverted: string } | null;

// 次の行へ進んだ後に、サーバーへの保存が失敗した行。直した欄は、その行を開いたときに戻します。
export type CardFailedSave<T extends object> = { rowKey: GridRowKey; title: string; ops: ReadonlyMap<string, RowDraftOp<T>> };

export type CardFormState<T extends object> = {
  rowKey: GridRowKey;
  // 直した欄(挿入の順に重ねる)。
  ops: ReadonlyMap<string, RowDraftOp<T>>;
  // 打っている欄の文字(列のキー → 文字。離れたら消して、読めた値の文字に直す)。
  texts: ReadonlyMap<string, string>;
  // 離れた欄(検査の文を出してよい)。
  touched: ReadonlySet<string>;
  // 保存しようとして通らなかった(すべての欄と validateRow の文を出し、打つたびに見直す)。
  validated: boolean;
  // 保存していない変更があるまま離れようとした先(聞いている間だけ)。
  asking: CardFormMove | null;
  // 開いている custom エディタの列。
  customKey: string | null;
  picker: CardPickerState | null;
  notice: CardFormNotice;
  failed: readonly CardFailedSave<T>[];
};

export const createCardFormState = <T extends object,>(rowKey: GridRowKey): CardFormState<T> => ({
  rowKey,
  ops: new Map(),
  texts: new Map(),
  touched: new Set(),
  validated: false,
  asking: null,
  customKey: null,
  picker: null,
  notice: null,
  failed: [],
});

// 先に直した欄へ、後から直した欄を重ねます(同じ欄は後のほうが勝つ)。
export const mergeCardOps = <T extends object,>(
  first: ReadonlyMap<string, RowDraftOp<T>>,
  later: ReadonlyMap<string, RowDraftOp<T>>,
): ReadonlyMap<string, RowDraftOp<T>> => new Map([...Array.from(first).filter(([id]) => !later.has(id)), ...later]);

// 開いている行の今の所在(controllers/cardFormController の locate が決める)。
export type CardFormLocation<T extends object> = {
  // 表に見えている('shown')/ 絞り込みから外れた('filtered')/ 無くなった('gone')/ serverSide で読み込んでいる('loading')・
  //   読み込めなかった('unloaded'。もう一度読み込めば見つかるかもしれない)。
  status: 'shown' | 'filtered' | 'gone' | 'loading' | 'unloaded';
  rowKey: GridRowKey;
  // 表示の番号(ページで区切る前の通し。見えていなければ -1)と rows の番号(serverSide と無くなった行は -1)。
  viewIndex: number;
  sourceIndex: number;
  // 元の行(無くなったときは最後に見た行)。
  row: T;
};

export type CardFormColumn<T extends object> = { column: GridColumn<T>; colIndex: number };

export type CardFormArgs<T extends object> = {
  rows: readonly T[];
  // ページで区切る前の行モデル(入力行・下書きの包みの前)。
  rowModel: RowModel<T>;
  // 今の並びで見えている列(合成の列も入ったまま)と、利用側の columns。
  visibleColumns: readonly GridColumn<T>[];
  columns: readonly GridColumn<T>[];
  readOnly: boolean;
  canEditCell: SpreadsheetGridProps<T>['canEditCell'];
  validateRow: ((row: T) => unknown) | undefined;
  localeTexts: ValidationLocaleText & { multiSelectSeparator?: string | undefined };
  // cardView の title・value(題名の列を一覧と同じに決める)と fields。
  titleKey: string | undefined;
  valueKey: string | undefined;
  fields: readonly GridCardFieldGroup[] | undefined;
};

export type CardFormFieldKind = 'readonly' | 'switch' | 'select' | 'picker' | 'custom' | 'text' | 'multiline';

export type CardFormField<T extends object> = {
  key: string;
  column: GridColumn<T>;
  colIndex: number;
  title: string;
  kind: CardFormFieldKind;
  editor: GridColumnEditor<T> | undefined;
  // 下書きの値と、その表示の文字(セルと同じ文字。候補を選ぶ欄は選んだ候補の名前)。
  value: unknown;
  display: string;
  // 入力欄の文字(text / multiline)。
  text: string;
  inputType: 'text' | 'date' | 'time' | 'datetime-local';
  inputMode: 'decimal' | 'numeric' | undefined;
  step: number | undefined;
  // 入 / 切(switch)。
  checked: boolean;
  // 候補(select)と、今の値の番号(候補に無ければ -1)。
  options: readonly GridSelectEditorOption[];
  selectedIndex: number;
  changed: boolean;
  // 保存を止める文と、止めない印の文('mark')。
  error: string | null;
  mark: string | null;
};

export type CardFormGroup<T extends object> = { title: string | undefined; fields: readonly CardFormField<T>[] };

export type CardFormView<T extends object> = {
  rowKey: GridRowKey;
  status: CardFormLocation<T>['status'];
  // 表示の番号と rows の番号(並びから外れたら -1)。
  viewIndex: number;
  sourceIndex: number;
  // 直した欄を重ねた行(検査に通らない値は除く)。
  draft: T;
  title: string;
  groups: readonly CardFormGroup<T>[];
  // 行の全体の文と、画面に無い列の文。
  rowErrors: readonly string[];
  changedCount: number;
  canSave: boolean;
};

const EMPTY_OPTIONS: readonly GridSelectEditorOption[] = [];

// 候補を選ぶ欄のボタンの文字。選んだ名前がそのまま見えるように、列の valueFormatter が無ければ候補の名前にします(セルは値のまま)。
const resolvePickedLabel = <T extends object,>(
  column: GridColumn<T>,
  editor: GridColumnEditor<T> | undefined,
  value: unknown,
  draft: T,
): string | undefined =>
  column.valueFormatter !== undefined || editor?.type !== 'select' || isMultiSelectEditor(editor)
    ? undefined
    : resolveSelectEditorOptions(editor, draft).find((option) => Object.is(option.value, value))?.label;

export type CardDraft<T extends object> = {
  // 直した欄をすべて重ねた行から、'reject' の検査に通らない欄を除いたもの。
  draft: T;
  rejected: ReadonlyMap<string, string>;
};

// 下書きの行と、通らない欄の文。
export const resolveCardDraft = <T extends object,>(
  row: T,
  ops: ReadonlyMap<string, RowDraftOp<T>>,
  texts: ValidationLocaleText,
): CardDraft<T> => {
  const rejected = new Map<string, string>();
  const accepted: RowDraftOp<T>[] = [];
  const all = Array.from(ops.values());
  for (const op of all) {
    if (op.kind === 'column') {
      // 検査の row は、この欄だけ元の値の行です(セルの確定と同じ。値がオブジェクトの列を文字で上書きしない守りも今の値を見る)。
      const before = applyRowDraftOps(row, all.filter((other) => other !== op));
      const decision = decideCommitWrite(op.column, before, op.value, texts);
      if (decision.action === 'reject') {
        rejected.set(op.column.key, decision.message);
        continue;
      }
    }
    accepted.push(op);
  }
  return { draft: applyRowDraftOps(row, accepted), rejected };
};

// 保存を止める文のすべて(通らない欄 + validateRow)。無ければ null。
export const resolveCardErrors = <T extends object,>(
  draft: CardDraft<T>,
  validateRow: ((row: T) => unknown) | undefined,
): RowValidationErrors | null => {
  const result = runRowValidation(validateRow, draft.draft);
  if (result === null && draft.rejected.size === 0) {
    return null;
  }
  const fields = new Map(draft.rejected);
  for (const [key, message] of result?.fields ?? []) {
    if (!fields.has(key)) {
      fields.set(key, message);
    }
  }
  return { row: result?.row ?? null, fields };
};

const dataColumnsOf = <T extends object,>(columns: readonly GridColumn<T>[]): CardFormColumn<T>[] =>
  columns.flatMap((column, colIndex) => (isSyntheticColumnKey(column.key) ? [] : [{ column, colIndex }]));

// 欄のまとまり(fields が無ければ、見えている列を 1 つのまとまりに)。見えていない列のキーは飛ばします。
export const resolveCardFieldColumns = <T extends object,>(
  visibleColumns: readonly GridColumn<T>[],
  fields: readonly GridCardFieldGroup[] | undefined,
): { title: string | undefined; columns: CardFormColumn<T>[] }[] => {
  const all = dataColumnsOf(visibleColumns);
  if (fields === undefined) {
    return [{ title: undefined, columns: all }];
  }
  const seen = new Set<string>();
  return fields.flatMap((group) => {
    const columns = group.columns.flatMap((key) => {
      const entry = seen.has(key) ? undefined : all.find((candidate) => candidate.column.key === key);
      if (entry === undefined) {
        return [];
      }
      seen.add(key);
      return [entry];
    });
    return columns.length === 0 ? [] : [{ title: group.title, columns }];
  });
};

const resolveInput = <T extends object,>(
  editor: GridColumnEditor<T> | undefined,
  value: unknown,
): Pick<CardFormField<T>, 'inputType' | 'inputMode' | 'step'> => {
  switch (editor?.type) {
    case 'date':
      return { inputType: 'date', inputMode: undefined, step: undefined };
    case 'time':
    case 'datetime':
      // 標準の時刻の欄の刻みは秒なので、列の step(分)を直して渡します。
      return {
        inputType: editor.type === 'time' ? 'time' : 'datetime-local',
        inputMode: undefined,
        step: editor.step === undefined ? undefined : editor.step * 60,
      };
    case 'number': {
      // iPhone の数字のキーボードには「-」が無いので、負の数を打つ列(min が負か、今の値が負)は文字のキーボードのままにします。
      const negative = (editor.min !== undefined && editor.min < 0) || Number(value) < 0;
      return {
        inputType: 'text',
        inputMode: negative ? undefined : editor.integer === true ? 'numeric' : 'decimal',
        step: undefined,
      };
    }
    default:
      return { inputType: 'text', inputMode: undefined, step: undefined };
  }
};

const resolveKind = <T extends object,>(editor: GridColumnEditor<T> | undefined, editable: boolean): CardFormFieldKind => {
  if (!editable) {
    return 'readonly';
  }
  switch (editor?.type) {
    case 'checkbox':
      return 'switch';
    case 'select':
      return isMultiSelectEditor(editor) || isSearchSelectEditor(editor) ? 'picker' : 'select';
    case 'custom':
      return 'custom';
    case 'text':
      return editor.multiline === true ? 'multiline' : 'text';
    default:
      return 'text';
  }
};

// 標準の日付・時刻の欄は、決まった形の文字しか受け取りません(読めない値は空の欄になる)。
const startTextOf = <T extends object,>(column: GridColumn<T>, value: unknown, draft: T, inputType: string): string =>
  inputType === 'date' ? toDateInputValue(value) : toEditorStartText(column, value, draft);

// 値がオブジェクト({ id, name } など)で、文字から直す決まり(setValue / parseClipboardValue)の無い列か。何を打っても保存できない
//   (logic/objectValueGuard)ので、値だけを見せます。
const isObjectOnlyColumn = <T extends object,>(column: GridColumn<T>, editor: GridColumnEditor<T> | undefined, draft: T): boolean =>
  column.setValue === undefined &&
  column.parseClipboardValue === undefined &&
  editor?.type !== 'custom' &&
  !isMultiSelectEditor(editor) &&
  isFragileObject(draft[column.key as keyof T]);

// 計算の列(getValue だけで setValue の無い列)は書いても見た目が変わらないので、表の「検索と置換」や setCellValues と同じく書けない欄にします。
const isCardFieldEditable = <T extends object,>(
  args: Pick<CardFormArgs<T>, 'readOnly' | 'canEditCell'>,
  location: CardFormLocation<T>,
  draft: T,
  { column, colIndex }: CardFormColumn<T>,
): boolean =>
  location.status !== 'gone' &&
  !(column.getValue !== undefined && column.setValue === undefined) &&
  isCellEditable({ readOnly: args.readOnly, canEditCell: args.canEditCell }, Math.max(location.viewIndex, 0), colIndex, draft, column, {
    sourceRowIndex: location.sourceIndex < 0 ? Math.max(location.viewIndex, 0) : location.sourceIndex,
    rowKey: location.rowKey,
  });

// 打っている間に書けなくなった欄(保存する前に見直す。表のセルの編集と同じ)。下書きの行でも元の行でも書けない欄だけです
//   (ほかの欄を直したことで書けるようになった・書けなくなった欄は、画面で直せたとおりに保存する)。隠れただけの列は書けます。
export const findLockedCardOps = <T extends object,>(
  args: Pick<CardFormArgs<T>, 'readOnly' | 'canEditCell' | 'visibleColumns' | 'columns'>,
  location: CardFormLocation<T>,
  draft: T,
  ops: ReadonlyMap<string, RowDraftOp<T>>,
): GridColumn<T>[] => {
  const locked: GridColumn<T>[] = [];
  for (const op of ops.values()) {
    if (op.kind !== 'column') {
      continue;
    }
    const hasKey = (column: GridColumn<T>) => column.key === op.column.key;
    const visibleIndex = args.visibleColumns.findIndex(hasKey);
    const colIndex = visibleIndex >= 0 ? visibleIndex : args.columns.findIndex(hasKey);
    const column = visibleIndex >= 0 ? args.visibleColumns[visibleIndex] : args.columns[colIndex];
    const isEditable = (row: T) => column !== undefined && isCardFieldEditable(args, location, row, { column, colIndex });
    if (!isEditable(draft) && !isEditable(location.row)) {
      locked.push(column ?? op.column);
    }
  }
  return locked;
};

// 書けなくなった欄の直しを外した下書き(その欄の候補が書いたほかの項目も一緒に)。
export const dropCardOps = <T extends object,>(
  ops: ReadonlyMap<string, RowDraftOp<T>>,
  columns: readonly GridColumn<T>[],
): Map<string, RowDraftOp<T>> => {
  const keys = new Set(columns.map((column) => column.key));
  return new Map(
    Array.from(ops).filter(([, op]) => !(op.kind === 'column' ? keys.has(op.column.key) : op.from !== undefined && keys.has(op.from))),
  );
};

// 案内の文と、エラーか(読み上げと色を分ける)。
export const resolveCardNotice = (
  notice: CardFormNotice,
  texts: CardFormLocaleText & Pick<GridLocaleText, 'editCanceledWhileLoading'>,
): { text: string; error: boolean } | null => {
  if (notice === null) {
    return null;
  }
  if (typeof notice === 'string') {
    return { text: notice === 'waiting' ? texts.cardSaveWaiting : texts.editCanceledWhileLoading, error: false };
  }
  return {
    text:
      'failed' in notice
        ? formatLocaleText(texts.cardSaveFailed, { title: notice.failed })
        : formatLocaleText(texts.cardFieldsReverted, { columns: notice.reverted }),
    error: true,
  };
};

// 編集画面に見せるもの。
export const resolveCardFormView = <T extends object,>(
  state: CardFormState<T>,
  location: CardFormLocation<T>,
  args: CardFormArgs<T>,
): CardFormView<T> => {
  const { row } = location;
  const { localeTexts } = args;
  const separator = localeTexts.multiSelectSeparator;
  const cardDraft = resolveCardDraft(row, state.ops, localeTexts);
  const { draft, rejected } = cardDraft;
  const errors = state.validated ? resolveCardErrors(cardDraft, args.validateRow) : null;
  const shownErrors = new Set<string>();
  const groups = resolveCardFieldColumns(args.visibleColumns, args.fields).map((group) => ({
    title: group.title,
    fields: group.columns.map((entry): CardFormField<T> => {
      const { column, colIndex } = entry;
      const { key } = column;
      const op = state.ops.get(columnOpId(key));
      const isRejected = rejected.has(key);
      const editor = resolveColumnEditor(column, draft);
      // 通らない値の欄は、打った値をそのまま見せます(下書きには重ねていない)。
      const value = isRejected && op !== undefined ? op.value : getCellValue(draft, column);
      const kind = resolveKind(editor, isCardFieldEditable(args, location, draft, entry) && !isObjectOnlyColumn(column, editor, draft));
      const input = resolveInput(editor, value);
      const options = kind === 'select' && editor?.type === 'select' ? resolveSelectEditorOptions(editor, draft) : EMPTY_OPTIONS;
      const settled = op === undefined || state.validated || state.touched.has(key);
      const error = errors?.fields.get(key) ?? (settled ? rejected.get(key) : undefined) ?? null;
      if (error !== null) {
        shownErrors.add(key);
      }
      return {
        key,
        column,
        colIndex,
        title: column.title ?? key,
        kind,
        editor,
        value,
        display: (kind === 'picker' ? resolvePickedLabel(column, editor, value, draft) : undefined) ?? formatCellText(column, value, draft, separator),
        text: state.texts.get(key) ?? startTextOf(column, value, draft, input.inputType),
        ...input,
        checked: editor?.type === 'checkbox' && Object.is(value, editor.checkedValue ?? true),
        options,
        selectedIndex: options.findIndex((option) => Object.is(option.value, value)),
        changed: op !== undefined ? rowDraftOpDiffers(row, op) : state.ops.has(rowDraftOpId({ kind: 'field', key, value: undefined })),
        error,
        mark: error === null && settled ? getInvalidMessage(column, draft, value, localeTexts) : null,
      };
    }),
  }));
  const rowErrors: string[] = [];
  if (errors !== null) {
    if (errors.row !== null) {
      rowErrors.push(errors.row);
    }
    for (const [key, message] of errors.fields) {
      if (!shownErrors.has(key)) {
        rowErrors.push(message);
      }
    }
  }
  const titleColumn = resolveCardTitleColumn(args.visibleColumns, { title: args.titleKey, value: args.valueKey });
  return {
    rowKey: location.rowKey,
    status: location.status,
    viewIndex: location.viewIndex,
    sourceIndex: location.sourceIndex,
    draft,
    title: titleColumn === undefined ? '' : formatCellText(titleColumn, getCellValue(draft, titleColumn), draft, separator),
    groups,
    rowErrors,
    changedCount: countCardChanges(row, state.ops),
    canSave: location.status !== 'gone' && !args.readOnly,
  };
};

export const countCardChanges = <T extends object,>(row: T, ops: ReadonlyMap<string, RowDraftOp<T>>): number => {
  let count = 0;
  for (const op of ops.values()) {
    if (rowDraftOpDiffers(row, op)) {
      count += 1;
    }
  }
  return count;
};

// 候補を選ぶ画面に見せるもの。
export type CardPickerView = {
  columnKey: string;
  title: string;
  multiple: boolean;
  // 検索の欄を出すか。
  search: boolean;
  text: string;
  results: readonly SelectSearchResult[];
  // 選んでいる値(印を付ける候補)。
  selected: ReadonlySet<string>;
  // 打った文字をそのまま使う行(allowFreeText。無ければ null)。
  freeText: string | null;
  status: CardPickerState['status'];
  errorMessage: string | null;
};

export const toSelectedValues = (multiple: boolean, value: unknown): ReadonlySet<string> => {
  if (multiple) {
    return new Set(toMultiSelectValues(value));
  }
  return typeof value === 'string' && value !== '' ? new Set([value]) : new Set();
};

// 書けない欄に出す文字(入 / 切は言葉で、空は「—」で見せる)。候補を選ぶ欄のボタンの文字にも使います。
export const resolveCardFieldDisplay = <T extends object,>(
  field: Pick<CardFormField<T>, 'editor' | 'checked' | 'display'>,
  texts: Pick<CardFormLocaleText, 'cardOn' | 'cardOff' | 'cardEmpty'>,
): string => {
  if (field.editor?.type === 'checkbox') {
    return field.checked ? texts.cardOn : texts.cardOff;
  }
  return field.display === '' ? texts.cardEmpty : field.display;
};

export type CardFormActions = {
  // 下の大きなボタン。move が null の間は押せない(次の行を読み込んでいる。直した欄があれば押せて、読み込みを待って保存する)。
  //   save でなければ、聞いてから離れる。
  main: { label: string; move: CardFormMove | null; save: boolean };
  // 「前へ」が押せるか。
  canGoPrevious: boolean;
  // 離れる前に聞いている間の「保存して…」(保存できない行では null)。
  askSave: string | null;
};

// 画面の下のボタンと、確かめのボタンの文字。
export const resolveCardFormActions = (
  view: { changedCount: number; canSave: boolean; previous: unknown; next: unknown },
  asking: CardFormMove | null,
  texts: CardFormLocaleText,
): CardFormActions => {
  const save = view.changedCount > 0 && view.canSave;
  const toList = view.next === null;
  const askSave = {
    previous: texts.cardSavePrevious,
    next: texts.cardSaveNext,
    list: texts.cardSaveToList,
    row: texts.cardSaveOpen,
  };
  return {
    main: {
      label: toList ? (save ? texts.cardSaveToList : texts.cardToList) : save ? texts.cardSaveNext : texts.cardNext,
      move: toList ? { to: 'list' } : view.next === 'loading' && !save ? null : { to: 'next' },
      save,
    },
    canGoPrevious: view.previous !== null && view.previous !== 'loading',
    askSave: asking !== null && view.canSave ? askSave[asking.to] : null,
  };
};