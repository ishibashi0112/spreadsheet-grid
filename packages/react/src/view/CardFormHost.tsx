// 試作(カード表示): 1 件の編集画面(後から読むかたまり view/CardForm)を読んで描く部品です。
import { cardFormModule, useLazyModule } from './lazyPopups';
import type { CardFormProps } from './CardForm';
import type { GridRowKey } from '../model/gridTypes';

export type CardFormHostProps<T extends object> = Omit<CardFormProps<T>, 'rowKey'> & {
  rowKey: GridRowKey | null;
  prefetch: boolean;
};

export function CardFormHost<T extends object>({ rowKey, prefetch, ...props }: CardFormHostProps<T>) {
  const views = useLazyModule(cardFormModule, { needed: rowKey !== null, prefetch, onLoadError: props.onClose });
  if (views === null || rowKey === null) {
    return null;
  }
  const { CardForm } = views;
  return <CardForm<T> rowKey={rowKey} {...props} />;
}
