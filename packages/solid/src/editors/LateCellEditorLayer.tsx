// 追加(/lazy の基本の部品の後読み 2027-01-01): エディタの画面を後から読む包みです(React 版の LateCellEditorLayer.tsx と同じ役目)。
//   編集そのもの(開始・確定・取り消し)は最初から持つので、届くのを待つのは画面だけです。届く前に打った文字とキーは
//   core controllers/editorWaitController が控えます。
//   読み込み済みの部品は外の値なので signal に写し、写すのは購読の知らせと onSettled の中だけです(lazySpreadsheetGrid.tsx と同じ。
//   solid-js の skills/reactivity-diagnostics の REACTIVE_WRITE_IN_OWNED_SCOPE)。
import { Show, createEffect, createMemo, createSignal, isHydrating, onCleanup, onSettled } from 'solid-js';
import { isServer } from '@solidjs/web';
import { createEditorWait, type EditorWait } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/editorWaitController';
import { createLatePart } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/latePart';
import { resolveLateEditorFeature } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/lazyFeatures';
import { valueText } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/valueText';
import type { CellEditorPart } from '../features/cellEditorPart';
import { featureLoader } from '../lazyFeatureLoader';
import { passErrorToBoundary } from '../primitives/effectApply';
import type { CellEditorLayer } from './CellEditorLayer';

const cellEditorLatePart = /* @__PURE__ */ createLatePart<CellEditorPart, 'cellEditor'>(featureLoader, 'cellEditor');

// 編集中で画面がまだのときだけ描く目印です(見えない。ここから表のルートを探して、キーを控える)。
//   画面の部品のほかに、その列のエディタの機能(日付と時刻・検索できる選択)も届くまで待ちます。
function EditorWaitMarker(props: {
  isTyped: () => boolean;
  feature: () => ReturnType<typeof resolveLateEditorFeature>;
  onCancel: () => void;
  onWait: (wait: EditorWait | null) => void;
}) {
  let marker: HTMLSpanElement | undefined;
  onSettled(() => {
    const cancel = () => props.onCancel();
    const wait = marker ? createEditorWait(marker, { typed: props.isTyped(), cancel }) : null;
    props.onWait(wait);
    const feature = props.feature();
    featureLoader.load(feature === undefined ? ['cellEditor'] : ['cellEditor', feature]).catch(() => {
      wait?.drop();
      cancel();
    });
  });
  return <span ref={(element) => (marker = element)} hidden />;
}

export function LateCellEditorLayer<T extends object>(props: Parameters<typeof CellEditorLayer<T>>[0]) {
  const [part, setPart] = createSignal<CellEditorPart | undefined>(
    isServer || isHydrating() ? undefined : cellEditorLatePart.get(),
    { name: 'lateCellEditorPart' },
  );
  onSettled(() => {
    const sync = () => {
      setPart(cellEditorLatePart.get());
    };
    sync();
    return cellEditorLatePart.subscribe(sync);
  });
  const editingSession = createMemo(() => (props.rect !== null ? props.sessionId : null));
  const editorFeature = () => resolveLateEditorFeature(props.editor);
  // 描ける部品(編集中の列のエディタの機能がまだなら undefined)。
  const readyPart = createMemo(() => {
    const feature = editingSession() === null ? undefined : editorFeature();
    const ready =
      (feature !== 'selectSearch' || props.SearchSelectEditor !== undefined) &&
      (feature !== 'dateTimeEditors' || props.DateTimeEditor !== undefined);
    return ready ? part() : undefined;
  });
  let wait: EditorWait | null = null;
  const dropWait = () => {
    wait?.drop();
    wait = null;
  };
  // 画面が届いて描かれたら控えを入れ直し、届く前に編集が終わったら捨てます。
  createEffect(
    () => (editingSession() === null ? 'idle' : readyPart() === undefined ? 'waiting' : 'arrived'),
    {
      effect: (state) => {
        if (state === 'idle') {
          dropWait();
        } else if (state === 'arrived') {
          wait?.arrive();
          wait = null;
        }
      },
      // 行の非同期の取り直しが失敗したとき、同じエラーを console へ出さずに <Errored> へ渡します(S7-02)。
      error: passErrorToBoundary,
    },
  );
  onCleanup(dropWait);
  return (
    <Show
      when={readyPart()}
      keyed
      fallback={
        <Show when={editingSession()} keyed>
          {/* 編集ごとに作り直すため、値を受け取る関数の形で書きます。 */}
          {/* eslint-disable-next-line @typescript-eslint/no-unused-vars */}
          {(_session) => (
            <EditorWaitMarker
              feature={editorFeature}
              isTyped={() => props.initialValue() !== valueText(props.session?.value)}
              onCancel={() => props.onCancel()}
              onWait={(next) => {
                dropWait();
                wait = next;
              }}
            />
          )}
        </Show>
      }
    >
      {(arrived) => <arrived.CellEditorLayer<T> {...props} />}
    </Show>
  );
}