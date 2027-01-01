// 追加(/lazy の基本の部品の後読み 2027-01-01): エディタの画面を後から読む包みです。編集そのもの(開始・確定・取り消し)は最初から
//   持つので、届くのを待つのは画面だけです。届く前に打った文字とキーは core controllers/editorWaitController が控えます。
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { createEditorWait, type EditorWait } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/editorWaitController';
import { createLatePart } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/latePart';
import { resolveLateEditorFeature } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/lazyFeatures';
import { valueText } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/valueText';
import type CellEditorLayer from './CellEditorLayer';
import type { CellEditorPart } from './features/cellEditorPart';
import { useIsomorphicLayoutEffect } from './hooks/useController';
import { featureLoader } from './lazyFeatureLoader';

const cellEditorLatePart = /* @__PURE__ */ createLatePart<CellEditorPart, 'cellEditor'>(featureLoader, 'cellEditor');
const getServerPart = (): undefined => undefined;

// 編集中で画面がまだのときだけ描く目印です(見えない。ここから表のルートを探して、キーを控える)。
//   画面の部品のほかに、その列のエディタの機能(日付と時刻・検索できる選択)も届くまで待ちます。
function EditorWaitMarker({ typed, feature, onCancel, onWait }: { typed: boolean; feature: ReturnType<typeof resolveLateEditorFeature>; onCancel: () => void; onWait: (wait: EditorWait | null) => void }) {
  const markerRef = useRef<HTMLSpanElement | null>(null);
  const startRef = useRef({ typed, feature, onCancel, onWait });
  useIsomorphicLayoutEffect(() => {
    const { typed: startedByTyping, feature: editorFeature, onCancel: cancel, onWait: report } = startRef.current;
    const marker = markerRef.current;
    const wait = marker && createEditorWait(marker, { typed: startedByTyping, cancel });
    report(wait);
    featureLoader.load(editorFeature === undefined ? ['cellEditor'] : ['cellEditor', editorFeature]).catch(() => {
      wait?.drop();
      cancel();
    });
  }, []);
  return <span ref={markerRef} hidden />;
}

export function LateCellEditorLayer<T extends object>(props: Parameters<typeof CellEditorLayer<T>>[0]) {
  const part = useSyncExternalStore(cellEditorLatePart.subscribe, cellEditorLatePart.get, getServerPart);
  const waitRef = useRef<EditorWait | null>(null);
  const editing = props.rect !== null && props.editorSession !== null;
  const feature = resolveLateEditorFeature(props.editor);
  const arrived =
    part !== undefined &&
    (!editing ||
      (feature !== 'selectSearch' || props.SearchSelectEditor !== undefined) &&
        (feature !== 'dateTimeEditors' || props.DateTimeEditor !== undefined));
  // 画面が届いて描かれたら控えを入れ直し、届く前に編集が終わったら捨てます。
  useEffect(() => {
    if (!editing) {
      waitRef.current?.drop();
      waitRef.current = null;
    } else if (arrived) {
      waitRef.current?.arrive();
      waitRef.current = null;
    }
  }, [editing, arrived]);
  useEffect(
    () => () => {
      waitRef.current?.drop();
      waitRef.current = null;
    },
    [],
  );
  if (arrived) {
    return <part.CellEditorLayer<T> {...props} />;
  }
  const session = props.editorSession;
  return editing && session ? (
    <EditorWaitMarker
      key={`${typeof session.rowKey}:${session.rowKey}:${session.column.key}`}
      feature={feature}
      typed={props.initialValue !== valueText(session.value)}
      onCancel={props.onCancel}
      onWait={(wait) => {
        waitRef.current?.drop();
        waitRef.current = wait;
      }}
    />
  ) : null;
}