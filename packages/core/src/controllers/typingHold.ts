// 追加(2.8.1 / 総点検 V3-03・A3-04): 外の都合で入力が途切れた後に続けて打ったキーを、別のセルへ入れないための「止め」です。
//   セルに打っている途中で、その行が消えた・行を取り直して編集を取り消した・行を読み込んでいて打ち始められなかった、のどれかが
//   起きると、打つ手はすぐには止まりません。これまでは続きの文字(と Enter / Tab / Delete)が、同じ番号に来た別の行や、届いたばかりの
//   行へ入っていました(「1200」の「00」だけが別の行の値になる)。
//   - 止めている間は、文字・Enter・Tab・Delete / Backspace・貼り付け・日本語の変換を受けず、セルの近くに案内を出します。
//   - 選択を動かした(押した・矢印キー・ハンドル)ら解きます。解くのは持ち主(エンジンの store の dispatch)と Escape。
//   - 続けて打つ手が止まった(TYPING_IDLE_MS)後は、同じ行のままなら受けます。別の行に替わっていれば、選び直すまで受けません。
//     手が止まった後の Enter / F2 / Tab は選び直しと同じで、いつでも受けます(打った文字がそのまま入るキーではない)。
import type { GridRowKey } from '../model/gridTypes.unbound';

export const TYPING_IDLE_MS = 1000;

export type TypingHoldReason = 'loading' | 'moved';
export type TypingKeys = { rowKey: GridRowKey; columnKey: string };
// text = 文字・貼り付け・変換、erase = Delete / Backspace、leave = Enter / Tab(打ち終わりのキー)。
export type TypingKind = 'text' | 'erase' | 'leave';

export type TypingHold = {
  // 止めを始めます。keys は打っていたセル(行をまだ読み込んでいなければ null = 届いた行がどれでも、手が止まるまで受けない)。
  begin: (reason: TypingHoldReason, keys: TypingKeys | null) => void;
  release: () => void;
  // このキーを受けないなら理由を返します(null = 受ける)。keys は今のアクティブセル。
  check: (kind: TypingKind, keys: TypingKeys | null) => TypingHoldReason | null;
};

const sameKeys = (a: TypingKeys | null, b: TypingKeys | null) =>
  a !== null && b !== null && Object.is(a.rowKey, b.rowKey) && a.columnKey === b.columnKey;

export const createTypingHold = (now: () => number = () => Date.now()): TypingHold => {
  let held: { reason: TypingHoldReason; keys: TypingKeys | null; lastAt: number } | null = null;
  return {
    begin: (reason, keys) => {
      held = { reason, keys, lastAt: now() };
    },
    release: () => {
      held = null;
    },
    check: (kind, keys) => {
      if (held === null) {
        return null;
      }
      const idle = now() - held.lastAt >= TYPING_IDLE_MS;
      if (idle && (kind === 'leave' || held.keys === null || sameKeys(held.keys, keys))) {
        held = null;
        return null;
      }
      // Enter / Tab では数え直しません(Tab を押し続けても、いつまでも表から出られないことが無いように)。
      if (kind !== 'leave') {
        held.lastAt = now();
      }
      return held.reason;
    },
  };
};

// 打つ手の続きになるキーの種類です(ほかのキーは null = 止めない)。
export const classifyTypingKey = (event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): TypingKind | null => {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }
  if (event.key === 'Enter' || event.key === 'Tab') {
    return 'leave';
  }
  if (event.key === 'Delete' || event.key === 'Backspace') {
    return 'erase';
  }
  return event.key.length === 1 ? 'text' : null;
};