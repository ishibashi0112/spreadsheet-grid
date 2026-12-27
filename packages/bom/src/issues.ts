// 読み込み・点検で見つけたことの知らせと、その文です。
//   計算の側は種類(kind)と場所だけを返し、文は describeBomIssue が作ります(アプリが自分の文にしたいときは kind で分けられる)。

/** 知らせの種類。 */
export type BomIssueKind =
  // 読むときに補った所(notices)
  | 'code-empty'
  | 'qty-empty'
  | 'qty-unreadable'
  | 'qty-uneven'
  | 'read-as-exploded'
  | 'maybe-exploded'
  | 'line-repeated'
  | 'parent-row-missing'
  | 'id-duplicate'
  | 'loop-removed'
  | 'level-skipped'
  | 'path-ambiguous'
  | 'path-filled'
  | 'path-parent-missing'
  | 'children-missing'
  | 'starts-below'
  | 'contents-order'
  | 'total-mismatch'
  // 点検(checkBom)
  | 'loop'
  | 'spelling'
  | 'qty-not-positive'
  | 'duplicate'
  | 'variants'
  // 読めないデータ(BomReadError)
  | 'not-rows'
  | 'not-a-row'
  | 'field-missing'
  | 'field-object'
  | 'children-not-array'
  | 'level-unreadable'
  | 'too-deep'
  | 'separator-unknown'
  | 'path-without-code'
  | 'exploded-order'
  | 'level-invalid'
  | 'level-jump'
  | 'code-missing'
  | 'qty-invalid'
  | 'parent-missing'
  | 'parent-mismatch'
  | 'below-start';

/** 知らせ 1 つ。`describeBomIssue` で文にします。 */
export type BomIssue = {
  kind: BomIssueKind;
  /** 当てはまった所の数。 */
  count: number;
  /** 渡したデータの何行目か(0 から。最初の 100 行まで)。行で言えないものは空です。 */
  rows: readonly number[];
  /** 関係する品番(最初の 100 まで)。 */
  codes: readonly string[];
  /** 文の中に出す値。 */
  values: readonly (string | number)[];
};

type Describe = (issue: BomIssue) => string;
type Texts = { ja: Describe; en: Describe };

const KEEP = 100;
const rowsJa = (issue: BomIssue): string => (issue.rows.length > 0 ? `(最初は ${issue.rows[0] + 1} 行目)` : '');
const rowsEn = (issue: BomIssue): string => (issue.rows.length > 0 ? ` (first: row ${issue.rows[0] + 1})` : '');
const atJa = (issue: BomIssue): string => (issue.rows.length > 0 ? `${issue.rows[0] + 1} 行目: ` : '');
const atEn = (issue: BomIssue): string => (issue.rows.length > 0 ? `Row ${issue.rows[0] + 1}: ` : '');
const code = (issue: BomIssue, index: number): string => issue.codes[index] ?? '';
const value = (issue: BomIssue, index: number): string => String(issue.values[index] ?? '');

export const TEXTS: Record<BomIssueKind, Texts> = {
  // ---- 読むときに補った所(notices) ----
  'code-empty': {
    ja: (i) => `品番が空の行が ${i.count} 行あります${rowsJa(i)}。`,
    en: (i) => `${i.count} row(s) have no part number${rowsEn(i)}.`,
  },
  'qty-empty': {
    ja: (i) => `員数が空の行が ${i.count} 行あり、1 としました${rowsJa(i)}。`,
    en: (i) => `${i.count} row(s) have no quantity; 1 was used${rowsEn(i)}.`,
  },
  'qty-unreadable': {
    ja: (i) => `員数を数として読めない行が ${i.count} 行あり、1 としました(「${value(i, 0)}」など)${rowsJa(i)}。`,
    en: (i) => `${i.count} row(s) have a quantity that is not a number (such as "${value(i, 0)}"); 1 was used${rowsEn(i)}.`,
  },
  'qty-uneven': {
    ja: (i) => `累積数が親の数で割り切れない行が ${i.count} 行あります${rowsJa(i)}。員数の列が「親 1 つあたり」なら、qtyPer を外してください。`,
    en: (i) => `${i.count} row(s) have a total quantity that the parent quantity does not divide${rowsEn(i)}. If the column is per parent, remove qtyPer.`,
  },
  'read-as-exploded': {
    ja: () => '同じ組立の中身が使う所ごとに並んでいるので、展開済みの一覧として読みました。違うときは exploded: false を渡してください。',
    en: () => 'The contents of an assembly are repeated wherever it is used, so the rows were read as an exploded list. Pass exploded: false if that is wrong.',
  },
  'maybe-exploded': {
    ja: () => '展開済みの一覧のようにも見えますが、同じ品番の中身が場所ごとに違うので、構成マスタの形として読みました。exploded に true か false を渡してください。',
    en: () => 'The rows look like an exploded list, but the contents of the same part differ from place to place, so they were read as a parent-child table. Pass exploded: true or false.',
  },
  'line-repeated': {
    ja: (i) => `親・品番・員数・位置がまったく同じ行が ${i.count} 行あり、どれも数に入れました(${code(i, 0)} の中の ${code(i, 1)} など)。展開済みの一覧なら、親のすぐ後に子が続く順に並べてください。`,
    en: (i) => `${i.count} line(s) repeat the same parent, part, quantity and position, and all of them are counted (such as ${code(i, 1)} in ${code(i, 0)}). If this is an exploded list, put the children right after their parent.`,
  },
  'parent-row-missing': {
    ja: (i) => `親の行が見つからない行が ${i.count} 行あり、一番上に置きました${rowsJa(i)}。`,
    en: (i) => `${i.count} row(s) point to a parent row that is not in the data; they were placed at the top${rowsEn(i)}.`,
  },
  'id-duplicate': {
    ja: (i) => `行の ID が重なっている行が ${i.count} 行あります${rowsJa(i)}。下の行は、先に出てきた方に付けました。`,
    en: (i) => `${i.count} row(s) reuse a row ID${rowsEn(i)}. Rows below were attached to the first one.`,
  },
  'loop-removed': {
    ja: (i) => `親子が輪になっている行が ${i.count} 行あり、外しました${rowsJa(i)}。`,
    en: (i) => `${i.count} row(s) form a loop and were left out${rowsEn(i)}.`,
  },
  'level-skipped': {
    ja: (i) => `階層が 2 段以上とんでいる行が ${i.count} 行あり、すぐ上の親に付けました${rowsJa(i)}。`,
    en: (i) => `${i.count} row(s) skip a level; they were attached to the nearest row above${rowsEn(i)}.`,
  },
  'path-ambiguous': {
    ja: (i) => `同じ階層キーの行が ${i.count} 行あり、下の階層をどちらに付けるか決めきれない所があります${rowsJa(i)}。`,
    en: (i) => `${i.count} row(s) reuse a path, so it is not clear which one the rows below belong to${rowsEn(i)}.`,
  },
  'path-filled': {
    ja: (i) => `行の無い階層が ${i.count} か所あり、キーから補いました。`,
    en: (i) => `${i.count} level(s) had no row and were filled in from the path.`,
  },
  'path-parent-missing': {
    ja: (i) => `すぐ上の番号の行が無い行が ${i.count} 行あります${rowsJa(i)}。`,
    en: (i) => `${i.count} row(s) have no row for the number right above them${rowsEn(i)}.`,
  },
  'children-missing': {
    ja: (i) => `children に書いた「${value(i, 0)}」がどの行にも無いので、中身の無い品目として読みました。`,
    en: (i) => `No row has "${value(i, 0)}" given as children, so the items were read as having no contents.`,
  },
  'starts-below': {
    ja: () => '途中の階層から始まっているので、最初の行の品目 1 つあたりで数えました。',
    en: () => 'The rows start below the top level, so quantities are counted per one item of the first row.',
  },
  'contents-order': {
    ja: (i) => `同じ品番の組立が続いていて、先の方に中身が無い所が ${i.count} か所あります${rowsJa(i)}。中身を、それぞれの組立のすぐ後に並べてください。`,
    en: (i) => `In ${i.count} place(s) the same assembly comes twice in a row and only the second has contents${rowsEn(i)}. Put the contents right after each assembly.`,
  },
  'total-mismatch': {
    ja: (i) => `累積数(totalQty)が「親の累積数 × 員数」と合わない行が ${i.count} 行あり、計算した数を使いました${rowsJa(i)}。`,
    en: (i) => `${i.count} row(s) have a totalQty that is not parent total × qty; the calculated value is used${rowsEn(i)}.`,
  },
  // ---- 点検(checkBom) ----
  loop: {
    ja: (i) => `親子が輪になっています: ${i.codes.join(' の下に ')}`,
    en: (i) => `The structure loops back on itself: ${i.codes.join(' contains ')}`,
  },
  spelling: {
    ja: (i) => `書き方だけが違う品番があります: ${i.codes.map((c) => `「${c}」`).join('と')}`,
    en: (i) => `Part numbers that differ only in spelling: ${i.codes.map((c) => `"${c}"`).join(' and ')}`,
  },
  'qty-not-positive': {
    ja: (i) => `員数が ${value(i, 0)} です: ${code(i, 0)} の中の ${code(i, 1)}`,
    en: (i) => `The quantity is ${value(i, 0)}: ${code(i, 1)} in ${code(i, 0)}`,
  },
  duplicate: {
    ja: (i) => `同じ組立に同じ品番が ${i.count} 行あり、位置でも見分けられません: ${code(i, 0)} の中の ${code(i, 1)}`,
    en: (i) => `The same part is on ${i.count} lines of one assembly and the position does not tell them apart: ${code(i, 1)} in ${code(i, 0)}`,
  },
  variants: {
    ja: (i) => `同じ品番なのに、中身が場所によって違います(${i.count} 通り): ${code(i, 0)}`,
    en: (i) => `The same part number has different contents in different places (${i.count} kinds): ${code(i, 0)}`,
  },
  // ---- 読めないデータ(BomReadError) ----
  'not-rows': {
    ja: () => '行の配列([ … ])ではありません。',
    en: () => 'The data is not an array of rows.',
  },
  'not-a-row': {
    ja: (i) => `${atJa(i)}行の形({ … })ではありません。`,
    en: (i) => `${atEn(i)}not an object.`,
  },
  'field-missing': {
    ja: (i) => `${value(i, 0)} に書いた「${value(i, 1)}」という列が、どの行にもありません。ある列: ${value(i, 2)}`,
    en: (i) => `No row has the column "${value(i, 1)}" given as ${value(i, 0)}. Columns found: ${value(i, 2)}`,
  },
  'field-object': {
    ja: (i) => `${atJa(i)}${value(i, 0)} の値がオブジェクトです。(row) => row.… の形の関数で、読む所を書いてください。`,
    en: (i) => `${atEn(i)}the value for ${value(i, 0)} is an object. Pass a function such as (row) => row.… instead.`,
  },
  'children-not-array': {
    ja: (i) => `${atJa(i)}children の値が配列ではありません。`,
    en: (i) => `${atEn(i)}the value for children is not an array.`,
  },
  'level-unreadable': {
    ja: (i) => `${atJa(i)}階層の深さ「${value(i, 0)}」を読めません。`,
    en: (i) => `${atEn(i)}the level "${value(i, 0)}" cannot be read.`,
  },
  'too-deep': {
    ja: (i) => `${atJa(i)}階層が ${value(i, 0)} 段を超えました。階層や親の列が違うかもしれません。`,
    en: (i) => `${atEn(i)}the structure is deeper than ${value(i, 0)} levels. The level or parent column may be wrong.`,
  },
  'separator-unknown': {
    ja: () => '階層キーの区切りが見つかりません。separator に区切りの文字か、1 段の桁数を渡してください。',
    en: () => 'The separator of the path cannot be found. Pass the character, or the number of digits per level, as separator.',
  },
  'path-without-code': {
    ja: () => '階層番号(1.2.3)や親のキーだけでは品番が分かりません。code に品番の列を渡してください。',
    en: () => 'Outline numbers (1.2.3) or parent paths alone do not tell the part number. Pass the part number column as code.',
  },
  'exploded-order': {
    ja: (i) => `${atJa(i)}親は「${code(i, 0)}」とありますが、それより上の並びにありません。展開済みの一覧は、親のすぐ後に子が続く順に並べてください。`,
    en: (i) => `${atEn(i)}the parent is "${code(i, 0)}", but it is not above this row. In an exploded list, put the children right after their parent.`,
  },
  'level-invalid': {
    ja: (i) => `${atJa(i)}階層(level)が 0 以上の整数ではありません。`,
    en: (i) => `${atEn(i)}level is not an integer of 0 or more.`,
  },
  'level-jump': {
    ja: (i) => `${atJa(i)}階層が ${value(i, 0)} から ${value(i, 1)} へ飛んでいます。`,
    en: (i) => `${atEn(i)}the level jumps from ${value(i, 0)} to ${value(i, 1)}.`,
  },
  'code-missing': {
    ja: (i) => `${atJa(i)}品番(code)がありません。`,
    en: (i) => `${atEn(i)}code is missing.`,
  },
  'qty-invalid': {
    ja: (i) => `${atJa(i)}員数(qty)が数ではありません。`,
    en: (i) => `${atEn(i)}qty is not a number.`,
  },
  'parent-missing': {
    ja: (i) => `${atJa(i)}親の品番(parent)がありません。`,
    en: (i) => `${atEn(i)}parent is missing.`,
  },
  'parent-mismatch': {
    ja: (i) => `${atJa(i)}親は「${code(i, 0) || 'なし'}」とありますが、並びの順では「${code(i, 1) || 'なし'}」の下です。親のすぐ後に子が続く順に並べてください。`,
    en: (i) => `${atEn(i)}parent is "${code(i, 0) || 'none'}", but the row comes under "${code(i, 1) || 'none'}". Put the children right after their parent.`,
  },
  'below-start': {
    ja: (i) => `${atJa(i)}最初の行の下に入らない行です。途中の階層から渡すときは、1 つの組立と、その下の行だけにしてください。`,
    en: (i) => `${atEn(i)}this row is not under the first row. When starting below the top level, pass one assembly and the rows under it only.`,
  },
};

/** 知らせを文にします。 */
export const describeBomIssue = (issue: BomIssue, language: 'ja' | 'en' = 'ja'): string => {
  return TEXTS[issue.kind][language](issue);
};

/** データの形が違って読めないときのエラー。どの行の何が違うかを `issues` に持ちます(最大 5 つ)。 */
export class BomReadError extends Error {
  readonly issues: readonly BomIssue[];

  constructor(issues: readonly BomIssue[]) {
    super(issues.flatMap((issue) => [describeBomIssue(issue, 'ja'), describeBomIssue(issue, 'en')]).join('\n'));
    this.name = 'BomReadError';
    this.issues = issues;
  }
}

export type IssueDetail = { row?: number | undefined; codes?: readonly string[]; values?: readonly (string | number)[] };
export const makeIssue = (kind: BomIssueKind, detail: IssueDetail = {}, count = 1): BomIssue => ({
  kind,
  count,
  rows: detail.row === undefined ? [] : [detail.row],
  codes: detail.codes ?? [],
  values: detail.values ?? [],
});
export const failRead = (kind: BomIssueKind, detail?: IssueDetail): never => {
  throw new BomReadError([makeIssue(kind, detail)]);
};

// 同じ種類の知らせを 1 つにまとめて数えます(100 万行の表で、知らせが 100 万個にならないように)。
export type IssueLog = { add: (kind: BomIssueKind, detail?: IssueDetail) => void; list: () => BomIssue[] };
export const createIssueLog = (): IssueLog => {
  const found = new Map<BomIssueKind, { count: number; rows: number[]; codes: Set<string>; values: readonly (string | number)[] }>();
  return {
    add: (kind, { row, codes = [], values = [] } = {}) => {
      let entry = found.get(kind);
      if (!entry) {
        entry = { count: 0, rows: [], codes: new Set(), values };
        found.set(kind, entry);
      }
      entry.count += 1;
      if (row !== undefined && entry.rows.length < KEEP) {
        entry.rows.push(row);
      }
      for (const item of codes) {
        if (entry.codes.size < KEEP) {
          entry.codes.add(item);
        }
      }
    },
    list: () => [...found].map(([kind, entry]) => ({ kind, count: entry.count, rows: entry.rows, codes: [...entry.codes], values: entry.values })),
  };
};