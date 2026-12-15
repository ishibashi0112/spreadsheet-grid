// 変更(2.0.0 / Solid の流儀 段 3b): 段 3-6 から置いていた outsideGraphApply(apply の引数を残余引数にして数を 0 に見せ、Solid の
//   開発時の計測に「測ることの手間」と数えさせて EFFECT_RELAY_TEAR を console に出さない包み)を消しました。計測の形をまねて
//   知らせを隠すのは公式の流儀(skills/reactivity-diagnostics)から外れるので、導ける値は memo へ、書く所で整えられるものは
//   そこで整え、本当に測る effect は引数を取らない apply で書きます。残る知らせは理由と直す見通しを
//   docs/solid/README.md「開発ビルドで Solid が出す知らせ」に書いています。

// 追加(2.0.0 段 4 / B1): effect の error(エラーの受け手)に渡します。compute が読んだ値の失敗(非同期の行の取り直しの失敗など)を
//   そのまま投げ直し、利用者の <Errored> へ渡します(受け手が無いと Solid は effect ごとに console へ出す)。<Errored> が無ければ、
//   JSX で読んだときと同じく反映が止まります。
export function passErrorToBoundary(error: unknown): never {
  throw error;
}