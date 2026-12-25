# スマホなどのタッチの操作(機能 `touch`)の記録

始めた日: 2026-12-25 / 元の版: 2.9.0(87fe6e0b)/ ブランチ: `claude/project-thread-nx9vh5`

ユーザーの相談「表の UI はスマホなどではとても使いづらい。ライブラリで用意するべきか」から始めた機能。調べ(ほかの表・2.9.0 の動き)と見本を 2 回作り、2026-12-25 23:42 JST に「実装してみてほしい。不具合をなるべく出さないように、必要な確認は十二分に」と決まった。

- 見本(iPhone でユーザーが触って確かめた): https://claude.ai/artifact/K1WWfZbBB4FuWgpYqKjNFH (元のソースはプロジェクトのフォルダの `touch-preview/`)
- この記録は進み具合の表も兼ねる。途中で止まったら、下の「進み具合」の表とコミットから続ける。

## 決めたこと

### 作るもの(1 と 2 の順)

1. **`touch`**(この記録): 表のふつうの機能。全部入りは `<SpreadsheetGrid touch />`、`/lite` は `touchFeature`、`/lazy` は `touch` を書くだけ。React 版と Solid 版の両方。
2. **カード表示**: 同じ表の見せ方の切り替え(`view="cards"` は仮の名前)。1 の後に、小さく試作してから決める。この記録では作らない。

### `touch` の動き

- 既定は付けない(書かない表は 2.9.0 と何も変わらない)。既定で有効にするのは 3.0 の候補(`docs/next-major.md` の TC-1)。
- 中身は後から読む別のファイル。タッチできる端末(`(any-pointer: coarse)` か `navigator.maxTouchPoints > 0`)では表を出した直後に、そうでない端末では指で触れられたときに読む。マウスだけの PC では読まない。
- **範囲のつまみ**: 指で選んだ後、選んだ範囲の左上と右下に丸いつまみが出る。引くと範囲が伸び縮みし、表の端では自動でスクロールする。マウスで選び直すと消える。編集中・行や列の選択・`enableRangeSelection={false}` では出ない。
- **長押し**(約 450ms、動いてよいのは 9px まで): セルを選び(選んだ範囲の中なら範囲のまま)、選択のすぐ上に小さなバー「切り取り / コピー / 貼り付け / 消す / ›」が出る。「›」で下からのシート(高さは表示の 44%・最大 380px)に、値・列名・行番号と、`enableContextMenu` の項目、元に戻す / やり直す。シートで選んだセルが隠れるときは、表のほうが上へずれる。
- iOS の Safari は長押しで `contextmenu` を出さない(だから今の右クリックのメニューも iPhone では開けない)ので、長押しは自分で判定する。Android などが `contextmenu` を出したときは、それも長押しの合図として使う。
- **フィルハンドル**(`fillHandle` の表だけ): タッチの間は選択の左下の四角いつまみになる(右下は範囲のつまみが使うため)。
- マウスの右クリック・`Shift+F10` は今までのメニューのまま。
- 見た目は iOS 風が既定で、色と形は `--ssg-*` のトークンで変えられる。

### 作り

| 置き場 | 中身 |
| --- | --- |
| 初期 JS(全部入り・`/lite` の `touchFeature`) | 端末の判定と、後から読む部品を置く小さな部品(`TouchHost`)、シェルの配線 |
| 後から読む(React 版・Solid 版の `view/TouchLayer`) | 小さなバーとシート(描画)、core `controllers/touchController`(つまみと長押し)、core `logic/touchMenu`(項目の組み立て) |
| core `controllers/pointerInteractionsController` | つまみからの範囲のドラッグの口(`startHandleDrag`)と、長押しが効いたときにタップを取り消す口(`cancelPendingTouchTap`) |
| core `controllers/contextMenuController` | メニューの出し方 `presentation: 'touch'`(開閉・Escape・外側を押すと閉じる・別の表のポップアップとの入れ替えは今までと同じ道) |

- つまみは素の DOM でコントローラが描く(スクロールのたびに React / Solid を描き直さない)。`.ssg-inner-row` の最後に 1 つの層を足すだけなので、`touch` を書かない表の DOM は変わらない。
- つまみを引いた始めに、アクティブセルは引いていないほうの角へ移る。そのとき表がそこへ飛ばないように、行に付いていって動いたときと同じ口(`activeRowFollow.noteFollowMove`)で止める。
- 指とつまみの角のずれは始めに測って当たり判定から引く(押した瞬間に範囲が 1 行ずれない)。端の自動スクロールの判定は指の位置のまま。
- 動かさずに離したつまみは下のセルのタップとして渡す(つまみの的 44px が隣のセルを隠さないように)。

## 進み具合

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 0 | 作業前の確かめ(ビルド・大きさ・tsc・eslint・vp test 424 ファイル 5,244 件) | 済み(すべて通過) |
| 1 | core: 口 2 つ・`presentation`・つまみの置き場所・長押し・項目の組み立て・文言・`/lazy` の表 | 作業中 |
| 2 | React 版: `features/touch`・`view/TouchHost`・`view/TouchLayer`・シェル・CSS・`/lite`・`/lazy` | |
| 3 | Solid 版: 同じ | |
| 4 | 自動テストと実ブラウザのハーネス `t-touch.mjs`(Chromium / Firefox / WebKitGTK) | |
| 5 | ドキュメント(日英)・デモ・プレイグラウンド・Skill・CHANGELOG | |
| 6 | `touch` を書かない表が 2.9.0 と同じか(`t-diff.mjs`)・ハーネス全体 | |
| 7 | 別の視点の見直し・実アプリでの点検 | |
| 8 | プルリクエスト | |