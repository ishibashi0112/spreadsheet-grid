// 追加(1.20.0 / 行単位の編集 editMode="row"): 編集中の行の保存 / 取消の帯です(機能 features/rowEdit の部品。公開しない)。React 版の
//   view/GridRowEditStrip.tsx と同じ DOM と class: 表の枠(.ssg-shell)の直下に置き、置き場所(編集中の行の下か上の右端)は core の
//   rowEditController.layoutStrip が測って書きます(描いた後とスクロールで)。左に検査を通らない欄のメッセージ(押すとその欄を開く)と
//   行のメッセージ、無ければ「行を編集中」、右に「保存」「取消」。キーは core が受けます。
import { For, Show } from 'solid-js';
import type { RowEditButton, RowEditMessage } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/rowEditController';

export type GridRowEditStripProps = {
  messages: readonly RowEditMessage[];
  texts: { save: string; cancel: string; label: string; hint: string };
  onPress: (button: RowEditButton) => void;
  onMessage: (columnKey: string | null) => void;
};

export function GridRowEditStrip(props: GridRowEditStripProps) {
  return (
    <div class="ssg-row-edit-strip" data-ssg-row-edit-strip="" role="group" aria-label={props.texts.label}>
      <div class="ssg-row-edit-strip-messages" role="status" aria-live="polite">
        <Show when={props.messages.length > 0} fallback={<span class="ssg-row-edit-strip-hint">{props.texts.hint}</span>}>
          <For each={props.messages} keyed={(message) => message.columnKey ?? '\u0000row'}>
            {(message) => (
              <Show
                when={message().columnKey !== null}
                fallback={<span class="ssg-row-edit-strip-row-error">{message().text}</span>}
              >
                <button
                  type="button"
                  tabindex={-1}
                  class="ssg-row-edit-strip-error"
                  onClick={() => props.onMessage(message().columnKey)}
                >
                  {`${message().columnTitle ?? message().columnKey}: ${message().text}`}
                </button>
              </Show>
            )}
          </For>
        </Show>
      </div>
      <div class="ssg-row-edit-strip-actions">
        <button
          type="button"
          class="ssg-row-edit-strip-button ssg-row-edit-strip-button--save"
          data-ssg-row-edit-button="save"
          aria-keyshortcuts="Enter"
          onClick={() => props.onPress('save')}
        >
          {props.texts.save}
          <kbd aria-hidden="true">Enter</kbd>
        </button>
        <button
          type="button"
          class="ssg-row-edit-strip-button"
          data-ssg-row-edit-button="cancel"
          aria-keyshortcuts="Escape"
          onClick={() => props.onPress('cancel')}
        >
          {props.texts.cancel}
          <kbd aria-hidden="true">Esc</kbd>
        </button>
      </div>
    </div>
  );
}