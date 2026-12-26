// 試作(カード表示 2026-12-26): 1 件の編集画面です。初めて開いたときに後から読むかたまり。書き込みと検査は表のハンドルの
//   setCellValues(貼り付けと同じ規則・元に戻す 1 回・変更の追跡・validate / validateRow・serverSide の書き戻し)に任せます。
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { GridColumn, GridRowKey, SpreadsheetGridHandle, SpreadsheetGridProps } from '../model/gridTypes';
import type { CardViewOptions } from './CardViewLayer';
import { useController, useIsomorphicLayoutEffect } from '../hooks/useController';
import type { RowModel } from './cardViewTypes';
import { createSwipeBackController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/swipeBackController';
import { resolveColumnEditor } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/columnEditor';
import { formatCellText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cellText';
import { toEditorStartText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/editorValues';
import { resolveSelectEditorOptions, toMultiSelectValues } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/multiSelect';
import { getCellValue, isCellEditable, resolveCanEditCellContext } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/permissions';

export type CardFormProps<T extends object> = {
  handle: SpreadsheetGridHandle<T>;
  rowModel: RowModel<T>;
  rowCount: number;
  rowKey: GridRowKey;
  columns: readonly { column: GridColumn<T>; colIndex: number }[];
  options: CardViewOptions<T>;
  readOnly: boolean;
  canEditCell: SpreadsheetGridProps<T>['canEditCell'];
  onMove: (rowKey: GridRowKey) => void;
  onClose: () => void;
};

type Draft = Record<string, unknown>;
// 保存していない変更があるまま離れようとしたときに聞くこと。
type Leaving = { saveLabel: string; go: () => void };
const same = (a: unknown, b: unknown) =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v, i) => v === b[i]) : Object.is(a, b);

// 今の並びで隣のデータ行(グループ行・ラベル行・入力行・未ロードの行は飛ばす)。100 万行でもキーの配列は作らない。
const findNeighbor = <T extends object>(model: RowModel<T>, count: number, from: number, step: 1 | -1): GridRowKey | null => {
  for (let index = from + step; index >= 0 && index < count; index += step) {
    if (model.getGroupRow?.(index) || model.getLabelRow?.(index) || model.newRow?.index === index) continue;
    if (model.getRow(index) != null) return model.getRowKey(index) ?? null;
    return null;
  }
  return null;
};

export function CardForm<T extends object>(props: CardFormProps<T>) {
  const { handle, rowModel, rowKey, columns, options } = props;
  const uid = useId();
  const [draft, setDraft] = useState<Draft>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [asking, setAsking] = useState<Leaving | null>(null);
  const [openCustom, setOpenCustom] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const formRef = useRef<HTMLElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);

  const liveRow = handle.getRow(rowKey);
  // 開いている間に絞り込みや取り直しで行が今の並びから外れても、最後に見た行を見せ続ける。
  const [lastRow, setLastRow] = useState(liveRow);
  if (liveRow !== null && liveRow !== lastRow) setLastRow(liveRow);
  const row = liveRow ?? lastRow;
  const fullIndex = handle.getViewRowIndex(rowKey);
  const viewIndex = fullIndex < 0 ? -1 : fullIndex - (rowModel.pageStart ?? 0);
  // 今の並びから外れたとき、前後へ送れるように最後の位置を覚える。
  const [lastIndex, setLastIndex] = useState(viewIndex);
  if (viewIndex >= 0 && viewIndex !== lastIndex) setLastIndex(viewIndex);

  useIsomorphicLayoutEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  // iOS の Safari はソフトキーボードが出ても fixed の高さを縮めないので、見えている高さに合わせる(下の「保存して次へ」を隠さない)。
  useEffect(() => {
    const viewport = window.visualViewport;
    const element = formRef.current;
    if (options.form === 'grid' || !viewport || !element) return;
    const sync = () => {
      element.style.height = `${viewport.height}px`;
      element.style.top = `${viewport.offsetTop}px`;
    };
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
    };
  }, [options.form]);

  const byKey = new Map(columns.map((entry) => [entry.column.key, entry]));
  const startValue = (column: GridColumn<T>): unknown => {
    if (row === null) return undefined;
    const editor = resolveColumnEditor(column, row);
    const value = getCellValue(row, column);
    if (editor?.type === 'checkbox') return Object.is(value, editor.checkedValue ?? true);
    if (editor?.type === 'select') return editor.multiple === true ? [...toMultiSelectValues(value)] : (value ?? '');
    if (editor?.type === 'custom') return value;
    return toEditorStartText(column, value, row);
  };
  const dirtyKeys = Object.keys(draft).filter((key) => {
    const entry = byKey.get(key);
    return entry !== undefined && !same(draft[key], startValue(entry.column));
  });
  const swipe = useController(createSwipeBackController, {
    enabled: asking === null,
    canLeave: dirtyKeys.length === 0,
    onLeave: props.onClose,
    onBlocked: () => setAsking({ saveLabel: '保存して一覧へ', go: () => swipe.leave() }),
  });
  useEffect(() => {
    if (formRef.current) swipe.attach(formRef.current);
  }, [swipe]);

  if (row === null) return null;

  const toCellValue = (column: GridColumn<T>, value: unknown): unknown => {
    const editor = resolveColumnEditor(column, row);
    if (editor?.type === 'checkbox') return value === true ? (editor.checkedValue ?? true) : (editor.uncheckedValue ?? false);
    return value;
  };

  const run = (keys: readonly string[], source: Draft, dryRun: boolean) => {
    const result = handle.setCellValues(
      keys.map((columnKey) => ({ rowKey, columnKey, value: toCellValue(byKey.get(columnKey)!.column, source[columnKey]) })),
      { dryRun },
    );
    const bad: Record<string, string> = {};
    for (const skip of result.skipped) {
      if (skip.reason === 'unchanged') continue;
      bad[skip.columnKey] = skip.message ?? (skip.reason === 'notShown' ? '絞り込みで一覧から外れたため書けません' : `書けません(${skip.reason})`);
    }
    const marked = Object.fromEntries(result.marked.map((mark) => [mark.columnKey, mark.message]));
    const merge = (next: Record<string, string>) => (previous: Record<string, string>) => {
      const rest = { ...previous };
      for (const key of keys) delete rest[key];
      return { ...rest, ...next };
    };
    setErrors(merge(bad));
    setMarks(merge(marked));
    return { bad: Object.keys(bad), saved: result.saved };
  };

  const save = (): boolean => {
    if (dirtyKeys.length === 0) return true;
    const checked = run(dirtyKeys, draft, true);
    if (checked.bad.length > 0) {
      formRef.current?.querySelector<HTMLElement>(`[data-ssg-field="${CSS.escape(checked.bad[0])}"]`)?.focus();
      return false;
    }
    const { saved } = run(dirtyKeys, draft, false);
    void saved?.then((ok) => {
      if (!ok) setNotice('サーバーに保存できませんでした');
    });
    setDraft({});
    return true;
  };

  const change = (key: string, value: unknown) => {
    const next = { ...draft, [key]: value };
    setDraft(next);
    if (errors[key] !== undefined) run([key], next, true);
  };
  const leave = (saveLabel: string, go: () => void) => (dirtyKeys.length > 0 ? setAsking({ saveLabel, go }) : go());
  const backToList = () => leave('保存して一覧へ', () => swipe.leave());
  const at = viewIndex >= 0 ? viewIndex : lastIndex;
  const previousKey = findNeighbor(rowModel, props.rowCount, at, -1);
  // 並びから外れた後は、同じ位置に次の行が来ている。
  const nextKey = findNeighbor(rowModel, props.rowCount, viewIndex >= 0 ? at : at - 1, 1);
  const move = (key: GridRowKey) => {
    setDraft({});
    setErrors({});
    setMarks({});
    setOpenCustom(null);
    props.onMove(key);
    titleRef.current?.focus({ preventScroll: true });
    formRef.current?.querySelector('.ssg-card-form-fields')?.scrollTo(0, 0);
  };
  const saveAndNext = () => {
    // 次の行は保存の前に決める(保存で絞り込みや並びが変わっても飛ばない)。
    const target = nextKey;
    if (!save()) return;
    if (target === null) swipe.leave();
    else move(target);
  };

  const title = options.title ?? columns[0]?.column.key;
  const titleEntry = title !== undefined ? byKey.get(title) : undefined;
  const titleText = titleEntry ? formatCellText(titleEntry.column, getCellValue(row, titleEntry.column), row) : String(rowKey);
  const groups = options.fields ?? [columns.map(({ column }) => column.key)];

  const renderField = (key: string): ReactNode => {
    const entry = byKey.get(key);
    if (!entry) return null;
    const { column, colIndex } = entry;
    const editor = resolveColumnEditor(column, row);
    const editable =
      viewIndex >= 0 &&
      isCellEditable({ readOnly: props.readOnly, canEditCell: props.canEditCell }, viewIndex, colIndex, row, column, resolveCanEditCellContext(rowModel, viewIndex));
    const id = `${uid}-${key}`;
    const message = errors[key] ?? marks[key];
    const text = formatCellText(column, getCellValue(row, column), row);
    if (!editable) {
      return (
        <div key={key} className="ssg-card-field ssg-card-field--readonly">
          <span>{column.title}</span>
          <output>{editor?.type === 'checkbox' ? (startValue(column) === true ? 'はい' : 'いいえ') : text === '' ? '—' : text}</output>
        </div>
      );
    }
    const value = key in draft ? draft[key] : startValue(column);
    const common = {
      id,
      'data-ssg-field': key,
      'aria-invalid': errors[key] !== undefined || undefined,
      'aria-describedby': message !== undefined ? `${id}-m` : undefined,
      onBlur: () => {
        if (key in draft) run([key], draft, true);
      },
    } as const;
    let control: ReactNode;
    if (editor?.type === 'checkbox') {
      control = <input {...common} onBlur={undefined} type="checkbox" role="switch" checked={value === true} onChange={(event) => change(key, event.target.checked)} />;
    } else if (editor?.type === 'select' && editor.multiple === true) {
      const selected = value as string[];
      control = (
        <select {...common} multiple value={selected} onChange={(event) => change(key, Array.from(event.target.selectedOptions, (option) => option.value))}>
          {resolveSelectEditorOptions(editor, row).map((option) => <option key={String(option.value)} value={String(option.value)}>{option.label}</option>)}
        </select>
      );
    } else if (editor?.type === 'select') {
      const choices = resolveSelectEditorOptions(editor, row);
      const index = choices.findIndex((option) => Object.is(option.value, value));
      control = (
        <select {...common} value={index} onChange={(event) => change(key, choices[Number(event.target.value)]?.value ?? '')}>
          {index < 0 && <option value={-1}>{text}</option>}
          {choices.map((option, optionIndex) => <option key={optionIndex} value={optionIndex}>{option.label}</option>)}
        </select>
      );
    } else if (editor?.type === 'custom') {
      const sourceRowIndex = rowModel.getSourceIndex(viewIndex) ?? viewIndex;
      control =
        openCustom === key ? (
          <span className="ssg-card-custom">
            {editor.render({
              row,
              rowIndex: viewIndex,
              sourceRowIndex,
              rowKey,
              colIndex,
              column,
              value,
              initialText: String(value ?? ''),
              align: column.align,
              commit: (next: unknown) => {
                change(key, next);
                setOpenCustom(null);
                return { status: 'committed' } as never;
              },
              cancel: () => setOpenCustom(null),
            })}
          </span>
        ) : (
          <button {...common} type="button" className="ssg-card-custom-open" onClick={() => setOpenCustom(key)}>
            {key in draft ? String(draft[key] ?? '') : text || '—'}
          </button>
        );
    } else {
      const type = editor?.type === 'date' ? 'date' : editor?.type === 'time' ? 'time' : editor?.type === 'datetime' ? 'datetime-local' : 'text';
      const inputMode = editor?.type === 'number' ? 'decimal' : undefined;
      control =
        editor?.type === 'text' && editor.multiline ? (
          <textarea {...common} rows={3} value={String(value ?? '')} onChange={(event) => change(key, event.target.value)} />
        ) : (
          <input {...common} type={type} inputMode={inputMode} autoComplete="off" value={String(value ?? '')} onChange={(event) => change(key, event.target.value)} />
        );
    }
    return (
      <div key={key} className="ssg-card-field-row">
        <div className={`ssg-card-field${dirtyKeys.includes(key) ? ' ssg-card-field--changed' : ''}`}>
          <label htmlFor={id}>{column.title}</label>
          {control}
        </div>
        {message !== undefined && <p id={`${id}-m`} role="alert" className={errors[key] !== undefined ? 'ssg-card-error' : 'ssg-card-mark'}>{message}</p>}
      </div>
    );
  };

  return (
    <section
      ref={formRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${titleText}を直す`}
      className={`ssg-card-form ssg-card-form--${options.form ?? 'screen'}`}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
          event.stopPropagation();
          if (asking) setAsking(null);
          else backToList();
        }
      }}
    >
      <header>
        <button type="button" onClick={backToList}>‹ 一覧</button>
        <span>{(rowModel.pageStart ?? 0) + at + 1} / {handle.getRowCounts().shown}</span>
      </header>
      <div className="ssg-card-form-fields">
        <h2 ref={titleRef} tabIndex={-1}>{titleText}</h2>
        {viewIndex < 0 && <p className="ssg-card-mark" role="status">この行は今の絞り込みから外れました。</p>}
        {notice !== null && <p className="ssg-card-error" role="alert">{notice}</p>}
        {groups.map((keys, index) => <div key={index} className="ssg-card-form-group">{keys.map(renderField)}</div>)}
      </div>
      <footer>
        <button type="button" className="ssg-card-form-previous" disabled={previousKey === null} onClick={() => previousKey !== null && leave('保存して前へ', () => move(previousKey))}>前へ</button>
        <button type="button" className="ssg-card-form-main" onClick={saveAndNext}>
          {dirtyKeys.length > 0 ? (nextKey === null ? '保存して一覧へ' : '保存して次へ') : nextKey === null ? '一覧へ' : '次へ'}
        </button>
      </footer>
      {asking !== null && (
        <div className="ssg-card-ask">
          <div role="alertdialog" aria-label="保存していない変更">
            <p>保存していない変更が {dirtyKeys.length} 件あります</p>
            <button type="button" className="ssg-card-ask-save" autoFocus onClick={() => { setAsking(null); if (save()) asking.go(); }}>{asking.saveLabel}</button>
            <button type="button" className="ssg-card-ask-discard" onClick={() => { setAsking(null); setDraft({}); asking.go(); }}>変更を捨てる</button>
            <button type="button" onClick={() => setAsking(null)}>続けて直す</button>
          </div>
        </div>
      )}
    </section>
  );
}
