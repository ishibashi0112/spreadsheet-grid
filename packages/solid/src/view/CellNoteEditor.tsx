// 追加(1.18.0 / 画面で書けるメモ): セルのメモの画面です(後から読むかたまり。view/lazyPopups の cellNoteEditorModule)。React 版の
//   view/CellNoteEditor.tsx と同じ DOM と class。開閉・位置・キー(Ctrl+Enter / Esc / Tab の行き来)・外を押したら保存は core
//   controllers/noteEditorController が持ち、ここは描くだけです。入力欄は値を追わず(打つたびに描き直さない)、閉じるときに
//   コントローラが文を読みます。見た目はポップアップの外装(.ssg-popover)と同じトークン(ダーク・テーマ・ダイアログの中の描く場所も同じ)。
//   - 描く場所は開いたときに 1 回決めます(右クリックメニューと同じ)。
//   - セルが替わったら入力欄を作り直します(初期値を替える。React 版の key と同じ)。
//   追加(2.4.0 / ポップアップの差し替え口の 2 回目): renderNoteEditor が中身を返したら、枠(role="dialog"・位置・キー)はこのまま
//   中身だけを描いたものにします(React 版と同じ)。ctx は読んだときに今の値(createLiveObject)、描く関数は createMemo の中で
//   呼びます(renderTopBar と同じ形)。入力欄はグリッドのもの(ctx.input。セルごとに 1 つ)。キーの案内は見えない文で残します。
import { Show, createEffect, createMemo, createSignal, createUniqueId, onCleanup, untrack } from 'solid-js';
import { Portal } from '@solidjs/web';
import { formatLocaleText, type FeatureLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import type { DEFAULT_CELL_NOTES_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import {
  NOTE_EDITOR_CUSTOM_CLASS,
  type NoteEditorSnapshot,
  type NoteEditorTarget,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/noteEditorController';
import type { GridNoteEditorContext, GridResolvedSlots } from '../model/gridTypes';
import { useGridPortal } from '../context/portal';
import { NOTE_EDITOR_CONTEXT_KEYS, usePopupSlots } from '../context/popupSlots';
import { createLiveObject } from '../primitives/liveObject';
import { sameFields } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/memo';
import { createPortalTokens } from '../primitives/portalTokens';
import { px } from '../primitives/style';

export type CellNoteEditorTexts = FeatureLocaleText<typeof DEFAULT_CELL_NOTES_LOCALE_TEXT>;

export type CellNoteEditorProps = {
  panelRef: { current: HTMLDivElement | null };
  inputRef: { current: HTMLTextAreaElement | null };
  onSave: () => void;
  onCancel: () => void;
  onRemove: () => void;
  // 描いた(セルが替わった)とき。位置を測り直し、入力欄へフォーカスを移します。
  onMounted: () => void;
  // 開いている間の状態(閉じたら部品ごと外す = 開いている間は target がある)。
  snapshot: NoteEditorSnapshot;
  texts: CellNoteEditorTexts;
  // Ctrl+Enter / ⌘+Enter(案内の文に入れるキーの表示)。
  saveKey: string;
  themeClassName?: string | undefined;
  slots?: GridResolvedSlots | undefined;
};

const targetKeyOf = (target: NoteEditorTarget | null): string | null =>
  target === null ? null : `${String(target.rowKey)}\u0000${target.columnKey}`;

export function CellNoteEditor(props: CellNoteEditorProps) {
  const portal = useGridPortal();
  const container = portal.container();
  const popupSlots = usePopupSlots();
  const renderNoteEditorFn = createMemo(() => popupSlots.renderNoteEditor);
  const [panel, setPanel] = createSignal<HTMLDivElement>();
  // 追加(1.18.0 の見直し): 入力欄の説明 = キーの案内(aria-describedby。React 版と同じ)。
  const hintId = createUniqueId();
  // 追加(2.12.0 / アクセシビリティ): ツールチップのうちメモのほかの文(cellInfo)も、入力欄の説明にします。
  const infoId = createUniqueId();
  let panelElement: HTMLDivElement | undefined;
  onCleanup(() => {
    if (props.panelRef.current === panelElement) {
      props.panelRef.current = null;
    }
  });
  const layout = createMemo(() => props.snapshot.layout);
  const targetKey = createMemo(() => targetKeyOf(props.snapshot.target));
  // 描いたら位置を測り直し、入力欄へフォーカスを移します(部品の読み込みが開いた後に終わったときも。effect は描いた後に走る)。
  createEffect(
    targetKey,
    (key) => {
      if (key !== null) {
        props.onMounted();
      }
    },
    { name: 'noteEditorMounted' },
  );
  const element = (
    <Show when={container}>
      {(mount) => (
        <Portal mount={mount()}>
          <Show when={props.snapshot.target}>
            {(target) => {
              const hintText = () =>
                target().readOnly
                  ? props.texts.noteEditorReadOnlyHint
                  : formatLocaleText(props.texts.noteEditorHint, { key: props.saveKey });
              // 入力欄(セルが替わったら作り直す = 初期値を替える)。内製の中身か描いた中身のどちらかに 1 回置きます。
              const input = (
                <Show when={targetKey()} keyed>
                  {(key: string) => {
                    // キーは要素を作り直す合図だけに使います。
                    void key;
                    return (
                      <textarea
                        ref={(node) => {
                          props.inputRef.current = node;
                        }}
                        class="ssg-note-editor-input"
                        aria-label={props.texts.noteEditorInput}
                        aria-describedby={target().cellInfo ? `${infoId} ${hintId}` : hintId}
                        rows={4}
                        // 初期値だけ(値は追わない。閉じるときにコントローラが入力欄から読む)。
                        value={untrack(() => target().original)}
                        readonly={target().readOnly}
                        spellcheck="false"
                      />
                    );
                  }}
                </Show>
              );
              // 操作の関数と文言は対象が替わっても作り直しません(作り直すと、描く関数の本体で読む書き方が中身を
              //   作り直してフォーカスが外れる。関数は呼んだときに props を読む。2.4.0 の見直し)。
              const save = () => props.onSave();
              const remove = () => props.onRemove();
              const cancel = () => props.onCancel();
              const noteTexts = createMemo(
                (): GridNoteEditorContext['texts'] => ({
                  title: props.texts.noteEditorTitle,
                  label: props.texts.noteEditorInput,
                  hint: formatLocaleText(props.texts.noteEditorHint, { key: props.saveKey }),
                  readOnlyHint: props.texts.noteEditorReadOnlyHint,
                  save: props.texts.noteEditorSave,
                  delete: props.texts.noteEditorDelete,
                  close: props.texts.noteEditorClose,
                }),
                { lazy: true, equals: sameFields },
              );
              const noteContext = createMemo(
                (): GridNoteEditorContext => ({
                  rowKey: target().rowKey,
                  columnKey: target().columnKey,
                  cellLabel: target().cellLabel,
                  readOnly: target().readOnly,
                  hasNote: target().original !== '',
                  input,
                  save,
                  remove,
                  cancel,
                  texts: noteTexts(),
                }),
                { lazy: true },
              );
              const liveNote = createLiveObject(NOTE_EDITOR_CONTEXT_KEYS, noteContext);
              const customContent = createMemo(() => {
                const render = renderNoteEditorFn();
                return render ? render(liveNote) : undefined;
              });
              const custom = () => customContent() !== undefined;
              return (
                <div
                  ref={(node) => {
                    panelElement = node;
                    props.panelRef.current = node;
                    setPanel(node);
                  }}
                  role="dialog"
                  aria-label={formatLocaleText(props.texts.noteEditorLabel, { cell: target().cellLabel })}
                  class={[
                    'ssg-popover',
                    'ssg-note-editor',
                    { [NOTE_EDITOR_CUSTOM_CLASS]: custom() },
                    props.themeClassName,
                    props.slots?.popover?.className,
                  ]}
                  style={{
                    ...props.slots?.popover?.style,
                    position: 'fixed',
                    // 最初の 1 回は位置を測る前なので、見えない所に置きます(次のフレームで決まる)。
                    top: px(layout()?.top ?? -10000),
                    left: px(layout()?.left ?? -10000),
                    // 描いた中身の枠は中身の幅(.ssg-note-editor--custom)。
                    width: layout() && !custom() ? px(layout()?.width ?? 0) : undefined,
                    'z-index': '1000',
                    ...(layout()?.maxHeight !== undefined
                      ? { 'max-height': px(layout()?.maxHeight ?? 0), 'overflow-y': 'auto' }
                      : null),
                  }}
                  // 押したこと・キーをグリッドへ伝えません(ポータルの中の操作がセルの選択やキーの処理にならないように)。
                  onPointerDown={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                  onContextMenu={(event) => event.stopPropagation()}
                >
                  <Show
                    when={custom()}
                    fallback={
                      <>
                        <div class="ssg-note-editor-header">
                          <span class="ssg-popover-title">{props.texts.noteEditorTitle}</span>
                          <span class="ssg-note-editor-cell" aria-hidden="true">
                            {target().cellLabel}
                          </span>
                        </div>
                        <Show when={target().cellInfo}>
                          <div id={infoId} class="ssg-note-editor-info">
                            {target().cellInfo}
                          </div>
                        </Show>
                        {input}
                        <div class="ssg-note-editor-actions">
                          <span id={hintId} class="ssg-note-editor-hint">
                            {hintText()}
                          </span>
                          <Show
                            when={!target().readOnly}
                            fallback={
                              <button type="button" class="ssg-filter-btn-secondary" onClick={() => props.onCancel()}>
                                {props.texts.noteEditorClose}
                              </button>
                            }
                          >
                            <Show when={target().original !== ''}>
                              <button type="button" class="ssg-filter-btn-secondary" onClick={() => props.onRemove()}>
                                {props.texts.noteEditorDelete}
                              </button>
                            </Show>
                            <button type="button" class="ssg-filter-btn-primary" onClick={() => props.onSave()}>
                              {props.texts.noteEditorSave}
                            </button>
                          </Show>
                        </div>
                      </>
                    }
                  >
                    {customContent()}
                    {/* 入力欄の説明(キーの案内)は見えない文で残します。 */}
                    <Show when={target().cellInfo}>
                      <span id={infoId} class="ssg-visually-hidden">
                        {target().cellInfo}
                      </span>
                    </Show>
                    <span id={hintId} class="ssg-visually-hidden">
                      {hintText()}
                    </span>
                  </Show>
                </div>
              );
            }}
          </Show>
        </Portal>
      )}
    </Show>
  );
  // 表で決まったトークン(--ssg-*)を画面へ写し、位置が変わるたびに描く場所のずれを打ち消します。
  createPortalTokens(panel, () => props.themeClassName, layout);
  return element;
}

export default CellNoteEditor;