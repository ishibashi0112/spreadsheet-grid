# 所見の一覧(再現の手順と場所)

対象は 2.7.0(4cb5cd96)。「確かめ」の列は、見つけた担当とは別に自分でも動かして確かめた結果。どの版からかは、実行して絞ったものだけ版を書く。

## 高

| ID | 版 | 中身 | 再現 | 場所 / 直す方向 | どの版から | 確かめ |
| --- | --- | --- | --- | --- | --- | --- |
| C2-04 | React・Solid | 右クリックのメニューを開いている間に行が動くと、「行を削除」「内容を消す」「行を挿入」「コピー」が別の行に効く | `enableContextMenu="standard"`。r4 を右クリック → 外から先頭に 1 行入る →「行を削除」→ r3 が消える | メニューの対象を行のキーで持ち、行が消えたら閉じる(core `engine/standardContextMenu`・`controllers/contextMenuController`) | 1.21.0 でも同じ | 再現。React 版でも 2.0.2・2.7.0 とも同じ(「内容を消す」も別の行) |
| C2-01 | Solid・本番だけ | 見出しのフィルター欄 + 固定列 + 非同期の行で、行が届いた時に例外 → ページ全体の反応が止まる | `headerFilters` + `pinned: 'left'` + `createSignal(async …)` を `<Loading>` の中で。`vite build` | `primitives/heldValue` の `createHeldValue` が最初に undefined を返し、`HeaderFilterField` の `props.info.key` が読む | 1.21.1 | 再現(1.21.0 は無事、1.21.1・2.0.2・2.7.0 と `/lazy` で止まる) |
| C2-03 | Solid(`createStore` の行) | 「直す → 行を消す → 元に戻す → 元に戻す → 別の編集」で、戻したはずの値が復活し、未保存の一覧にも出ない。履歴も消える | r2 を直す → r1 を直す → r1 を消す → Ctrl+Z × 2 → もう一度 Ctrl+Z か r5 を編集 | `primitives/storeRows.ts`(行を写して渡す所)と `reconcile` | 1.21.0 でも同じ | 再現(2.0.2・2.7.0 の `createStore`。signal の行では起きない) |
| C1-01 | React・Solid(core) | `trackChanges={{ rows: true }}`: 直した行を消し、`revertChanges()` で戻してから元に戻すと、未保存の値が `getChanges()` から漏れ、控えが保存していない値に替わる | r2 を直す → 消す → `revertChanges()` → Ctrl+Z × 3 | core `controllers/changeTracker` | 1.10.0 | 再現(2.0.2・2.7.0) |
| R3-01 | core(AI) | `find_rows` が、`ai.read` で読み替えた列の元の数で照らし、合計も元の数で返す | 給与の列に `ai: { read: () => '***' }` → `totals: ['pay']` が 512345 | `gridAgentTools.ts:2657`・`gridAgentFindRows.ts:49` | 2.6.0 | 再現(合計 400006 がそのまま返る。条件も元の数で当たる) |
| R3-02 | core(AI) | `read_changes` が `exportable: false` の列の中身を返す | sec を直して `read_changes` | `gridAgentTools.ts:2775` と `rowsOf` | 2.6.0(約束ができた版) | 再現(「社外秘」の保存前と今の値がそのまま返る) |
| R3-03 | core(AI) | serverSide の `find_rows` が、キャッシュから外れた行を `ai.read` なしの値で数え、誤った答えを黙って返す | 1,900 行・`maxCachedBlocks: 5`・状態の列に `ai.read` | `gridAgentTools.ts:2650`・`readCell` 1007 | 2.6.0 | 再現(実ブラウザ。正しくは 950 行のところ 250 行、元の値 `w` では 700 行と答えた) |
| L1-01 / L2-01 | `/lazy`(React・Solid) | 機能のチャンクを読めないと、`validateRow`・`trackChanges`・`dataSource`・`labelRow` が黙って外れた表がそのまま使える | チャンクを 404 にする | 読めないと意味が変わる機能は、読めるまで編集を止めて再試行を出し、利用側へ知らせる | 2.1.0 | 再現(検査が外れて通らない値が書けた。未保存は 0 件のまま。サーバーの表は「表示する行がありません」) |

## 中

| ID | 版 | 中身 | 場所 / 直す方向 | どの版から | 確かめ |
| --- | --- | --- | --- | --- | --- |
| C2-02 | React・Solid | number のエディタを開いたままホイールを回すと値が変わり、そのまま書かれる | ブラウザの `type=number` の動き。`wheel` で増減を止める | 1.21.0 でも同じ | 再現。React 版でも 2.0.2・2.7.0 とも同じ |
| R1-01 | core | 親が `onRowsChange` / `onCellNotesChange` で断った変更が、次の API の書き込み(`setCellValues`・`insertRows`・`deleteRows`・`applyRows` の関数の形・`setCellNotes`)と一緒に入る。メモの画面で人が書いたときも起きる(2.2.0 からの後退) | `controllers/historyController.ts:271-275`・`engine/cellNotesController.ts:102-109` | 行は 1.1.0、メモは 2.2.0 | 再現(2.0.2・2.7.0。行の分) |
| R1-02 | core | `rowKeyGetter` の無い表で 1 回断ると、`deleteRows` と位置つきの `insertRows` がずっと `'busy'` | `engine/gridApi.ts` の `unrenderedRowsChange` | 2.2.0 | 再現(1.5 秒待っても `busy`) |
| C1-02 | core | 複数選択の列にだけ `[object Object]` が書かれ、元の値が消える(貼り付け・`Ctrl+R`) | 値の読み方が配列を返すので守りを抜ける | 1.12.0 でも同じ | 再現(2.0.2・2.7.0) |
| U1-01 | core | `toString` を持つクラス(Decimal など)の列へ `setCellValues` で数や文字を書けない(`noTextForm`)。人の操作は書ける | `logic/cellValueWrites` と `logic/objectValueGuard` をそろえる | 2.6.0 | 再現(`parseClipboardValue` を書いた列は書ける) |
| R3-04 | core(AI) | serverSide の `find_rows` は約 2,000 行を超えると 1 回目を断り、表もスクロールする(説明は「5 万行まで」「画面は変えない」) | `gridAgentTools.ts:434`・2619 | 2.6.0 | 再現(2,600 行で断り、表が 72,000px 動いたまま) |
| R3-05 | core(AI) | `$ref` / `$defs` のあるスキーマで道具の定義が不正になる | `logic/aiSchema.ts:27` | 2.6.0 | コードを読んで確認(`$schema` を外すだけで、`#/$defs/…` の参照先が道具の形の根元に無い) |
| R3-06 | core(AI)/ 文書 | 「`strict: true` をそのまま付けられる」が、アプリの `actions.input` / `ai.filter.schema` では成り立たない | 同上、`ai-agent.mdx`・`API_REFERENCE.md` | 2.6.0 | コードを読んで確認(アプリのスキーマは任意の欄や `additionalProperties` をそのまま載せる) |
| R3-07 | core(AI) | `revert_changes` が、確認を待つ間に人が直した「足した行」を消す | `gridAgentTools.ts:3360` | 2.2.0 | コードを読んで確認(確認の前後を比べる印が、足した行では値を含まない `\|a` だけ) |
| R3-08 | core(AI) | `revert_changes` は `rowKeys` を書き忘れると未保存の変更を全部戻す | `gridAgentTools.ts:3286` | 2.2.0 | 再現(引数なしで全部戻った) |
| R3-09 | core(AI) | `set_cells` が `value` の書き忘れでセルを空にし、オブジェクトをそのまま書く | `gridAgentTools.ts:3160` | 1.14.0 | 再現(`value` なしで空になった) |

## 低

| ID | 中身 | どの版から |
| --- | --- | --- |
| R1-03 | オブジェクトの列から文字の列へ右にフィルすると、オブジェクトが入り打ち直せない(`logic/fillHandle.ts`・`cellValueTransfer.ts`) | 入るのは前から、打ち直せないのは 2.7.0 |
| R2-01 | Solid 版・`moveBefore` の無いブラウザで、セルの中に描いた入力欄のフォーカスがスクロールで外れることがある | 1.5.0(推定) |
| R2-02 | `renderOption` / `renderCalendar` / `renderCalendarDay` は `undefined` を返すと空になる(2.4.0 からの口は今までの中身へ戻る) | 2.3.0 |
| R3-10 | `find_rows` が 500 字で切った文字を照らす | 2.6.0 |
| R3-11 | `find_rows` の `equals` が品番の文字を数として読む(`1` が `001` に当たる) | 2.6.0 |
| R3-12 | 道具を握ったまま `confirm` が無くなると、前の道具の操作は聞かずに行う | 2.6.0 |
| R3-13 | `onToolCall` が投げると、書けているのに `execute` が失敗になる | 1.14.0 |
| R3-14 | `set_cells` は、確認の間に人が同じセルを直しても上書きする | 未確認 |
| R3-15 | ツリーの集計の列で親だけに当たると、合計 0 で知らせが無い | 2.6.0 |
| R3-16 | `find_rows` の日付(`Date` の列の `equals`・無い日付・`2026/12/5`)と 1e15 以上の合計 | 2.6.0 |
| R3-17 | 行グループの名前に `ai.read` / `exportable: false` の列の元の値が出る(記載はあるが `ai.read` の分は無い) | 2.6.0 |
| R3-18 | `findAiGaps` の見落とし 3 つ | 2.6.0 |
| C1-03 | ガイド unstyled の `--ssg-accent` だけではポップアップの選択の色が変わらない(`--ssg-panel-accent*`・`--ssg-accent-strong` の案内が無い) | 2.3.0 |
| C2-05 | `setValue` が同じ `row` を返しても `onRowsChange` と履歴 1 段が積まれる。同じ値の貼り付けも同じ(C1 の要望) | 2.0.2 でも同じ |
| C2-06 | 既知の一覧に無い Solid の開発時の知らせ(`columnCommands`・`gridApiReveal`) | 2.0.2 でも同じ / 未確認 |
| C2-07 | `createGridAgentTools` の `columns` を signal の getter で渡すと知らせが 3 回出る(文書に書き方が無い) | 2.0.2 でも同じ |
| U1-02 | checkbox・custom の列でも `setCellValues` が `noTextForm` になる(API リファレンスの custom の説明と違う) | 2.6.0 |
| U1-03 | checkbox + オブジェクトの列で `Delete` が何も起こさない | 2.7.0 |
| U1-04 | 空の配列 `[]` や `{}` のセルに文字が入らない(文書に無い) | 2.7.0 |
| U1-05 | 行の編集で、オブジェクトの列 1 つのために行全体が保存されない(守りの当然の結果。文書に無い) | 2.7.0 |
| FX-01 | 別の realm(iframe など)で作られた `{ id, name }` は `toString` が別物なので、2.7.0 の守りの対象から外れ、文字で上書きされる(core `logic/objectValueGuard` の `hasOwnText`)。Firefox の geckodriver で見つけた。ふつうの作りのページでは起きない | 2.7.0 |
| U1-06 | 網羅して書いた型(`Record<GridCellValueSkipReason, …>` ほか)は minor で落ちる(文書に無い) | — |

## 2.7.1 での扱い

| 扱い | ID |
| --- | --- |
| 直した | 高の 8 件すべて・C2-02・R1-01〜03・C1-02・U1-01〜04・FX-01・R3-04・R3-05・R3-07〜16・R3-18 |
| 文書に書いた | R3-06・R3-17・C1-03・U1-05・U1-06、custom の列の `setCellValues`(U1-02 の残り) |
| 2.8.0 へ | R2-02(`undefined` で今までの中身へ。約束を広げる変更で、Solid 版の作り替えも要る)。`/lazy` の `onFeatureLoadError` と再試行、L1-02 以降 |
| 変えない(記録だけ) | C2-05(`setValue` で行をその場で書き換える使い方の通知が止まるため)・C2-06・C2-07・R2-01 |

`/lazy` を読めなかったときの決まりは core `logic/lazyFeatures` の `WRITE_GUARD_FEATURES`、断ったとみなす時間は `logic/unadoptedChange`。

## 2.8.0 での扱い

| 扱い | ID |
| --- | --- |
| 直した | R2-02(3 つの口は `undefined` で標準の中身、`null` で何も出さない)・PF-01・PF-02([README](README.md) の「2.8.0 の確かめ」) |
| `/lazy` で直した | L1-02 / L2-02 と L1-03 のうち、操作したときに初めて効く 11 の機能だけを使う表(日付のエディタ・検索・右クリックなど。待たずに表を出すので `ref` も最初からある)。L1-06 / L2-04(骨組みの高さを行の数から決める)。届かなかったときの 1 回の読み直しと `onFeatureLoadError` + `retry()` |
| `/lazy` に残る | 最初の描画に効く機能(複数選択・メモ・範囲の飾り・詳細フィルター・行ドラッグ・グループ・ツリーなど)を使う表は、これまでどおり骨組みから始まる(`ref` は null。`preloadGridFeatures` で避ける)。L2-03・L1-04・L1-05 / L2-07・L2-05・L2-06・L1-07 |
| 見送った | SZ-02(下の理由) |

- 骨組みの間に再試行のボタンは出さない。文言と見た目を利用側が決められるよう、知らせ(`onFeatureLoadError`)と `retry()` だけを渡す。
- Safari(WebKit)は、サーバーがエラーを返したファイルの import の失敗をページの再読み込みまで覚えるので、読み直しは効かない。Chromium と Firefox は 404・503 の後の読み直しで成功した。文書に書いた。
- `ref` が最初から使えるので、検索が届く前に呼んだ `openFind()` は控えておき、届いたら開く(その前の `closeFind()` で取り消し)。
- SZ-02 を見送った理由: 読み込みの回数と合計が増える・`exportCsv` は同期で値を返すので後から読むと約束が壊れる・見出しのボタン(列メニュー・フィルター)が表の後から出てくる。約 15〜20KB の見込みに見合わない。

## `/lazy` を標準(`.`)にできるか(L1 / L2)

結論は「まだ早い」。機能がそろった後の動きは `.` と同じで(実アプリ 8 本・途中で足す 15 機能・メモリ)、困るのは「そろうまで」と「届かなかったとき」。

| ID | 中身 |
| --- | --- |
| L1-01 / L2-01 | 上の「高」 |
| L1-02 / L2-02 | 最初の effect で `ref` が無い。`ref.current!` は画面ごと落ち、Solid は `solid/notes` の書き方(`onSettled` で `grid!.…`)でページが止まる。`picker` を書かない date の列が 1 つあるだけで起きる |
| L1-03 | 公式ガイドの `gridRef.current?.applyRows(…)` のフィードの例で、読み込み中に届いた更新が黙って消える |
| L2-03 | SSR の HTML から行が消えて骨組みになる |
| L1-06 / L2-04 | `height` の無い表で、骨組みから表に替わるとき下の中身が動く(3 行の表で 252px) |
| L1-04 | 既存の jsdom のテストが落ちる(P1 で 5 本中 2 本)。2.x の `.` に `preloadGridFeatures` が無いので先に入れておけない |
| L1-05 / L2-07 | 機能を多く使う表は早く出ない。2 回目の表示は骨組みをはさむぶん遅い |
| L2-05 | Solid の `/lazy` に `createSpreadsheetGrid`・機能の部品が無い |
| L2-06 | Solid 版は、書き方によってチャンクを読み始めるのが行の到着後になる |
| L1-07 | `showModal()` の直後のフォーカスが「閉じる」に移る |
| L1-08 / L2-08 | 文書に足りないこと |

大きさ(アプリ全体の gzip): 初期 JS はどのアプリも約 104〜114KB 減る。表が使えるまでの合計は 6〜22% 減(機能なしの表は約 30% 減)。遅い回線(1.6Mbps)で表が使えるまでは、後読みの少ない表が 0.3〜0.7 秒速く、多い表は同じか少し遅い。

替える前に要るもの(2 本とも同じ結論): (1) 最初の描画に関係しない機能(日付・検索つき選択・複数選択・検索・右クリック・フィルハンドルなど)は待たずに表を描き、後から差し込む。(2) 読めなかったときを安全な側へ倒し、`onFeatureLoadError` と再試行を足す。(3) 骨組みの高さを行の数から決める。(4) 2.x の `.` に何もしない `preloadGridFeatures` を先に入れる。(5) 最初から全部読む入口を別名で残す。先に 2.x の `/lazy` へ (1)〜(3) を入れて確かめてから 3.0 で切り替える。(1)〜(3) は 2.8.0 で入れた。

## 問題が無いことを確かめた範囲

- core の差分計算(合計行・条件付き書式・並べ替え・グループ): 4 形 × 40 種 × 80 手 = 12,800 手で、全部数え直した値・2.0.2 と一致。
- 元に戻すの履歴: 128,000 手 × 2(読み込み中の止めあり / なし)で 2.0.2 と一致。
- ハンドルの行の挿入・削除・書き込み: 7 形 × 12 種 × 40 手で参照の実装と一致。
- `resolveNeededLazyFeatures`: props 151・列の項目 52・ハンドル 88 を突き合わせ、読み漏れなし。
- `/lazy` と全部入り: 31 機能 × 両版の付け外しで、DOM・通知・状態が同じ。
- 描き直しの回数: 2.0.2 と同じ。口を毎回新しい関数にしてもセルの描き直しは 0。
- メモリ: ポップアップの開け閉め 120 回・付け外し・スクロールの往復で、DOM ノードとリスナーは一定(React 版・Solid 版・`/lazy`)。
- `find_rows`: 400 問で素朴な実装と一致。見せない列(`columnHints: false`)はどの道具からも出ない。壊れた引数 38 種 × 全道具で例外 0。
- C1(React の組み合わせアプリ): 200 手 × 15 種で、行・未保存・見える行・画面の文字・合計行が期待値と一致。例外と警告 0。
- C2(Solid): スクロールの最中と直後の操作 295 回と約 8,000 フレームの照合で、違う行に当たる例なし。
- U1(2.0.2 から上げる): 値が文字・数・日付の表は、React 版・Solid 版とも CHANGELOG に無い動きの違いなし。公開型 808 個で消えたものなし。