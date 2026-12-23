// 追加(2.6.0、本物の Claude での確かめ): AI エージェントの道具 <name>_find_rows の、行を探す・数える・合計する計算です。
//   絞り込みの無い列(申請者・状態など)で「承認待ちを部署ごとに合計して」と頼まれた AI は、read_rows で 120 行を読み、自分で
//   拾って足していました。考える量を減らした設定(effort: low)では 1 行落とす・足し間違えることがあるので、表の側で計算します。
//   照らすのは AI が読む文字(画面と同じ。readCell)で、数と日付の大小だけは値も見ます。DOM にもグリッドにも触りません。
import { normalizeNumberText, parseNumberText } from './editorValues';

/** 条件の種類。 */
export const AGENT_FIND_OPS = [
  'contains',
  'notContains',
  'equals',
  'notEquals',
  'greaterThan',
  'greaterThanOrEqual',
  'lessThan',
  'lessThanOrEqual',
] as const;
export type AgentFindOp = (typeof AGENT_FIND_OPS)[number];

/** 1 つの条件。`values` のどれかに当たれば当たり(`not…` はどれにも当たらない。大小の種類は 1 つだけ)。 */
export type AgentFindCondition = { column: string; op: AgentFindOp; values: string[] };

/**
 * 1 つのセル。`text` は AI が読む文字、`value` は元の値。読めないセル(文字にできない値)は `unreadable`。
 * `read` は `ai.read` で読み替えた列のセル(元の値は、読む文字に見えている分しか使わない)。
 */
export type AgentFindCell = { text: string | string[]; value: unknown; unreadable?: boolean; read?: boolean };

// 全角と半角・大文字と小文字・続いた空白の違いは見ません(「佐藤 健」と「佐藤 健」)。
const normalize = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
const itemsOf = (cell: AgentFindCell): string[] => (Array.isArray(cell.text) ? cell.text : [cell.text]);

// 日付の文字(2026-12-05 / 2026/12/5 / 2026年12月5日 / 2026-12-05T9:30)を並べて比べられる形に。日付でなければ null。
//   変更(2.7.1 / 2.7 の総点検 R3-16): 年月日の書き方と 1 桁の時も読み、暦に無い日(2026-02-30)は日付として読みません。
const toDateText = (text: string): string | null => {
  const match = /^(\d{4})\s*[-/年]\s*(\d{1,2})\s*[-/月]\s*(\d{1,2})\s*日?(?:[T ]\s*(\d{1,2}):(\d{2}).*)?$/u.exec(text.normalize('NFKC').trim());
  if (!match) {
    return null;
  }
  const [, year = '', month = '', day = '', hour, minute] = match;
  const date = new Date(Date.UTC(2000, 0, 1));
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day));
  if (date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) {
    return null;
  }
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}${hour ? `T${hour.padStart(2, '0')}:${minute}` : ''}`;
};
const dateOfValue = (value: unknown): string | null => {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : `${String(value.getFullYear()).padStart(4, '0')}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}T${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
  }
  return typeof value === 'string' ? toDateText(value) : null;
};
// セルの日付。ai.read の列は、読む文字だけから読みます(元の値は見せていないかもしれない)。
const agentCellDate = (cell: AgentFindCell): string | null =>
  (cell.read ? null : dateOfValue(cell.value)) ?? (typeof cell.text === 'string' ? toDateText(cell.text) : null);

// 追加(2.7.1 / 2.7 の総点検 R3-01): ai.read が返した文字に見えている数。元の値がそのまま、または見えている桁まで丸めた形で
//   書かれているときだけ数として読みます(「¥50,000」と 50000)。「***」や「1.2万」は、元の値を答えに出さないよう数にしません。
const visibleNumber = (text: string, value: number): number | null => {
  const shown = text.normalize('NFKC');
  if (value < 0 && !/[-−‐–ー△▲(]/u.test(shown)) {
    return null;
  }
  const size = Math.abs(value);
  for (const [part] of shown.matchAll(/\d[\d,]*(?:\.\d+)?/gu)) {
    const digits = part.replace(/,/g, '');
    const number = Number(digits);
    if (number === size) {
      return value;
    }
    if (Number(size.toFixed(Math.min(digits.split('.')[1]?.length ?? 0, 100))) === number) {
      return value < 0 ? -number : number;
    }
  }
  return null;
};

/** セルの数(読む文字が数ならそれ、書式つきの文字なら元の値)。数でなければ null。 */
export const agentCellNumber = (cell: AgentFindCell): number | null => {
  const read = typeof cell.text === 'string' ? parseNumberText(cell.text) : null;
  if (read !== null) {
    return read;
  }
  if (typeof cell.value !== 'number' || !Number.isFinite(cell.value)) {
    return null;
  }
  return cell.read ? (typeof cell.text === 'string' ? visibleNumber(cell.text, cell.value) : null) : cell.value;
};

// 追加(2.7.1 / 2.7 の総点検 R3-11): 品番のような文字(001・1E3・0x10)は、「同じ」の比べでは数として読みません。
const isPlainNumber = (text: string): boolean => /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/u.test(normalizeNumberText(text));

// 時刻の無い日付とは、日だけで比べます。
const isSameDate = (own: string | null, wanted: string | null): boolean =>
  own !== null && wanted !== null && own.slice(0, wanted.length) === wanted;

const compare = (op: AgentFindOp, order: number): boolean =>
  op === 'greaterThan' ? order > 0 : op === 'greaterThanOrEqual' ? order >= 0 : op === 'lessThan' ? order < 0 : order <= 0;

/**
 * 条件を、セルに当たるかを返す関数に。大小の種類で値が数でも日付でもなければ null。
 * `onNotCompared` は、大小の条件で `ai.read` の列のセルを数・日付として読めなかったときに呼びます。
 */
export const createAgentFindMatcher = (
  { op, values }: AgentFindCondition,
  onNotCompared?: () => void,
): ((cell: AgentFindCell) => boolean) | null => {
  if (op === 'contains' || op === 'notContains' || op === 'equals' || op === 'notEquals') {
    const wanted = values.map(normalize);
    const numbers = values.map(parseNumberText);
    const plain = values.map(isPlainNumber);
    const dates = values.map(toDateText);
    const partial = op === 'contains' || op === 'notContains';
    const negative = op === 'notContains' || op === 'notEquals';
    return (cell) => {
      // 読めないセルは、どの条件にも当てません(「含まない」に当てると、中身の分からない行を拾う)。
      if (cell.unreadable) {
        return false;
      }
      const items = itemsOf(cell).map(normalize);
      const number = partial ? null : agentCellNumber(cell);
      const isNumberCell = typeof cell.value === 'number' || (typeof cell.text === 'string' && isPlainNumber(cell.text));
      const date = partial || dates.every((wantedDate) => wantedDate === null) ? null : agentCellDate(cell);
      // 空の配列(タグの無い行)は空の文字と同じに扱います。
      const hit = wanted.some((text, index) =>
        partial
          ? text !== '' && items.some((item) => item.includes(text))
          : items.includes(text) || (text === '' && items.length === 0) || (number !== null && numbers[index] === number && isNumberCell && (typeof cell.value === 'number' || plain[index] === true)) ||
            isSameDate(date, dates[index] ?? null),
      );
      return hit !== negative;
    };
  }
  const notCompared = (cell: AgentFindCell): void => {
    if (cell.read && !cell.unreadable && itemsOf(cell).some((text) => text.trim() !== '')) {
      onNotCompared?.();
    }
  };
  const raw = values[0] ?? '';
  const number = parseNumberText(raw);
  if (number !== null) {
    return (cell) => {
      const value = cell.unreadable ? null : agentCellNumber(cell);
      if (value === null) {
        notCompared(cell);
      }
      return value !== null && compare(op, value - number);
    };
  }
  const date = toDateText(raw);
  if (date === null) {
    return null;
  }
  return (cell) => {
    const value = cell.unreadable ? null : agentCellDate(cell);
    if (value === null) {
      notCompared(cell);
    }
    // 時刻の無い日付と比べるときは、日だけで比べます(12/5 以前に、12/5 の 9:30 も入る)。
    const own = value?.slice(0, date.length);
    return own !== undefined && compare(op, own === date ? 0 : own > date ? 1 : -1);
  };
};

/** 1 つの列のまとめ。`cells` は数だったセルの数、`notNumbers` は数でなかった(空でない)セルの数。 */
export type AgentFindTotal = {
  sum: number;
  average: number | null;
  min: number | null;
  max: number | null;
  cells: number;
  notNumbers?: number;
};

// 0.1 + 0.2 のような 2 進の端数を落とします(1e15 以上は 15 桁に収まらず、整数の桁を崩すのでそのまま)。
const tidy = (value: number): number => (Math.abs(value) >= 1e15 ? value : Number(value.toPrecision(15)));

export const createAgentTotal = () => {
  let sum = 0;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let cells = 0;
  let notNumbers = 0;
  return {
    add(cell: AgentFindCell): void {
      const value = cell.unreadable ? null : agentCellNumber(cell);
      if (value === null) {
        if (cell.unreadable || itemsOf(cell).some((text) => text.trim() !== '')) {
          notNumbers += 1;
        }
        return;
      }
      sum += value;
      min = Math.min(min, value);
      max = Math.max(max, value);
      cells += 1;
    },
    read: (): AgentFindTotal => ({
      sum: tidy(sum),
      average: cells > 0 ? tidy(sum / cells) : null,
      min: cells > 0 ? min : null,
      max: cells > 0 ? max : null,
      cells,
      ...(notNumbers > 0 ? { notNumbers } : {}),
    }),
  };
};