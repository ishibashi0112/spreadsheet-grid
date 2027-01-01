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

const KEEP = 100;
const first = (issue: BomIssue): string => (issue.rows.length > 0 ? `(最初は ${issue.rows[0]! + 1} 行目)` : '');
const at = (issue: BomIssue): string => (issue.rows.length > 0 ? `${issue.rows[0]! + 1} 行目: ` : '');
const code = (issue: BomIssue, index: number): string => issue.codes[index] ?? '';
const value = (issue: BomIssue, index: number): string => String(issue.values[index] ?? '');

export const TEXTS: Record<BomIssueKind, Describe> = {
  // ---- 読むときに補った所(notices) ----
  'code-empty': (i) => `品番が空の行が ${i.count} 行あります${first(i)}。`,
  'qty-empty': (i) => `員数が空の行が ${i.count} 行あり、1 としました${first(i)}。`,
  'qty-unreadable': (i) => `員数を数として読めない行が ${i.count} 行あり、1 としました(「${value(i, 0)}」など)${first(i)}。`,
  'qty-uneven': (i) => `累積数が親の数で割り切れない行が ${i.count} 行あります${first(i)}。員数の列が「親 1 つあたり」なら、qtyPer を外してください。`,
  'read-as-exploded': () => '同じ組立の中身が使う所ごとに並んでいるので、展開済みの一覧として読みました。違うときは exploded: false を渡してください。',
  'maybe-exploded': () => '展開済みの一覧のようにも見えますが、同じ品番の中身が場所ごとに違うので、構成マスタの形として読みました。exploded に true か false を渡してください。',
  'line-repeated': (i) => `親・品番・員数・位置がまったく同じ行が ${i.count} 行あり、どれも数に入れました(${code(i, 0)} の中の ${code(i, 1)} など)。展開済みの一覧なら、親のすぐ後に子が続く順に並べてください。`,
  'parent-row-missing': (i) => `親の行が見つからない行が ${i.count} 行あり、一番上に置きました${first(i)}。`,
  'id-duplicate': (i) => `行の ID が重なっている行が ${i.count} 行あります${first(i)}。下の行は、先に出てきた方に付けました。`,
  'loop-removed': (i) => `親子が輪になっている行が ${i.count} 行あり、外しました${first(i)}。`,
  'level-skipped': (i) => `階層が 2 段以上とんでいる行が ${i.count} 行あり、すぐ上の親に付けました${first(i)}。`,
  'path-ambiguous': (i) => `同じ階層キーの行が ${i.count} 行あり、下の階層をどちらに付けるか決めきれない所があります${first(i)}。`,
  'path-filled': (i) => `行の無い階層が ${i.count} か所あり、キーから補いました。`,
  'path-parent-missing': (i) => `すぐ上の番号の行が無い行が ${i.count} 行あります${first(i)}。`,
  'children-missing': (i) => `children に書いた「${value(i, 0)}」がどの行にも無いので、中身の無い品目として読みました。`,
  'starts-below': () => '途中の階層から始まっているので、最初の行の品目 1 つあたりで数えました。',
  'contents-order': (i) => `同じ品番の組立が続いていて、先の方に中身が無い所が ${i.count} か所あります${first(i)}。中身を、それぞれの組立のすぐ後に並べてください。`,
  'total-mismatch': (i) => `累積数(totalQty)が「親の累積数 × 員数」と合わない行が ${i.count} 行あり、計算した数を使いました${first(i)}。`,
  // ---- 点検(checkBom) ----
  loop: (i) => `親子が輪になっています: ${i.codes.join(' の下に ')}`,
  spelling: (i) => `書き方だけが違う品番があります: ${i.codes.map((c) => `「${c}」`).join('と')}`,
  'qty-not-positive': (i) => `員数が ${value(i, 0)} です: ${code(i, 0)} の中の ${code(i, 1)}`,
  duplicate: (i) => `同じ組立に同じ品番が ${i.count} 行あり、位置でも見分けられません: ${code(i, 0)} の中の ${code(i, 1)}`,
  variants: (i) => `同じ品番なのに、中身が場所によって違います(${i.count} 通り): ${code(i, 0)}`,
  // ---- 読めないデータ(BomReadError) ----
  'not-rows': () => '行の配列([ … ])ではありません。',
  'not-a-row': (i) => `${at(i)}行の形({ … })ではありません。`,
  'field-missing': (i) => `${value(i, 0)} に書いた「${value(i, 1)}」という列が、どの行にもありません。ある列: ${value(i, 2)}`,
  'field-object': (i) => `${at(i)}${value(i, 0)} の値がオブジェクトです。(row) => row.… の形の関数で、読む所を書いてください。`,
  'children-not-array': (i) => `${at(i)}children の値が配列ではありません。`,
  'level-unreadable': (i) => `${at(i)}階層の深さ「${value(i, 0)}」を読めません。`,
  'too-deep': (i) => `${at(i)}階層が ${value(i, 0)} 段を超えました。階層や親の列が違うかもしれません。`,
  'separator-unknown': () => '階層キーの区切りが見つかりません。separator に区切りの文字か、1 段の桁数を渡してください。',
  'path-without-code': () => '階層番号(1.2.3)や親のキーだけでは品番が分かりません。code に品番の列を渡してください。',
  'exploded-order': (i) => `${at(i)}親は「${code(i, 0)}」とありますが、それより上の並びにありません。展開済みの一覧は、親のすぐ後に子が続く順に並べてください。`,
  'level-invalid': (i) => `${at(i)}階層(level)が 0 以上の整数ではありません。`,
  'level-jump': (i) => `${at(i)}階層が ${value(i, 0)} から ${value(i, 1)} へ飛んでいます。`,
  'code-missing': (i) => `${at(i)}品番(code)がありません。`,
  'qty-invalid': (i) => `${at(i)}員数(qty)が数ではありません。`,
  'parent-missing': (i) => `${at(i)}親の品番(parent)がありません。`,
  'parent-mismatch': (i) => `${at(i)}親は「${code(i, 0) || 'なし'}」とありますが、並びの順では「${code(i, 1) || 'なし'}」の下です。親のすぐ後に子が続く順に並べてください。`,
  'below-start': (i) => `${at(i)}最初の行の下に入らない行です。途中の階層から渡すときは、1 つの組立と、その下の行だけにしてください。`,
};

/** 知らせを文にします。 */
export const describeBomIssue = (issue: BomIssue): string => TEXTS[issue.kind](issue);

/** データの形が違って読めないときのエラー。どの行の何が違うかを `issues` に持ちます(最大 5 つ)。 */
export class BomReadError extends Error {
  readonly issues: readonly BomIssue[];

  constructor(issues: readonly BomIssue[]) {
    super(issues.map(describeBomIssue).join('\n'));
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