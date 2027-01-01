// 追加(editor: checkbox): checkbox エディタ(直接トグル方式)の純粋ロジックです。
//   値マッピングは checkedValue(既定 true)/ uncheckedValue(既定 false)。checked 判定は
//   Object.is 一致のみで、それ以外の値はすべて unchecked 扱いです(indeterminate 表示は対象外)。
import type { GridColumn } from '../model/gridTypes.unbound';
import type { GridLocaleText } from '../model/gridTypes.core';
import { resolveColumnEditor } from './columnEditor';

type CheckboxValueOptions = {
  checkedValue?: unknown;
  uncheckedValue?: unknown;
};

// checked / unchecked の実値を解決します(未指定は true / false)。
export const resolveCheckboxValues = (
  editor: CheckboxValueOptions,
): { checkedValue: unknown; uncheckedValue: unknown } => ({
  checkedValue: editor.checkedValue ?? true,
  uncheckedValue: editor.uncheckedValue ?? false,
});

export const isCheckboxChecked = (
  value: unknown,
  editor: CheckboxValueOptions,
): boolean => Object.is(value, resolveCheckboxValues(editor).checkedValue);

export const toggleCheckboxValue = (
  value: unknown,
  editor: CheckboxValueOptions,
): unknown => {
  const { checkedValue, uncheckedValue } = resolveCheckboxValues(editor);
  return Object.is(value, checkedValue) ? uncheckedValue : checkedValue;
};

// checkbox の既定パーサです(ペースト / クリア経路用)。'' → uncheckedValue /
//   checked・unchecked の文字列表現に一致 → 対応値 / 'true'・'1'(大文字小文字無視)→ checked /
//   それ以外 → uncheckedValue(2 値列に不正値を持ち込まない)。
export const parseCheckboxEditorValue = (
  raw: string,
  editor: CheckboxValueOptions,
): unknown => {
  const { checkedValue, uncheckedValue } = resolveCheckboxValues(editor);
  if (raw === '') {
    return uncheckedValue;
  }
  if (raw === String(checkedValue)) {
    return checkedValue;
  }
  if (raw === String(uncheckedValue)) {
    return uncheckedValue;
  }
  const lowered = raw.toLowerCase();
  if (lowered === 'true' || lowered === '1') {
    return checkedValue;
  }
  return uncheckedValue;
};

// 読み上げの名前(下の resolveCheckboxCellLabel)を付けうる列か。行と値を読まずに列だけで決めます(Solid 版は、付けえない列の
//   セルで行と値を読むと、行が替わるたびにセルの属性をすべて計算し直すため)。
export const canLabelCheckboxCell = <T extends object,>(column: GridColumn<T>): boolean =>
  column.renderCell === undefined && (column.editorForRow !== undefined || column.editor?.type === 'checkbox');

// 追加(アクセシビリティ N-13 / N-14): checkbox の列のセル(既定のチェックボックスを描くセル)の読み上げの名前です。
//   セルの名前は中のチェックボックスの名前(列の見出し)になり、チェックが付いているかが読まれません。
//   中のチェックボックスを aria-activedescendant で指すと、NVDA が表の操作をやめて(ブラウズモードに戻って)矢印キーが
//   表に届かなくなるので、セルを指したまま、セルの名前を「チェックあり / なし」にします(列の見出しは読み上げソフトが足す)。
//   既定のチェックボックスを描かないセル(renderCell の列・ほかのエディタ)は undefined です。
export const resolveCheckboxCellLabel = <T extends object,>(
  column: GridColumn<T>,
  row: T,
  value: unknown,
  texts: Pick<GridLocaleText, 'checkboxOn' | 'checkboxOff'>,
): string | undefined => {
  if (!canLabelCheckboxCell(column)) {
    return undefined;
  }
  const editor = resolveColumnEditor(column, row);
  return editor?.type === 'checkbox'
    ? isCheckboxChecked(value, editor)
      ? texts.checkboxOn
      : texts.checkboxOff
    : undefined;
};