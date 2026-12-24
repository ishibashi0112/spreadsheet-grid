// 追加(2026-12-15): <Show when={value()}>{(shown) => …}</Show> の中で、部品の memo が中身を読む値を渡すときに使う memo。
//   本番のビルドでは Solid の JSX コンパイラが <Show> を三項演算に置き換え(lowerShow。npm の dist/index.js と、利用側が
//   「solid」条件のソースを本番でビルドしたとき)、shown() は when の式そのものになります。when が偽になった直後、中の部品が
//   片付くより先に中の memo が読み直されることがあり、そのとき shown() は null などの偽の値を返します(開発時の <Show> の部品では
//   起きない)。固定行を外すと固定行の部品の memo が null の行を読んで表が止まっていました(Solid 版 0.1.0 から)。
//   これは最後に真だった値を返し続けるので、閉じる直前の値で読み直して、そのまま片付きます(描き直しには出ない)。
//   <Show> の中でだけ読むこと(when が一度も真になっていないうちに読むと undefined)。
//   文字や属性へ書くだけの shown() はそのままでよく、入れ子の <Show when> で中身を読むときは shown()?.x にします。
import { createMemo } from 'solid-js';

export function createHeldValue<V>(source: () => V | null | undefined | false): () => V {
  const held = createMemo<V | undefined>((previous) => source() || previous);
  // 修正(2.7.1 / 2.1〜2.7 の総点検 C2-01): 今の値が真ならそれを返します。非同期の行が <Loading> の中で届くとき、<Show> の when は
  //   新しい値で開いているのに、同じ読み取りの held はまだ前の値(undefined)を返すことがあり、中の部品が例外で止まっていました。
  return () => source() || (held() as V);
}