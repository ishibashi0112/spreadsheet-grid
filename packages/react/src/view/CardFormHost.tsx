// 追加(2.10.0 / カード表示 view="cards"): 1 件の編集画面(後から読むかたまり view/CardForm)を読んで描く器です。一覧の間は暇なときに
//   先に読み、開く行が決まったら描きます。
import { useEffect, useState } from 'react';
import { cardFormModule, useLazyModule } from './lazyPopups';
import type { CardFormProps } from './CardForm';
import type { GridRowKey } from '../model/gridTypes';

// 開く行(null = 開いていない)。key が null は、編集画面に「閉じて」と伝えている間(直した欄があれば聞いてから閉じる)。
export type CardRequest = { key: GridRowKey | null } | null;

export type CardFormHostProps<T extends object> = Omit<CardFormProps<T>, 'initialKey'> & {
  request: CardRequest;
  prefetch: boolean;
  // すぐ閉じる(読み込みの失敗・編集画面を描く前に閉じた)。参照が安定した関数。
  onClose: () => void;
};

export function CardFormHost<T extends object>({ request, prefetch, onClose, ...props }: CardFormHostProps<T>) {
  const views = useLazyModule(cardFormModule, { needed: request !== null, prefetch, onLoadError: onClose });
  return request === null ? null : <CardFormGate<T> {...props} requestedKey={request.key} views={views} onClose={onClose} />;
}

type CardFormGateProps<T extends object> = Omit<CardFormProps<T>, 'initialKey'> & {
  requestedKey: GridRowKey | null;
  views: typeof import('./CardForm') | null;
  onClose: () => void;
};

// 開いている間だけ描く部品(最初に開いた行のキーを覚える。行を替えるのは編集画面の中のコントローラ)。
function CardFormGate<T extends object>({ requestedKey, views, onClose, ...props }: CardFormGateProps<T>) {
  const [openedKey] = useState(requestedKey);
  const nothingToClose = requestedKey === null && (views === null || openedKey === null);
  useEffect(() => {
    if (nothingToClose) {
      onClose();
    }
  }, [nothingToClose, onClose]);
  if (views === null || openedKey === null) {
    return null;
  }
  const { CardForm } = views;
  return <CardForm<T> initialKey={openedKey} {...props} />;
}