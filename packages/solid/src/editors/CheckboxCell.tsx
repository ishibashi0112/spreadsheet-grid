// checkbox エディタの列のセル(押すと値を反転)。React 版の editors/CheckboxCell.tsx と同じ DOM と class。
import type { GridResolvedSlot } from '../model/gridTypes';
import { RowSelectionCheckbox } from '../view/RowSelectionCheckbox';
import { markClickTarget } from '../primitives/clickTarget';

type CheckboxCellProps = {
  checked: boolean;
  readOnly: boolean;
  // 変更(1.19.0 / 実アプリの点検 MR1-02): 押したときの修飾キーを渡します(範囲を足す Ctrl / ⌘ + クリックでは値を変えないため)。
  onToggle: (event: { ctrlKey: boolean; metaKey: boolean }) => void;
  slot?: GridResolvedSlot | undefined;
  label?: string | undefined;
  // 追加(アクセシビリティ N-13): DOM の id。アクティブセルがこの列にあるときは、シェルの aria-activedescendant がセルではなくここを指す。
  id?: string | undefined;
};

export function CheckboxCell(props: CheckboxCellProps) {
  return (
    <span
      role="checkbox"
      id={props.id}
      aria-checked={props.checked ? 'true' : 'false'}
      aria-label={props.label}
      aria-disabled={props.readOnly ? 'true' : undefined}
      class="ssg-cell-checkbox"
      ref={markClickTarget}
      onClick={(event) => {
        if (!props.readOnly) {
          props.onToggle(event);
        }
      }}
    >
      <RowSelectionCheckbox slot={props.slot} state={props.checked ? 'checked' : 'unchecked'} disabled={props.readOnly} />
    </span>
  );
}