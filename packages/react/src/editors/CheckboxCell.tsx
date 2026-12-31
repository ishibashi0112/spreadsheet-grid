// 追加(editor: checkbox): checkbox 列の既定セル描画です(直接トグル方式・編集セッションなし)。
//   glyph は行選択チェックボックス(RowSelectionCheckbox)を再利用し、role / aria-checked は
//   wrapper に付与します。クリックで即トグルします(セル選択の pointerdown と共存 — click は
//   同一要素で down/up した時のみ発火するため、ドラッグ範囲選択では誤トグルしません)。
//   ダブルクリックは click 2 回(トグル往復)として扱われます(Excel / AG Grid と同様)。
import { RowSelectionCheckbox } from '../view/RowSelectionCheckbox';
import type { GridResolvedSlot } from '../model/gridTypes';

type CheckboxCellProps = {
  checked: boolean;
  readOnly: boolean;
  // 変更(1.19.0 / 実アプリの点検 MR1-02): 押したときの修飾キーを渡します(範囲を足す Ctrl / ⌘ + クリックでは値を変えないため)。
  onToggle: (event: { ctrlKey: boolean; metaKey: boolean }) => void;
  // 追加(slot-props): classNames.checkbox の解決済みスロット(glyph へ転送)。
  slot?: GridResolvedSlot;
  // 追加(audit RD-10): アクセシブル名(列の見出し)。
  label?: string;
  // 追加(アクセシビリティ N-13): DOM の id。アクティブセルがこの列にあるときは、シェルの aria-activedescendant がセルではなくここを指す
  //   (セルを指すと、チェックが付いているかが読まれない)。
  id?: string | undefined;
};

export function CheckboxCell({
  checked,
  readOnly,
  onToggle,
  slot,
  label,
  id,
}: CheckboxCellProps) {
  return (
    <span
      role="checkbox"
      id={id}
      aria-checked={checked}
      aria-label={label}
      aria-disabled={readOnly || undefined}
      className="ssg-cell-checkbox"
      onClick={(event) => {
        if (!readOnly) {
          onToggle(event);
        }
      }}
    >
      <RowSelectionCheckbox
        slot={slot}
        state={checked ? 'checked' : 'unchecked'}
        disabled={readOnly}
      />
    </span>
  );
}

export default CheckboxCell;