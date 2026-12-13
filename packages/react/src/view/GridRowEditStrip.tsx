// 追加(1.20.0 / 行単位の編集 editMode="row"): 編集中の行の保存 / 取消の帯です。表の枠(.ssg-shell)の直下に置き、置き場所(編集中の
//   行の下か上の右端)は core の rowEditController.layoutStrip が測って書きます(描いた後とスクロールで)。左に検査を通らない欄の
//   メッセージ(押すとその欄を開く)と行のメッセージ、無ければ「行を編集中」、右に「保存」「取消」。押した所はグリッドの操作にしません
//   (core のポインタの扱いは帯の中を素通しする)。キーは core が受けます(帯のボタンの Enter / Space / Tab / Esc)。
import type { RowEditButton, RowEditMessage } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/rowEditController';

export type GridRowEditStripProps = {
  messages: readonly RowEditMessage[];
  texts: { save: string; cancel: string; label: string; hint: string };
  onPress: (button: RowEditButton) => void;
  onMessage: (columnKey: string | null) => void;
};

export function GridRowEditStrip({ messages, texts, onPress, onMessage }: GridRowEditStripProps) {
  return (
    <div className="ssg-row-edit-strip" data-ssg-row-edit-strip="" role="group" aria-label={texts.label}>
      <div className="ssg-row-edit-strip-messages" role="status" aria-live="polite">
        {messages.length === 0 ? (
          <span className="ssg-row-edit-strip-hint">{texts.hint}</span>
        ) : (
          messages.map((message) =>
            message.columnKey === null ? (
              <span key="\u0000row" className="ssg-row-edit-strip-row-error">
                {message.text}
              </span>
            ) : (
              <button
                key={message.columnKey}
                type="button"
                tabIndex={-1}
                className="ssg-row-edit-strip-error"
                onClick={() => onMessage(message.columnKey)}
              >
                {`${message.columnTitle ?? message.columnKey}: ${message.text}`}
              </button>
            ),
          )
        )}
      </div>
      <div className="ssg-row-edit-strip-actions">
        <button
          type="button"
          className="ssg-row-edit-strip-button ssg-row-edit-strip-button--save"
          data-ssg-row-edit-button="save"
          aria-keyshortcuts="Enter"
          onClick={() => onPress('save')}
        >
          {texts.save}
          <kbd aria-hidden="true">Enter</kbd>
        </button>
        <button
          type="button"
          className="ssg-row-edit-strip-button"
          data-ssg-row-edit-button="cancel"
          aria-keyshortcuts="Escape"
          onClick={() => onPress('cancel')}
        >
          {texts.cancel}
          <kbd aria-hidden="true">Esc</kbd>
        </button>
      </div>
    </div>
  );
}