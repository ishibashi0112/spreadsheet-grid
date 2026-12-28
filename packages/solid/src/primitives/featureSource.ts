// 追加(後から読む入口 段 5): 機能セットを、グリッドを作った後に差し替えるための受け口です(入口 `/lazy` が使う)。
//   全部入りと createSpreadsheetGrid は機能セットを固定で渡し(swappable = false)、作り方は今までと同じです(memo を足さない)。
//   - GridFeatureSource: 今の機能セット(getSnapshot)と、変わったことの知らせ(subscribe)。機能を読み終えたとき
//     (Promise の後 = Solid の反応の外)に知らせます。シェルは知らせを受けたら、エンジンの部品を差し替えて(engine.setFeatures)
//     から、機能セットの signal に書きます(どちらも反応の外の書き込み。solid-js の CHEATSHEET「Rules」: owner の中で書かない)。
//   - createFeaturePart: 機能の部品から作るもの(コントローラや行モデルなど)を、部品が後から届いたら作り直します。
//   - featureComponent: 機能の部品の Solid の部品を、部品が後から届いたら差し替えて描きます。
import { createMemo, dynamicComponent, untrack } from 'solid-js';
import type { ValidComponent } from 'solid-js';
import type { FeatureSwap, LazyHostState } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/featureSwap';
import type { SolidGridFeatures } from '../features/types';

export type GridFeatureSource = {
  getSnapshot: () => SolidGridFeatures;
  subscribe: (listener: () => void) => () => void;
  // 追加(段 7): エンジンの部品を差し替える仕組み(core engine/featureSwap)。出どころが持ってくるので、出どころの無い全部入りと
  //   createSpreadsheetGrid の初期 JS には入りません。
  featureSwap: FeatureSwap;
  // 追加(2.8.0): 機能が届くまで編集を始めさせないか(読んだときの値)。
  editPaused: () => LazyHostState['editPaused'];
  // 検索の機能を読んでいる間か(その間の openFind() は届いたら開く)。
  findPending: () => LazyHostState['findPending'];
  // 追加(/lazy の初回を軽くする 2026-12-28): 列フィルターなどの絞り込みの機能を読んでいる間か(その間に絞り込みが掛かったら、
  //   届くまで読み込み中にする)・複数の範囲の機能を読んでいる間か(その間の selectRanges は届いたら選び直す)。
  filterPending: () => LazyHostState['filterPending'];
  rangesPending: () => LazyHostState['rangesPending'];
};

// 作るのは memo の計算の中です(作ったものの effect や片付けはその memo が持ち、部品が替わると前のものを片付けてから作り直す。
//   solid-js の skills/reactivity-diagnostics の PRIMITIVE_IN_EFFECT_CALLBACK「Create them in the compute phase」)。
//   memo は既定で先に計算する(CHEATSHEET「createMemo(fn, { lazy: true }) // defer first compute」)ので、作る時点は部品の本体で
//   作っていたときと同じです。作るときに読む値は依存にしません(untrack。作り直すのは部品が替わったときだけ = 一度きりの
//   読み取りを明示する形。CHEATSHEET の STRICT_READ_UNTRACKED の項)。
//   差し替えない表(swappable = false)は、今までどおり部品の本体でそのまま 1 回だけ作ります。
export function createFeaturePart<P, V>(
  swappable: boolean,
  part: () => P | undefined,
  create: (part: P) => V,
  name?: string,
): () => V | null {
  if (!swappable) {
    const value = part();
    const made = value === undefined ? null : create(value);
    return () => made;
  }
  const options = name === undefined ? undefined : { name };
  const current = createMemo(part, options);
  return createMemo(() => {
    const value = current();
    return value === undefined ? null : untrack(() => create(value));
  }, options);
}

// 部品の選び方は solid-js の dynamicComponent(部品だけを返す source 向けの dynamic。@solidjs/web の dynamic と違い、タグ名を
//   描く仕組みを JS に残さない = types/client/dynamic.d.ts の「Cost model」)。差し替えない表は `static: true`(source を 1 回だけ
//   読み、描くたびの計算を持たない。ハイドレーションのキーも今までの JSX と同じ = 同 d.ts の static の項)。
//   戻り値の型は元の部品の型のままにします(props をそのまま渡すので同じ形。型引数を持つ部品も <X<T> … /> と書ける)。
export function featureComponent<C extends ValidComponent>(swappable: boolean, pick: () => C | undefined): C {
  return dynamicComponent(pick, { static: !swappable }) as unknown as C;
}