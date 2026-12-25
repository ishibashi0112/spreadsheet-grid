# 所見の一覧(再現の手順と場所)

対象は npm の 2.8.0(36b1d8f3)。「確かめ」は、見つけた担当とは別に自分でも動かした結果(台本は `audit/dogfood/2026-12-25-sweep/me/`)。「担当の台本」は担当だけが再現したもの。

重さの決め方: 高 = 値が消える・別の行に書く・画面が落ちる(ふつうの使い方でも起こりうる)/ 中 = 間違った結果が出る、または極端な条件で高と同じことが起きる / 低 = それ以外。「極端」はユーザーの依頼で試した、ふつうはしない使い方。

## 高

| ID | 版 | 中身 | 再現 | 場所 / 直す方向 | どの版から | 確かめ |
| --- | --- | --- | --- | --- | --- | --- |
| V1-05(= V3-01 / A1-08) | React・Solid | 標準の右クリックのメニューを開いている間に行が減ると例外。React は画面全体が消え、Solid は反応が止まる | `enableContextMenu="standard"`。9 行目を右クリック → 外から 5 行に減らす(削除・絞り込み・グループを閉じる・空にするでも) | core `engine/standardContextMenu` の `rowSpan` / `moveSpan` が行数を見ずに `getRowKey` を呼ぶ。範囲外の `getRowKey` は利用側の `rowKeyGetter` に undefined を渡す(`engine/rowPipeline`) | **2.7.1 の直し(C2-04)で入り 2.8.0 で公開**。2.7.0・1.21.1 では落ちない | 再現(両版) |
| V3-03(= A1-10) | React・Solid | 編集中の行が外から消えると編集が黙って終わり、続けて打った文字が同じ番号に来た別の行の値を上書きする | 2 行目に `ab` と打つ → 外からその行を消す → `cd` Enter → 3 の行の名前が `cd` になる | core `editController`(消えたときに編集を終える所)と、終わった後の打ち始め。利用者がセルを動かすまで打鍵を受けず、案内を出す | 前から | 再現(両版) |
| A3-04 | React・Solid | サーバーの表の取り直し(既定・`keep` とも)や並べ替えの途中から打つと、打った文字の後ろだけが、多くは別の行に書かれてサーバーへ保存される | O4 の単価を押し、取り直しの間に `123456` → O3 や O254 に `456` / `56` / `3456` | 編集を止めている間の打鍵の続きを、解けた後に受けない(V3-03 と同じ直し)。`/lazy` の `editPaused` も同じ(2.8.0 から) | 前から | 再現(12 / 12) |
| V1-06(= V3-07) | React・Solid | サーバーの表で標準のメニューを開いている間に取り直しで行がずれると、「内容を消す」などが別の行に効き、サーバーへ保存される | 5 の行を右クリック → 先頭に 1 行足して `refreshServerSide()` →「内容を消す」→ 4 の行の名前が空で保存 | `controllers/serverSideRowModel` の `getRowKey` が生きたキャッシュを読むので、開いたときのキーと比べられない | 前から。2.7.1 の C2-04 の直しが serverSide の既定で効いていない | 再現(両版) |
| V3-04 | React・Solid | フィルハンドルを引いている途中で並びや行が変わると、引いた先と違う行を上書きする | id 3 の行から 2 行下へ引く途中で降順に → 26・27 の行が書き換わる | `controllers/fillHandleController` が番号で持つ。始めたときのキーで持ち、変わったら引くのをやめる | 前から | 再現(両版) |
| V3-08 | React・Solid | `imeDirectInput` の変換中に行が動くと、確定した文字が別の行に入る | 4 の行で「か」を変換中 → 先頭に 1 行足す → 確定 → 3 の行に入る | `controllers/imeInputController` が変換を始めた行のキーを控えない | 前から | 再現(両版) |
| V4-03(= A3-06) | React・Solid | 親が `rows` を遅れて入れる(保存を待ってから `setRows`・`startTransition` + await)間に続けて編集すると、前の編集が消える | `onRowsChange` の中で 40ms 後に `setRows` → 3 つ続けて打つと最後の 1 つだけ残る | `controllers/historyController` の書き込みが描画済みの rows を土台にする(ハンドルの `applyRows` は待っている rows を使う)。文書にも注意が無い | 前から | 再現(両版。Solid は 5ms でも)。ふつうの `setRows` では起きない |
| A3-01 | React・Solid | TanStack Query の既定(`structuralSharing: true`)で `setQueryData` に入れると、変更が未保存に数えられず、元に戻すも効かない | 中身の同じ行を前の参照のまま使い、配列は新しいものを渡す | `controllers/changeTracker` の `followGridRows` と履歴が、渡した配列と同じ参照かだけを見る。行の中身で比べる。回避は `structuralSharing: false` | 1.8.0 | 再現(両版) |
| A3-02 | React・Solid | 入力行に打っている途中で別の行を右クリックして「行を削除」すると、入った行が `getChanges().added` に入らない(保存されない)。`deleteRows()` の直後に `commitNewRow()` を呼ぶと消した行が戻る | 入力行で `draft` と打つ → 2 の行を右クリック →「行を削除」 | `engine/newRowController`(描画済みの rows へ足す)・`logic/changeTracking` | 1.10.0 | 再現(両版) |
| A3-03 | React | 編集を親が描く前に `applyRows(…, { asSaved: true })` で応答を取り込むと、編集が未保存から消え、値も戻ることがある | `startTransition` の表で編集と取り込みを続けて 40 回 → 25〜29 回未保存から消え、18〜25 回は値も戻る。ふつうの `useState` は 40 回に 1 回 | `controllers/changeTracker` の待っている変更と `absorbSavedRows` | 前から | 再現 |
| A2-1 | React・Solid | `enableRangeSelection={false}` の表で `Ctrl+A`(見出し・行番号・`Shift+矢印` でも)の後に別のセルを押しても前の範囲が残り、`Delete` で全部の行が消える | `Ctrl+A` → 4 行目を押す → `Delete` → 全部の名前が空 | `controllers/pointerInteractionsController` の `handleCellPointerDown` が、範囲の選択が無効だと選択を置き換えない | 1.21.1 でも同じ | 再現(両版) |
| V1-07 | React・Solid | 範囲を選んだまま範囲の外を右クリックして「選択範囲の変更を取り消す」を押すと、右クリックした行ではなく前に選んでいた行の変更が消える | 1〜2 行目を選び、7 行目を右クリック | `resolveRevertItems`(選択を移す前の範囲で項目を作る) | 2.0.0 | 再現(React)。Solid の開発時の実行では項目が出ず、担当の台本だけ |
| S4-1 | Solid | 文書の書き方(`action` + `createOptimistic`)で保存の時間が重なると、打った値が消え、続きが上の行へずれる | 保存 1.5 秒で 1 セル 0.4 秒ずつ 8 つ打つ → 5 つしか残らない | 保存を待つ間は行が保留になり、打ち始めを取り消す(2.0.2 の P5-01 の直し)。`setRows(next)` の後に `save(next)` の書き方では起きないので、まず文書の例をそちらに直す。本体の直しは Solid の流儀に関わるので別に決める | 2.0.1 | 再現(本番のビルド。`setRows` の後に `save` は 8 / 8) |
| V2-05(= A1-01) | React・Solid | 列の `key` が `constructor` / `toString` / `valueOf` / `hasOwnProperty` / `__proto__` だと幅が壊れ、その列や表の列が見えなくなる | `{ key: 'constructor', … }` を 1 つ入れる | `columnWidths[key] ?? width` が `Object.prototype` の値を読む。`Object.hasOwn` にそろえる | 1.0.0 | 再現(両版) |

## 中

| ID | 版 | 中身 | 場所 / 直す方向 | どの版から | 確かめ |
| --- | --- | --- | --- | --- | --- |
| V2-01 | React・Solid | フィルハンドルの小数の連続に計算の誤差が残る(`0.3, 0.2` の次の次が 0 ではなく `5.55e-17`、`0.4, 0.3` は `0.0999999999999999`) | core `logic/fillSeries` の `cleanNumber` は結果の 15 桁で丸めるので、引き算で小さくなると残る。元の値の小数の桁で丸める | 前から | 再現(小数 1 桁の 2 つから 10 行下まで: 8,000 通りのうち 2,264) |
| V1-03 | React・Solid | ハンドルの書き込み 2 回の間に 1 秒を超える同期の処理があると、1 回目が消える(極端寄り) | `logic/unadoptedChange` が時計だけで「親が採らなかった」と決める | **2.7.1** | 再現(両版) |
| V1-08 | React・Solid | 数値のエディタでホイールを回しながら打つと数字が落ちる(`123456` → `123`) | `utils/numberInputWheel` が readOnly にして次のタスクで戻す。打鍵の前に戻す | **2.7.1** | 再現(両版) |
| V1-01 | React・Solid | `/lazy` の `onFeatureLoadError` の中ですぐ `retry()` を呼ぶと読み直さず、骨組みのまま | `lazySpreadsheetGrid` の失敗の後始末が `retry()` の後に走る | **2.8.0**(新機能) | 担当の台本 |
| V1-02 | React・Solid | `/lazy` で読めなかった機能の prop を外しても、読み取り専用のまま | 同上 | **2.7.1** | 担当の台本 |
| V3-02(= A1-09) | React・Solid | メモを書いている間に行が減ると例外になり、書いたメモが失われる | `engine/cellNotesController`(範囲外の `getRowKey`) | 1.18.0 | 再現(両版) |
| V1-12 | core(AI) | `find_rows` が調べている途中で表が変わると、混ざった件数・合計を返す | 調べ始めの rows を持ち続けるか、変わったら調べ直す | 2.6.0 | 担当の台本 |
| V1-13 | Solid | `createStore` の行で、値が配列やオブジェクトの列が「変更を取り消す」「元に戻す」で戻らない | `primitives/storeRows` の浅い写し | 前から | 担当の台本 |
| S4-2 | Solid | `latest(rows)` の表で、取り直しが同じ配列を返すと前の値のまま残る | `createOptimistic` と同じ参照の書き込み | 2.0.0 | 担当の台本 |
| V4-01 | React | `<Activity>` で隠して戻すと、メニューやフィルターが外側を押しても閉じなくなる | 付け直しで外側クリックの見張りが付かない | 前から | 担当の台本 |
| V4-02 | React・Solid | 表を含む一部だけを全画面にすると、メニューなどが見えない | `utils/popupContainer` の `'auto'` に全画面の要素を足す。回避は `popupContainer` に要素を渡す | 前から | 再現(両版) |
| A1-03 | React・Solid | rows に `null` の行があると範囲の選択で画面が落ちる(極端) | 行を読む所の守り、または開発時の警告 | 前から | 再現(両版) |
| A1-02 | React・Solid | 文字にできないオブジェクト(`Object.create(null)` など)の値で画面が落ちる(極端) | `cellText` の守り | 前から | 担当の台本 |
| V3-05 | React・Solid | `readOnly` の間に `applyRows(…, { undoable: false })` / `asSaved` を呼ぶと、元に戻すの履歴が全部消える | `controllers/historyController` | 前から | 再現(両版) |
| V2-06 | React・Solid | 前後に空白のある値で「値で絞り込む」を押すと、押した行まで消える | `logic/filterByValue` と文字の条件の空白の扱い | 1.18.0 | 担当の台本 |
| V4-04 | React・Solid | `dir="rtl"` のページでドラッグの選択がずれる | 右から左の書字は対応外と書くか、表に `dir="ltr"` を付ける | 前から | 担当の台本 |

## 低

すべて担当の台本での確認。

| ID | 中身 |
| --- | --- |
| V1-04 | `/lazy` で複数の機能を同時に読み 1 つが失敗すると、読み込みが何度もやり直される(2 → 12 回) |
| V1-09 | 標準のメニューを開いている間に `readOnly` になっても、行の挿入と削除が効く |
| V1-10 | `rowKeyGetter` の無い表では、メニューを開いている間に行が動くと対象がずれる |
| V1-11 | 絞り込みで 0 行になった後のアクティブセルの位置 |
| V2-02 | 減っていく数字の文字列(`003`, `002`)のフィルの続き方 |
| V2-03 | 20 万セルを超えるフィルで RangeError(極端) |
| V2-04 | 17 桁以上の数字の文字列の並べ替えが正しくない |
| V3-06 | コピーの点線が、行が動いた後に別のセルに残る |
| V3-09(= A3-05) | `blockSize × maxCachedBlocks` が見える行より小さいと骨組みのまま(極端) |
| V4-05 | `renderCell` の中にもう 1 つ表を置くと、キーやクリップボードが両方に届く(極端) |
| V4-06 | 利用側の全体の CSS(`button { min-height }` など)で下部バーが膨らむ |
| V4-07 | カレンダーの見出しのボタンの読み上げに年月が無い |
| A1-04 | 行のキーが重なると、古い行の表示が残る |
| A1-05 | `search` の無い select の候補が 1 万件を超えると開くのが遅い |
| A1-06 | 列の `setValue` で return を忘れると行が消える |
| A1-07(= S4-4) | `onRowsChange` の中で表を外すと例外(`editController` の `followsRow`) |
| A1-11 | 型で許していない値で落ちる(select の `options` が undefined は実際に起こりやすい) |
| A1-12 | `width` / `rowHeight` が NaN・負のとき |
| S4-3 | Solid で `columns` を非同期で渡すと、開発時だけエラー |
| S4-5 | Solid 版の開発時の知らせの一覧に足りない項目 |
| A2-2 〜 A2-6 | 文書: `width` の無い列の例、型エラーになる例 3 つ、Solid を選んでも React のコードだけの例、`--readonly` の説明の食い違い、README のリンクと SKILL の行数 |

## 根っこが同じもの

- **番号で覚えて、後で別の行を指す**: V1-05・V1-06・V3-02・V3-04・V3-08・V1-10・V3-06。「対象を行と列のキーで控え、使うときに今の番号へ読み直す(無ければやめる)」部品を core に 1 つ置き、範囲外の `getRowKey` を安全にすれば、まとめて直せる。
- **外の都合で編集が終わった後の打鍵**: V3-03・A3-04・`/lazy` の `editPaused`・S4-1。
- **親がまだ描いていない変更の扱い**: V4-03・A3-01・A3-02・A3-03・V1-03・S4-1。待っている変更を 1 か所で持つ。

## より良くできる所

1. 打ちかけや保存待ちの変更が消えるときは、必ず案内を出す(今は黙って消える所がある)
2. ガイド「データの持ち方」: TanStack Query・`startTransition`・`useOptimistic`・保存を待つ形・Solid の `action` の完成した例
3. 開発時の警告を増やす: 行のキーの重なり・列の `width` 忘れ・非同期の `validate` / `canEditCell`・`rows` を遅れて入れる・サーバーの壊れた応答・`updateRows` が返すキーの違い・`setValue` の undefined
4. 利用側の通知(`onActiveCellChange` / `onStateChange` / `onChangesChange`)の中の例外で表を落とさない
5. 全画面の要素の中へポップアップを自動で出す(V4-02)。別のウィンドウへの描画は対応外と書く
6. 値がオブジェクト(`{ id, name }`)の列の行グループが `[object Object]` 1 つにまとまるのを、名前で分ける
7. フィルの続き方を Excel に近づける: 月末(1/31 → 2/28)・「第1回」・`0x1F` の貼り付け
8. serverSide の表で `activeCellFollows: 'row'` を使えるように
9. 文書のコードの例を型の検査のゲートに入れる(今回 3 つ型エラーだった)
10. ドキュメントサイトの軽量化(どのページも全部のデモを読む)
11. 「どの機能も、使っている途中で行が減る・動く・空になる」の台本をハーネスに足す(2.7.1 の回帰はこれで防げた)