// 追加(2.10.0 / カード表示 view="cards"): 1 件の編集画面(後から読むかたまり view/CardForm)を読んで描く器です(React 版の
//   view/CardFormHost.tsx と同じ)。一覧の間は暇なときに先に読み、開く行が決まったら描きます。
import { createEffect, createMemo, Show, untrack } from 'solid-js';
import type { GridRowKey } from '../model/gridTypes';
import type { CardFormProps } from './CardForm';
import { cardFormModule, createLazyModuleSignal, type CardFormViews } from './lazyPopups';

// 開く行(null = 開いていない)。key が null は、編集画面に「閉じて」と伝えている間(直した欄があれば聞いてから閉じる)。
export type CardRequest = { key: GridRowKey | null } | null;

export type CardFormHostProps<T extends object> = Omit<CardFormProps<T>, 'initialKey'> & {
  request: CardRequest;
  prefetch: boolean;
  // すぐ閉じる(読み込みの失敗・編集画面を描く前に閉じた)。
  onClose: () => void;
};

export function CardFormHost<T extends object>(props: CardFormHostProps<T>) {
  const isOpen = createMemo(() => props.request !== null);
  const views = createLazyModuleSignal(
    cardFormModule,
    { needed: isOpen, prefetch: () => props.prefetch, onLoadError: () => props.onClose() },
    'cardFormViews',
  );
  return (
    <Show when={isOpen()}>
      <CardFormGate<T>
        requestedKey={props.request?.key ?? null}
        views={views()}
        onClose={props.onClose}
        args={props.args}
        mode={props.mode}
        themeClassName={props.themeClassName}
      />
    </Show>
  );
}

type CardFormGateProps<T extends object> = Omit<CardFormProps<T>, 'initialKey'> & {
  requestedKey: GridRowKey | null;
  views: CardFormViews | null;
  onClose: () => void;
};

// 開いている間だけ描く部品(最初に開いた行のキーを覚える。行を替えるのは編集画面の中のコントローラ)。
function CardFormGate<T extends object>(props: CardFormGateProps<T>) {
  const openedKey = untrack(() => props.requestedKey);
  const nothingToClose = createMemo(() => props.requestedKey === null && (props.views === null || openedKey === null));
  createEffect(
    nothingToClose,
    (nothing) => {
      if (nothing) {
        props.onClose();
      }
    },
    { name: 'cardFormNothingToClose' },
  );
  return (
    <Show when={openedKey === null ? null : props.views} keyed>
      {({ CardForm }) => (
        <CardForm<T> initialKey={openedKey!} args={props.args} mode={props.mode} themeClassName={props.themeClassName} />
      )}
    </Show>
  );
}