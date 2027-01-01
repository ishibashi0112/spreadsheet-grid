// 追加(1.5.0 / 速さの案 B): 本体の描く行へ「枠」(行の要素を表す For のキー)を割り当てます。
//   これまでは行のキーそのものを For のキーにしていたので、遠くへスクロールすると見えている行の要素とセルの部品を
//   すべて捨てて作り直していました(列の多い表の遠くへの移動で、JS の時間が React 版の約 2 倍)。
//   - 前にもあった行(同じキー)は前と同じ枠のまま(並べ替えで行が動いても同じ要素 = animateRows の transition が効く)。
//   - 行の並び(行モデル)が前と同じとき = スクロールなどで描く範囲だけが変わったときは、範囲から出た行の枠を、新しく
//     入ってきた行に使い回します(要素とセルの部品はそのまま、中身の値だけを書き換える)。空いた枠は前の並びの順に
//     使うので、遠くへ飛んでも要素の並べ替え(DOM の移動)は起きません。
//   - 行の並びが変わったとき(並べ替え・絞り込み・行の追加 / 削除・データの到着)は使い回さず、入ってきた行には新しい
//     枠を作ります(React 版と同じく、別の行の要素が別の行に替わらない)。
//   - 使い回すのはデータ行どうしと読み込み中の行(serverSide)どうしだけ。グループ行とラベル行は軽いので使い回さず、行の
//     キーをそのまま枠にします(1.4 までと同じ)。
//   割り当てはシェルで 1 回だけ行い、同じ行は 3 つのペインで同じ枠になります(2.12.1 から。それまではペインごと)。
//   ここは描く行の配列(数十行)だけを見る純粋な関数で、DOM には触りません。
// 追加(大量行と Solid のスクロール 2026-12-17): keepOrder のとき(スクロールの間)は、返す配列を前の並び(枠の順)のままに
//   します。使い回した枠は前と同じ位置、新しく作った枠は後ろへ足します。これまでは行の順に並べ直していたので、少しずつ
//   スクロールするたびに上から出た行の枠が下へ移り、For がその行の要素を DOM の中で動かしていました(動かした行の中の
//   すべての要素のスタイルを計算し直す = 本番のビルドで少しずつの 120 回のスクロールのスタイルの計算が React 版の約 1.6 倍)。
//   行は transform で置くので、DOM の並びは見た目に関わりません。止まったら(keepOrder でなくなったら)行の順へ戻します
//   (読み上げの順と、React 版と同じ DOM の並び)。

import type { GridRowDomKey } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/ariaIds';

export type RowSlotKind = 'data' | 'skeleton' | 'keyed';
export type RowSlotItem = { readonly key: string };
export type SlottedRow<R extends RowSlotItem> = R & { readonly slot: string };
export type RowSlotState<R extends RowSlotItem> = {
  readonly items: readonly SlottedRow<R>[];
  // 次に作る枠の番号(枠の名前は種類の 1 文字 + 番号。番号は種類をまたいで増やす)。
  readonly next: number;
};

const PREFIX: Record<RowSlotKind, string> = { data: 'r', skeleton: 's', keyed: 'k' };

export const assignRowSlots = <R extends RowSlotItem>(
  prev: RowSlotState<R> | undefined,
  rows: readonly R[],
  kindOf: (row: R) => RowSlotKind,
  reuseFreedSlots: boolean,
  keepOrder = false,
): RowSlotState<R> => {
  const slotByKey = new Map<string, string>();
  if (prev) {
    for (const item of prev.items) {
      slotByKey.set(item.key, item.slot);
    }
  }
  const used = new Set<string>();
  const items: SlottedRow<R>[] = new Array<SlottedRow<R>>(rows.length);
  const unassigned: number[] = [];
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!;
    const kind = kindOf(row);
    if (kind === 'keyed') {
      const slot = `${PREFIX.keyed}${row.key}`;
      items[index] = { ...row, slot };
      used.add(slot);
      continue;
    }
    const slot = slotByKey.get(row.key);
    if (slot !== undefined && slot[0] === PREFIX[kind] && !used.has(slot)) {
      items[index] = { ...row, slot };
      used.add(slot);
    } else {
      unassigned.push(index);
    }
  }
  // 範囲から出た行の枠(前の並びの順)。
  const freed: Record<string, string[]> = { [PREFIX.data]: [], [PREFIX.skeleton]: [] };
  if (reuseFreedSlots && prev) {
    for (const item of prev.items) {
      if (!used.has(item.slot)) {
        freed[item.slot[0]!]?.push(item.slot);
      }
    }
  }
  const taken: Record<string, number> = { [PREFIX.data]: 0, [PREFIX.skeleton]: 0 };
  let next = prev?.next ?? 0;
  for (const index of unassigned) {
    const row = rows[index]!;
    const prefix = PREFIX[kindOf(row)];
    const position = taken[prefix]!;
    let slot = freed[prefix]![position];
    if (slot === undefined) {
      slot = `${prefix}${next}`;
      next += 1;
    } else {
      taken[prefix] = position + 1;
    }
    items[index] = { ...row, slot };
  }
  if (keepOrder && prev) {
    return { items: keepPreviousOrder(prev.items, items), next };
  }
  return { items, next };
};

// 前の並びにあった枠はその順に、無かった枠は行の順のまま後ろへ。
const keepPreviousOrder = <R extends RowSlotItem>(
  previous: readonly SlottedRow<R>[],
  items: SlottedRow<R>[],
): SlottedRow<R>[] => {
  const position = new Map<string, number>();
  for (let index = 0; index < previous.length; index += 1) {
    position.set(previous[index]!.slot, index);
  }
  const kept: SlottedRow<R>[] = [];
  const added: SlottedRow<R>[] = [];
  for (const item of items) {
    (position.has(item.slot) ? kept : added).push(item);
  }
  kept.sort((a, b) => position.get(a.slot)! - position.get(b.slot)!);
  return added.length === 0 ? kept : kept.concat(added);
};

// 追加(2.12.0 の遅れの直し): 行のセルの id のもと(core logic/ariaIds の GridRowDomKey)。ふだんは行の番号です。
//   使い回した行の id をそのつど新しい行の番号へ書き換えると、列の多い表では 1 回の移動で約 1,000 個の id と、それを指す中央の行の
//   aria-owns を書くことになり、縦の大きな移動の JS が約 2 倍になっていました(2.12.0)。
//   - keep(スクロールの間で、アクティブセルの行ではない)のとき、前と違う行になった要素は、行の番号の代わりに枠の名前を使います。
//     同じ要素の枠は変わらないので、次に使い回しても書き換えは起きません。枠の名前は表の中で 1 つだけで、行の番号(数字だけ)とも
//     重ならないので、同じ id が 2 つできることもありません。
//   - 前と同じ行のままの要素と、新しく作った要素(prev が無い)は行の番号のまま。アクティブセルの行もいつも行の番号です
//     (aria-activedescendant の指す先。セルを移るたびに値が変わることも保つ)。
//   - 止まると行の番号に戻ります(React 版と同じ DOM)。
//   使い回さない行(グループ行・入力行など)の枠は行のキー(空白を含みうる)なので、id には使いません。
export const resolveRowDomKey = (
  prev: GridRowDomKey | undefined,
  ariaRowIndex: number,
  slot: string,
  keep: boolean,
): GridRowDomKey =>
  keep && prev !== undefined && prev !== ariaRowIndex && slot[0] !== PREFIX.keyed ? slot : ariaRowIndex;