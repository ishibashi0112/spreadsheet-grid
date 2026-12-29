// 公開の型です。
//   読み込んだ BOM は木ではなく「品目(BomItem)と、その中の明細(BomLine)のつながり」で持ちます。組立の中身は 1 回だけ持ち、
//   展開するときに使う所の数だけ行(BomRow)を作るので、同じ組立が何千か所にあっても明細の数だけで済みます。
import type { BomIssue } from './issues';

/** 行から値を読む所。列の名前か、行を受け取って値を返す関数。 */
export type BomField<T> = (keyof T & string) | ((row: T) => unknown);

/** どの持ち方でも使う列。 */
type BomPartFields<T> = {
  /** 員数。書かなければすべて 1 と数えます。 */
  qty?: BomField<T> | undefined;
  /** 位置番号(取り付け位置・部番)。同じ組立に同じ品番が 2 行あるときの見分けに使います。 */
  pos?: BomField<T> | undefined;
  /** 旧品番(この行の品目が置き換えた品番)。比較で、後継品を「品番違い」の 1 行にします。 */
  replaces?: BomField<T> | undefined;
  /** この先に中身があるのに、このデータには入れていない印(true)。中身を途中まで渡すときに、部品と区別します。 */
  hasMore?: BomField<T> | undefined;
};
type BomCodeField<T> = {
  /** 品番。 */
  code: BomField<T>;
};
type BomQtyPer = {
  /** 員数の列が、親 1 つあたり(既定)か、一番上の品目 1 つあたり(累積数・総数)か。 */
  qtyPer?: 'parent' | 'top' | undefined;
};

/** 親の品番の列がある表。組立の中身は 1 回だけ書いてある(データベースの構成マスタの形)。 */
export type BomParentShape<T> = BomPartFields<T> &
  BomCodeField<T> & {
    shape: 'parent';
    /** 親の品番。空の行は製品の行(品目の情報)として読みます。 */
    parent: BomField<T>;
    /** 組立の中身を、使う所ごとに繰り返し書いた一覧か。書かなければ並びから判断し、そう読んだときは notices で知らせます。 */
    exploded?: boolean | undefined;
  };
/** 行の ID と、親の行の ID の列がある表。 */
export type BomIdShape<T> = BomPartFields<T> &
  BomCodeField<T> &
  BomQtyPer & { shape: 'id'; id: BomField<T>; /** 親の行の ID。空か 0 の行は一番上に置きます。 */ parentId: BomField<T> };
/** 階層の深さの列がある表。親のすぐ後に子が続く順に並べます。 */
export type BomLevelShape<T> = BomPartFields<T> &
  BomCodeField<T> &
  BomQtyPer & { shape: 'level'; /** 階層の深さ。`2`・`"..2"`・`"レベル2"` のどれでも読みます(始まりは 0 でなくてもよい)。 */ level: BomField<T> };
/** 階層キー(`111_222_333`)か、階層番号(`1.2.3`)の列がある表。 */
export type BomPathShape<T> = BomPartFields<T> &
  BomQtyPer & {
    shape: 'path';
    path: BomField<T>;
    /** 品番。書かなければ、キーの一番後ろ(`111_222_333` の `333`)を品番にします。 */
    code?: BomField<T> | undefined;
    /** キーの区切り。桁の数で区切る(`001002003`)なら 1 段の桁数。書かなければ値から見つけます。 */
    separator?: string | number | undefined;
    /** キーが指すもの。その行自身(既定)か、その行の親か。 */
    pathOf?: 'self' | 'parent' | undefined;
  };
/** 階層ごとに列が分かれている表(L1・L2・L3 …)。 */
export type BomColumnsShape<T> = BomPartFields<T> & BomQtyPer & { shape: 'columns'; /** 上の階層から順に。 */ columns: readonly BomField<T>[] };
/** 入れ子のデータ。 */
export type BomNestedShape<T> = BomPartFields<T> & BomCodeField<T> & BomQtyPer & { shape: 'nested'; /** 子の配列。 */ children: BomField<T> };
/** 決まった形(BomRowInput)にそろえてあるデータ。推測も補いもせず、形を確かめて読みます。 */
export type BomReadyShape = { shape: 'ready' };

export type ReadBomOptions<T> = BomParentShape<T> | BomIdShape<T> | BomLevelShape<T> | BomPathShape<T> | BomColumnsShape<T> | BomNestedShape<T>;

/** 組立の中の明細 1 行。 */
export type BomLine<T> = {
  readonly parent: BomItem<T>;
  readonly child: BomItem<T>;
  /** 員数(親 1 つあたり)。 */
  readonly qty: number;
  readonly pos: string | undefined;
  readonly replaces: string | undefined;
  /** この明細を読んだ行。行の無い階層をキーなどから補ったときは undefined。 */
  readonly data: T | undefined;
  /** 展開済みの一覧から読んだときの、この場所の中身。書いていなければ child.lines。 */
  readonly contents?: readonly BomLine<T>[] | undefined;
};
/** 品目 1 つ。 */
export type BomItem<T> = {
  /** 品目の番号。ふつうは品番と同じで、同じ品番なのに中身の違う組立があるときだけ、2 つ目から別の番号になります。 */
  readonly id: string;
  readonly code: string;
  /** 品目の行。親の無い行、無ければ最初に出てきた明細の行。どちらも無ければ undefined。 */
  readonly data: T | undefined;
  /** 中の明細。無ければ部品です。 */
  readonly lines: readonly BomLine<T>[];
  /** この品目を使っている明細。 */
  readonly usedIn: readonly BomLine<T>[];
  /** 製品か。親の無い行があるか、誰の子でもない品目です(ほかの製品の中に入っていてもよい)。 */
  readonly isProduct: boolean;
  /** 中身があるのに、このデータには入っていない。 */
  readonly hasMore: boolean;
};
/** 読み込んだ BOM。 */
export type Bom<T> = {
  /** 品目の番号(id)から。 */
  readonly items: ReadonlyMap<string, BomItem<T>>;
  /** 品番から。同じ品番なのに中身の違う組立があると 2 つ以上になります。 */
  readonly byCode: ReadonlyMap<string, readonly BomItem<T>[]>;
  readonly products: readonly BomItem<T>[];
  /** 読むときに補った所・気になった所。`describeBomIssue` で文にします。 */
  readonly notices: readonly BomIssue[];
};

/** 正展開・逆展開の結果の 1 行。上の行のすぐ後に、すぐ下の行が続く順に並びます。 */
export type BomRow<T> = {
  /** 行のキー。品番を上からつないだもの(`TF-100/A100/P330`)で、データを読み直しても同じ場所なら変わりません。 */
  key: string;
  parentKey: string | null;
  /** 品目の番号。`explode` / `whereUsed` にそのまま渡せます。 */
  id: string;
  /** 階層。展開を始めた品目(逆展開では探した部品)が 0。 */
  level: number;
  code: string;
  /** すぐ上の行の品番。一番上は null。 */
  parent: string | null;
  /** 員数。正展開は親 1 つあたり。逆展開は、この組立 1 つの中に、すぐ上の行の品目が何個入るか。 */
  qty: number;
  /** 累積数。正展開は一番上の品目 1 つあたり(units を渡せばその数の分)。逆展開は、この組立 1 つの中に、探した部品が何個入るか。 */
  totalQty: number;
  pos?: string | undefined;
  replaces?: string | undefined;
  /** 正展開は明細の行、逆展開は組立の品目の行。 */
  data: T | undefined;
  /** 逆展開で、同じ組立の中に何行あるか(員数は足してあります)。正展開は 1。 */
  places: number;
  /** この一覧の中に、すぐ下の行がある。 */
  hasChildren: boolean;
  /** 中身(逆展開では使っている所)があるのに、この一覧には入っていない。段数を絞った・stopAt で止めた・読んだデータに入っていない、のどれか。 */
  hasMore: boolean;
  /** 親子が輪になっていて、ここで止めた。 */
  loop: boolean;
};
/** 行の一覧。 */
export type BomListing<T> = {
  rows: BomRow<T>[];
  /** 行の数か段数の上限で止めた。続きがあるので、この一覧から数を足したり比べたりしないでください。 */
  truncated: boolean;
  /** 親子が輪になっていて止めた行の数。 */
  loops: number;
};

/** 決まった形の 1 行(サーバーでそろえて渡すとき)。`BomRow` から計算で出せるものを除いた形で、`BomRow` もそのまま渡せます。 */
export type BomRowInput<T> = {
  /** 階層。一番上の品目が 0。親のすぐ後に子が続く順に並べます。 */
  level: number;
  code: string;
  /** すぐ上の行の品番。一番上は null。並びの順が正しいかを確かめます。 */
  parent: string | null;
  /** 員数(親 1 つあたり)。 */
  qty: number;
  /** 累積数。書けば、計算した数と合うかを確かめます。 */
  totalQty?: number | undefined;
  pos?: string | null | undefined;
  replaces?: string | null | undefined;
  hasMore?: boolean | undefined;
  /** 品名・仕入先など、アプリの項目。中身はそのまま残します。 */
  data?: T | undefined;
};