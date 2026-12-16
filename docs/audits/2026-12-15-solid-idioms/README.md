# Solid 2.0 の流儀の点検(2026-12-15)

対象は 1.21.1 の Solid 版(`packages/solid`)。Solid 2.0 の公式・公式関係者が示す書き方に沿っているかを見た。ユーザー判断(2026-12-15): Solid 版は Solid 2.0 以上だけに対応し(peer は前から `^2.0.0`)、**公式の流儀を最優先**にする(React 版と同じ動きにそろえることより上。CLAUDE.md の「Solid 版」)。

## 根拠にしたもの

- solid-js に同梱の手引き(`node_modules/solid-js/`): `skills/solid-2.0/SKILL.md`・`skills/solid-2.0-cheatsheet/SKILL.md`(= `CHEATSHEET.md`)・`skills/reactivity-diagnostics/SKILL.md`。2.0.0 と 2.0.5 で同じ。
- `eslint-plugin-solid` 0.20.1 の `v2` / `v2-strict`(Solid 2 の公式の lint)。
- 公式のブログ「Solid 2.0 - The Long Hold」、`@solidjs/vite-plugin` 3 の README(start mode = SolidStart の役目を引き継ぐ)、SolidStart v2 の告知(Solid 1 向け)。

## 確かめ方

- `v2-strict` を `packages/solid/src` にかけた(リポジトリの外の一時の設定): エラー 1・`components-return-once` 3・`solid/reactivity` 226(多くは誤検知 = accessor を受けて中で読む作り・関数を返す memo・開発時の警告の表。`customReactiveFunctions` を足しても 174)。ほかの約 30 の規則は 0。
- `flush()` が利用者の effect の例外を投げ直すこと(開発時・本番とも。`REACTIVITY_HALTED` もコンソールに出る)と、反映できない場所の `flush()` が投げる例外(`[FLUSH_IN_ACTION]` / `Cannot call flush() from inside`。開発時だけ)を、2.0.0 と 2.0.5 の実物で確かめた。
- SSR: `@solidjs/vite-plugin` 3.0.1 の start mode(`solidPlugin({ start: { nodeServer: true }, ssr: true })`)の新しいアプリへ pack した Solid 版を入れ、開発サーバーと本番の Node のサーバーの両方で、ハイドレーションの後の `.ssg-root` が 1 つ・コンソールのエラーと警告が 0・セルを編集すると外の合計が変わることを Chromium で確かめた。

## 所見と対応

| ID | 重さ | 所見 | 対応 |
| --- | --- | --- | --- |
| SI-1 | 中 | `primitives/userCallback.ts` の `flushQuietly` が、反映の中で利用者の effect が投げた例外をすべて捨てていた(エラー監視に届かない) | 済(この PR)。反映できない場所の Solid の例外だけ飛ばし、ほかは `reportError` で届ける。`userCallback.test.ts` |
| SI-2 | 中(設計) | 7 つの effect(`autoHeightMeasurer` / `activeRowFollow` / `edit` / `newRow` / `history` / `rowSelectionCommands` / `multiRange`)が自分の読んだ値を書く(`EFFECT_WRITES_OWN_SOURCE`)。README は「害は無い」と書いていた | 1.22.0 で直す: core が後を追う状態(アクティブセル・選択・編集中のセルなど)を行のキーで持ち、番号は描くときに出す(React 版も合わせ直しの描き直しが減る)。設計は見本で見せてから作る。README は今の状態を正直に書いた(この PR) |
| SI-3 | 中(設計) | 行を受け渡す effect(`relayRows`。`latest()` を読む)が利用者の遷移の外へ出る(S4-21 の対策として意図したもの) | 1.22.0 で Solid 版の既定の動きを Solid の流儀(利用者の action・遷移に表も乗る)へ変える。Solid 版はまだ利用者がほぼいない前提で、壊す変更を minor で出す例外(ユーザー判断 2026-12-15)。React 版には影響しない |
| SI-4 | 低 | `primitives/effectApply.ts` の `outsideGraphApply` が、apply の引数の数で「測るだけの effect」とみなされる形をまねて `EFFECT_RELAY_TEAR` を出さないようにしている | SI-2 と同じ根で、同じ変更でなくす。README は正直な書き方にした(この PR) |
| SI-5 | 低(文書) | README とサイトが、custom エディタの始めの値に `untrack(() => ctx.value)` を勧め、`STRICT_READ_UNTRACKED` を避ける方法として書いていた(公式は「知らせを消すために untrack しない」) | 済(この PR)。`ctx.initialText` を勧め、展開行の `untrack` は「意図して 1 度だけ写す」ときだけと書いた(README・サイト・Skill) |
| SI-6 | 低 | 手で組んだ class の文字列(`AdvancedFilterBuilder` の行) | 済(この PR)。配列とオブジェクトの class に。`GridBodyLayer` のセル・行の文字列は速さのための作りで、lint も出ない |
| SI-7 | 低(文書) | README とサイトの SSR が「SolidStart は Solid 1 だけ」で止まっていて、公式の start mode を案内していなかった | 済(この PR)。start mode を先に案内し、確かめたことを書いた |
| SI-8 | 低 | `components-return-once`(`DateTimeCellEditor` の早い return、`GridBodyLayer` の関数の子) | 済(この PR)。部品は 1 度だけ選んで返す形・式の本体に |

## この PR で入れたもの

- `eslint-plugin-solid` の `v2-strict`(`solid/reactivity` だけ外す)を eslint のゲートに。テストは利用者の書き方を再現するので `no-destructure` / `no-unused-signal` も外す。`no-unassigned-vars` の古い disable を消した(プラグインが Solid の `ref` を分かる規則に置き換えるため)。
- 上の SI-1・5〜8 と、SI-2・4 の README の書き方。CLAUDE.md の「Solid 版」。

## 2.0.0(決めたこと・進み具合)

1.22.0 の予定を 2.0.0 に変えた(2026-12-15 ユーザー判断。「v2 で Solid 2.0 を正式に対応」。Solid 版の既定の動きを変える例外を minor で出さずに済み、2.0 を待っていた候補も一緒に入れる)。見本は https://claude.ai/artifact/PZXX6mA7jWbkSBHpDmc5pt (プロジェクトのフォルダの `solid-idioms-2.0/preview.html`)。答えは「すべておすすめで」。

- 合わせ直し(SI-2 / SI-4): **A1** = 前の位置から続けて合わせる(1.21 と同じ動き)。effect で書き戻さず、描くときに導く(React 版は `useMemo`、Solid 版は `createMemo`。前の結果を受けて決めるのは Solid 2.0 の書き換えられる memo `createSignal(fn)` の `prev` と同じ形。`@solidjs/signals` の `createSignal` の説明)。A2(選んだ所から毎回導き直す)は、行のキーが番号の表で行を消してから足すと前のチェックが付いて出るので採らなかった。
- 行(SI-3): **B1** = Solid 版は行を props から直接読み、自分の編集は `createOptimistic(() => props.rows)` で先に見せる。
- 2.0 の候補 8 つはすべて入れる: S4-06(`SpreadsheetGridProps` と同じ `T` の公開の型に `T extends object`)/ T3-07(`params.revertItems` を必須)/ XK-1(Excel のキー 6 つを既定で。`excelShortcuts={false}` で戻す)/ DC-1(日付のエディタの既定をカレンダーに。`picker: 'native'` で戻す。タッチと `/lite` で日付の機能の無い構成はブラウザの欄のまま)/ UR-1(やり直すの後は直したセルを選ぶ)/ MR-1(複数の範囲を既定で。`multiRangeSelection={false}` で戻す)/ 範囲の外の右クリックで選択をそのセルへ移す(1.18.0 の記録の候補)/ `/ai` の `conditionsKept` の列を `kept` へ(AF4-04)。
- React 版の速さは落とさない: PR の前に本番のビルドで 1.21 と比べる(100 万行の移動・列の多い表のスクロール・編集・初期 JS)。
- 同じ PR で同梱の Skill と API リファレンス(日本語 / 英語)・移行の手引き(日本語 / 英語)・CHANGELOG の「挙動の変化」「削除」「core の破壊的変更」も直す。

| 段 | 中身 | 状況 |
| --- | --- | --- |
| 1 | 合わせ直しの土台(core の store の `getRawState` / `present`・`engine/stateAlignment`・`engine/gridStateAlignment`・`engine.alignUiState`)。消えた行の先・結合・足した範囲・行を追う・数への寄せ方を導く値に。React 版は `useMemo`、Solid 版は `createMemo` | 済(2e7eb53)。Solid 版で開いた直後の `untrack` の読み取りが前の候補を読む所(select のハイライト・複数選択の並び)と Esc の印の見直しを直した |
| 2a | 編集の付け替え(RD-1 / RD-3 / EB-7)・行選択の controlled の同期と消えた行を外す(S4-09)・展開行のキーを外す(DF-25)・入力行に付いていく、を導く値に。コントローラは `align`(描くときの合わせ直し。dispatch は導いている途中の値へ)と `update`(描いた後 = 知らせ・打ちかけの確定・フォーカス)に分けた。編集のコントローラはエンジンが持つ(`engine.edit`)。`createGridEngine` の型引数は `T extends object` | 済(e0d1996) |
| 2b | 元に戻した行に付いていく・ページの寄せを導く値に。ページは行の並び(ページの包み)より前に決まるので、合わせ直しを 2 段にした: 1 段目 `engine.alignPageState`(元に戻した行に付いていく → ページの寄せ)→ ページの窓 → 行の並び → 2 段目 `engine.alignUiState(raw, pageState, …)`(段 1・2a のもの)。1 段目は前の 2 段目の結果から続ける(2 段目で変えた所を捨てない)。ページを替えた後の先頭へのスクロールと `onAfterRestore` は描いた後(update)。履歴のコントローラはエンジンが持つ(`engine.history`)。ページの寄せがアクティブセルを同じ行のまま動かしたときは、行を追う所に知らせて(`noteRowKept`)別の行へ付いていかないようにした。変更の追跡・フィルター画面・自動の高さは段 3 | 済(7c159ab)。Solid 版のテストの開発時の知らせ: `EFFECT_WRITES_OWN_SOURCE` の `history` 32 件・`pagination` 2 件が 0 に(残りは `filterPopover` 22・`autoHeightMeasurer` 4、`EFFECT_RELAY_TEAR` の `changeTracker` 166・`changeHighlight` 1 = 段 3) |
| 3 | memo の出力を中身で比べて安定させる(`UNSTABLE_MEMO_OUTPUT` = 4 回続けて中身の同じ新しいオブジェクトを返した memo)。core `engine/memo` の `sameFields`(浅い比べ)と `createStableResult`(中身が同じなら前の結果を返す)で、エンジンの列・ペイン・縦の配置・行の並び・行モデルのリゾルバを包んだ(React 版の `useMemo` の後ろの描き直しも減る)。Solid 版は約 40 の memo に `{ equals: sameFields }`、`<Show when={props.rect}>`(中で作る memo「condition value」)の前に `rect` の memo、行の編集の包みは core の `rowEdit.wrapRowModel(base, active, draftKey)` が下書きの行のキーごとに同じ包みを返す(前は Solid 版が毎回 `{ ...model }` を写していた) | 済(このコミット)。Solid 版のテストの開発時の知らせ(attribution のビルド): `UNSTABLE_MEMO_OUTPUT` はライブラリの中で数千 → 1(`GridBodyLayer` の中の `<For>` の写し)。残りの 95 はテストの部品(`parity/harness.tsx` の `{...props()}` と `lazyPopups.test.tsx`)。`EFFECT_WRITES_OWN_SOURCE` の `filterPopover` 22 はテストの `installJsdomLayoutStubs` の ResizeObserver が `observe()` の中で同期に呼び返すため(ブラウザは描いた後に呼ぶ = 同じ反映に入らない。段 6 のハーネスで確かめる)、`autoHeightMeasurer` 4 は DOM を測った高さを書く所(測る代わり)。`EFFECT_RELAY_TEAR` 167 は根がすべて `relayRows`(段 4)。`HOT_SCOPE_TIME` / `WASTED_RECOMPUTE` は時間で決まる知らせで回ごとに揺れる(速さは段 6 で本番のビルドで測る) |
| 3b | `outsideGraphApply`(apply の引数を 0 にして「測るだけの effect」の形をまね、`EFFECT_RELAY_TEAR` を出さない)を外し、公式の手引き(`skills/reactivity-diagnostics` の `EFFECT_RELAY_TEAR` / `EFFECT_WRITES_OWN_SOURCE`)どおりに直した。導ける値は memo へ: 変更の追跡(core `changeTracker.align` = 描くときに未保存の印を導き、知らせは update で)・行の編集(`rowEdit.noteUiState`)・検索と置換の「選んだ範囲だけ」(スナップショットは `scopeAnchor`、範囲は `resolveScope(anchor, 並び)` で導く)・見出しのフィルター欄の打ちかけ(`presentDraftFor`。update で書き直さない)・本体の見える高さ(core `GridViewState.viewportClientHeight` = 測った値をそのまま置き、下端の行を引くのは memo)・ホバーの番号(view の memo)。フィルター画面(core `filterPopoverController`)は自分が書いた置き場所の後に DOM の見張りを合わせ、Solid 版は `panel()` だけを渡す。日付の見張り(`dateRolloverStore`)は `baseline` を受けて始めるときに書かない。候補の取得(`asyncSelectOptionsSource`)は同じ列を取り直すときだけ読み込み中を書く。測る所は外から読む形(引数を使わない apply): 選択のエディタ 3 つの一覧の位置(`createMemo` の鍵が変わったときだけ測る)と見せる所へのスクロール。列の幅の合わせ直しとハンドルの見せる所は引数どおりの apply。store の行の追いかけ(`primitives/storeRows`)は effect と `latest` をやめ、行 32 / 子 64 ごとの memo の木(`WIDE_SCOPE_DEPS` の 200 未満)+ 並びの memo `storeRowsStructure` に。木は前もって作った入れ物の root の下に置く(Solid 2.0.5 の `RUN_WITH_ANCESTOR_OWNER` の勧めどおり)。**挙動の変化**: 利用者の `action` の中で書いた store の中身は `action` が終わってから出る(signal の行と S5-21 と同じ保留。グリッドの編集はすぐ出る)。`connectController` の `untrack(() => controller.update(value))` は「描いた後に 1 回だけ渡す」意図した読み取りなので残す(公式の `STRICT_READ_UNTRACKED` の説明の「意図した 1 回の読み取り」)。残す知らせと理由・直す見通しは `docs/solid/README.md`「開発ビルドで Solid が出す知らせ」 | 済(このコミット)。開発時の知らせ(jsdom のテスト・attribution のビルド): `EFFECT_WRITES_OWN_SOURCE` 26 → `autoHeightMeasurer` 4 だけ(DOM を測った高さを書く = 測る代わり)、`EFFECT_RELAY_TEAR` は `autoHeightMeasurer` 4・`serverSideRowModel` 1(応答で行のキャッシュを作り直す)・テストの利用者の effect の S5-01 だけ、`WIDE_SCOPE_DEPS` 22 → 0。`HOT_SCOPE_TIME`(1 秒に 8ms を超えた計算)は 2,500 行の store の表の `storeRows` に残る(中身が変わるたびの写し = store で行を持つ代わり。大きな表は signal を勧めるドキュメントのまま)。実ブラウザ(Chromium・`t-solid-diagnostics.mjs` に段 3b の操作 = 変更の追跡・入力行・検索と置換の範囲・見出しの欄・フィルター画面(文字と日付)・検索できる選択を足した): 出たのは `autoHeightMeasurer`(2 つ)・`serverSideRowModel`・`reconcileColumnWidths` の 4 つだけ(既知の一覧もこの 4 つに)。フィルター画面の 22 件は jsdom の ResizeObserver の代わりのせいだったことも確かめた。ゲート: 型・lint 0・React のテスト 4,538 / 4,538・Solid 561 / 561(開発・本番の変換)・SSR 13 / 13 を Solid 2.0.0 と 2.0.5 で(2.0.5 で出た `RUN_WITH_ANCESTOR_OWNER` は上の入れ物で直した) |
| 4 | B1(行を props から直接読む・`createOptimistic`)。`relayRows`(`latest(() => props.rows)` を読む effect で `relayedRows` へ写し、利用者の遷移の外へ出していた)をやめ、`createOptimistic(() => plainRows.rows())` の `shownRows` を読む。自分の編集は `emitRows` が `callInOwnTick` の中(利用者の `onRowsChange` と同じ反映)で `setShownRows` してから `onRowsChange` を呼ぶ(反映の外で書くと、利用者の通知の前の反映で楽観の値が戻るため)。公式の手引き(`skills/solid-2.0` の createOptimistic・保留)どおり: 利用者が同じ反映で `setRows` すればそれが勝つ、`action` の間は編集が残り、失敗したら戻る、書かずに断れば同じ反映で戻る。合わせて直したもの: (1) 行を直接読むと非同期の行の失敗がグリッドの effect にも届くので、`connectController` の `'effect'`・`rowDragSettle`・`storeRowsStructure` ほか 4 つの effect に `error: passErrorToBoundary`(公式の `createEffect` の error の腕。投げ直して `<Errored>` へ。無いと console.error に出ていた = S7-02)、(2) 保存中にスクロールすると選択の枠などの `<Show when={rect()}>{(r) => …}</Show>` の中で消えた値を読み Solid が例外を投げた(S4-21 の「保存の間のほかの操作」)ので、4 つの重ね(`Overlay` / `CopyRangeOverlay` / `ColumnHoverOverlay` / `GridFindScopeOverlay`)を `createHeldValue` で最後の矩形を読む形に、(3) S5-21 = 非同期の行の取り直しの間は Solid の保留のとおり画面を前のままにし、その間の操作は新しい行が届いてから効く(消えない)。前の行のまま操作させたい表は使う側が `rows={latest(rows)}`(React 版の use + transition と同じ)。React 版と動きが分かれるのでユーザーに確認し、この形に決まった(2026-12-15 カード「Solid の流儀(待つ)」) | 済(このコミット)。Solid 版のテスト 561 / 561(開発・本番の変換)・SSR 13 / 13・型の検査を Solid 2.0.0 と 2.0.5 の両方で。開発時の知らせ(attribution のビルド): `EFFECT_RELAY_TEAR` 167 → 1(残る 1 はテストの利用者の effect がハンドルの `selectCell` を呼ぶ S5-01 = 使う側の中継)。ほかは段 3 と同じ(`EFFECT_WRITES_OWN_SOURCE` 26・`WIDE_SCOPE_DEPS` 22 = `storeRowsTracker`・`IMMUTABLE_UPDATE_IN_STORE` 2 = テストの store の書き方)。store の行の追いかけ(`primitives/storeRows` の `latest` と effect の中の書き込み)は同じ逃がし方の残りで段 3b へ |
| 5 | 2.0 の候補 8 つ。UR-1: やり直すの後もやり直した変更のセルを選ぶ(core `historyController` の反対側へ積む控えを戻した変更の選択に。結合テスト 2 本の期待を変えた)。T3-07: 右クリックの `params` の `revertItems` に加え、グリッドがいつも入れる `defaultItems` / `selectionRanges` も必須に(スロットの文脈の項目は省略可のまま)。S4-06: `SpreadsheetGridProps<T>` と行の型を受ける公開の型 59 個を `T extends object` に(それを受ける core・React 版・Solid 版の中の型引数約 700 か所もそろえた。型だけで動きは変えない。行の型を見ない控え(同じ行モデルかを比べるだけ)は `unknown` に)。XK-1: Excel のキー 7 つを書かない表でも効かせる(core `resolveExcelShortcuts(undefined)` を 7 つとも。`excelShortcuts={false}` は 7 つとも止め、1.x と同じ形は 6 つを `false`。`/lite` の警告は書いた表だけ。サイトのプレイグラウンドの既定も ON、ハーネス `t-entry-row.mjs` の節 4 を書き直した)。DC-1: date のエディタの既定をカレンダーに(core `isDateTimeEditor` は `picker: 'native'` 以外の date。`/lite` の警告は `picker: 'calendar'` と書いた列だけ = `requiresDateTimeEditorsFeature`。IME の直接入力もカレンダーの date は受ける。サイトのデモ・プレイグラウンド・ハーネス `t-basic.mjs` の date を直した)。MR-1: 複数の範囲を書かない表でも(シェルの `multiRangeActive` は `multiRangeSelection !== false` と機能の有無。`/lite` の警告は `true` と書いた表だけ。サイトのプレイグラウンドの既定も ON。`onCellClick` で `ctrlKey` を見る表は `false` と書く旨をドキュメントに)。範囲の外の右クリック: マウスの右クリックで範囲の外を押したら、選択とアクティブセルをそのセル(行番号は行)へ移してから開く(core `resolveContextMenuSelectionMove` = 左クリックと同じ action を機能 `contextMenu` の部品からシェルが流し、移した選択で params を作り直す。キーで開くときと編集中は移さない。ハーネス `t-menu-notes.mjs` の期待を直した)。AI の `kept`: replace で AI が変えない条件の列を残したことの知らせ(`conditionsKept`)を `dropped` ではなく `kept` へ(core `readGridAskAnswer`。バーではチップの下、エージェントの道具の `set_view` も `kept`)。`onApply` の知らせに `kept`。チップをすべて外したときの文は core `describeGridAskAllRemoved` で詳細フィルターの有無を中身で見る(列の条件はチップにも出ていて一緒に外れるので数えない) | 済(8 つすべて。vp test 4,551・Solid 562・tsc・eslint 0) |
| 6 | 仕上げ。移行の手引き(`website/content/docs/migrate-2.mdx` / `migrate-2.en.mdx`。変わる型・既定・Solid 版の行の受け方・core を直接使うとき)・同梱の Skill(React 版・Solid 版)に「2.0 で既定が変わった」・Solid 版の注意のページの古い一文。版どうしの速さを比べる `audit/harness/perf-versions.mjs`。初期 JS の上限を実測 + 0.5KB へ(2026-12-15 カード「上限を実測 + 0.5KB に上げる」) | 済(87f4094)。examples 4 / types 21 / website のビルド / size / eslint 0 / Solid 562(2.0.0 と 2.0.5 の開発・本番の変換)・SSR 13 |
| 7 | 実アプリで上げてみる点検(下の「実アプリでの点検」)と、見つかった所の修正: 右クリックの通知の順(React 版・Solid 版)・Solid 版の元に戻すの通知の順・手引き / CHANGELOG / API リファレンス / 右クリックのガイドの書き漏れ。ハーネスの期待(`t-basic` / `t-fill` / `t-multi-range` の右クリック)を 2.0 の動きに | 済(304f237)。その後、本番の変換の Solid 版(`SSG_AUDIT_SOLID_PROD=1`)で `audit:test` の全体 41 本 2,037 / 2,037、Solid 2.0.0 の `test:prod` 563 / 563 |

### 速さと大きさ(1.21.1 と比べた。段 6)

ユーザーの依頼(「React 版の速さが落ちることはないか」)で、PR の前に本番のビルドどうしを比べた。1.21.1 のタグの作業ツリーと 2.0.0 の作業ツリーで、それぞれハーネスを本番でビルドし(`vp build`)、同じ Chromium で `audit/harness/perf-versions.mjs` を回した(`OLD_BASE` / `NEW_BASE`。React 版どうし・Solid 版どうし)。数は中央値、JS は CDP の `ScriptDuration`。

| 測ったもの | React 1.21.1 | React 2.0.0 | Solid 1.21.1 | Solid 2.0.0 |
| --- | --- | --- | --- | --- |
| 100 万行の `Ctrl+End`(ms) | 32 | 33 | 29 | 28 |
| 100 万行の `Ctrl+Home`(ms) | 33 | 33 | 28 | 36 |
| 100 万行で 1 セルを書いて確定(ms) | 13 | 13 | — | — |
| 同じ元に戻す(ms) | 29 | 29 | — | — |
| 書いて確定と元に戻すを 10 行(JS、ms) | 467 | 433 | 584 / 616 | 396 / 389 |
| 約 200 列で縦に 120 回飛ぶ(JS、ms) | 1,412 | 1,384 | 1,142 / 1,221 | 1,005 / 1,221 |
| 約 200 列で横に 60 回飛ぶ(JS、ms) | 737 | 719 | 1,418 / 1,474 | 1,383 / 1,436 |
| 少しずつ 120 回スクロール(JS、ms) | 294 | 296 | 542 / 555 | 410 / 538 |
| JS ヒープ(MB、開いた直後 / スクロールした後。2026-12-16 に列の名前を直した。前は「使用 / 確保」と書いていた) | 12.6 / 16.0 | 12.6 / 16.0 | 17.4 / 45.7 | 17.3 / 45.5 |

(2026-12-16 の追記: Solid 版の「スクロールした後」の 45MB は横のスクロールのたびにメモリが増える不具合だった(1.13.0 から)。列の名前を読み違えて見落としていた。2.0.1 で直し、約 21MB で止まる。記録は [`../2026-11-23-solid-speed/README.md`](../2026-11-23-solid-speed/README.md) の「2.0.0 の測り直しと 2.0.1」。)

React 版は誤差の中で、落ちた所は無い(編集は 2 つの段で導く値にした分の描き直しが減り、少し速い)。Solid 版は編集が約 35% 短い(`createOptimistic` で行を直接読み、写しの effect が無くなった)。Solid 版の 2 つの数は 2 回の実行。

初期 JS(gzip、`size:check` と同じ見積もり。KB): full 297.85 → 300.36(+2.51)/ lite 135.96 → 137.79 / standard 165.85 → 167.58 / solid-full 321.87 → 324.92(+3.05)/ solid-lite 145.42 → 147.65 / solid-standard 180.32 → 182.74。ai 15.49・ai-agent 18.33・solid-ai 16.17 は上限の中。増えた主な所(縮めた JS): 合わせ直しの `engine/gridStateAlignment` +2.5KB・`engine/stateAlignment` +0.5KB・`editController` / `createGridEngine` / `memo` がそれぞれ +0.5〜0.6KB・`paginationController` +0.7KB・右クリックの選択の移り先 +0.3KB(段 7 の修正の後の値。段 6 の時点は full 300.33 / solid-full 324.81)。上限は実測 + 0.5KB(full 300.9 / lite 138.3 / standard 168.1 / solid-full 325.4 / solid-lite 148.1 / solid-standard 183.2KB。全部入りは目安の 300KB を 0.3KB 超える。2026-12-15 カードでユーザーの OK)。

### 実アプリでの点検(上げる利用者として。段 7)

1.21.1 で動いている実アプリ 5 本(1.21.0 の点検 AF1 / AF2 / AF4 / AF5 / AF6 のアプリ)を、pack した 2.0.0 の候補へ**利用者として上げた**(リポジトリは読まず、npm に入る README / API リファレンス / Skill とサイトの写し・手引き・CHANGELOG だけを見る)。上げる前(npm の公開版 1.21.1)と後で同じ操作を Playwright の実際の入力で流し、DOM・選択・通知の順番と引数・`getState()`・クリップボードを比べた。3 本の点検を並べて回した。アプリのソースは `audit/dogfood/2026-12-15-upgrade-2.0/`。

- **U1**(React 版): Vite + React 19 + Mantine 8 の売上の表(詳細フィルター・印刷・Modal の中の表)と 1.20.0 までの書き方のアプリ + Vitest(jsdom + user-event)。既定が変わった 6 つをキーとマウスで確かめ、1.x に戻す書き方(`excelShortcuts={false}` / `multiRangeSelection={false}` / `picker: 'native'`)で 1.21.1 と同じに戻るか。dev と本番。
- **U2**(Solid 版): Vite 8 + Solid 2.0 の設備の点検記録(signal の行と store の行の 2 つ)を Solid 2.0.0 と最新の 2.x で。行の受け方(非同期の行・`rows={latest(rows)}`・利用者の `action` の中の書き込み・断る・保存の失敗)・開発時の Solid の知らせの数と種類・同じ tarball の React 版の同じ表と動きが同じか。dev と本番。
- **U3**(Next.js の `/lite`・serverSide・AI): Next.js 16 の `/lite` + 英語 + Tailwind v4 の表(部品の無い構成で既定の変化がどう効くか・開発時の警告・ビルドした JS の大きさ)と serverSide の顧客台帳 + `/ai`(`kept`・エージェントの道具)。

| ID | 重要度 | 中身 | 対応 |
| --- | --- | --- | --- |
| U1-01 | 高(書いていない通知の順) | 範囲の外の右クリックで選択を移したとき、`onActiveCellChange` が `onContextMenuOpen` の後に来ていた(描いた後の通知で知らせていたため)。Excel と同じ「移してから開く」なら、移した通知が先 | 直した(React 版 `GridShell` / Solid 版 `SpreadsheetGrid` の右クリックで、移した直後に `activeCellNotifier.update` を同じ処理の中で。描いた後にもう 1 回は出さない = 同じ値の通知は飛ばす)。テスト: React 版 `SpreadsheetGrid.menuNotes.integration.test.tsx`・比べるテスト `menuNotes.parity.test.tsx`(`onActiveCellChange → getContextMenuItems → onContextMenuOpen`) |
| U2-01 | 高(Solid 版だけ・書いていない通知の順) | `trackChanges` の表の元に戻すで、Solid 版は `onRowsChange → onChangesChange → onActiveCellChange`、React 版と 1.21.1 は `onRowsChange → onActiveCellChange → onChangesChange`。段 3b で変更の追跡を memo(`changeTracker.align`)にしたため、知らせのコントローラの update が `onRowsChange` の反映の中(アクティブセルを戻す前)に積まれ、Solid の effect は宣言の順ではなく汚れた順に走る | 直した(`primitives/userCallback` の `deferControllerUpdate` に時機を足し、知らせ(`'effect'`)のコントローラの update は処理の後(次のマイクロタスク)にまとめて回す = React の passive effect と同じ。描く所(`'render'`)は今までどおり同じ処理の中 = テストの「`fireEvent` → `flush()` → 確かめる」の形も変わらない)。比べるテスト `changeTracking.parity.test.tsx` で `onActiveCellChange` も見る |
| U2-02 | 中(手引きの誤り) | 手引きと Solid 版の CHANGELOG は「store の行を利用者の `action` の中で書くと `action` の後に出る」と書いていたが、signal の行も同じ(B1 で行を直接読むようになったので、Solid の保留のとおり) | 手引き(日本語 / 英語)と Solid 版の CHANGELOG を signal / store の両方に。すぐ見せたいときは `createOptimistic` / `createOptimisticStore`、または先に `setRows(next)` してから `save(next)` |
| U2-03 | 低(手引きの不足) | 利用者の部品が保留中の値を読むと Solid の開発時の知らせ `STACKED_HOLDS` / `SILENT_HOLD` が出る(グリッドの中からではない) | 手引きの「開発時の知らせ」に、出る場面と `latest(rows)` を足した |
| U1-03 | 中(書いていない動きの違い) | 複数の範囲が既定になったので、チェックボックスの列のセルの `Ctrl+クリック` は値を切り替えず範囲を足す(1.x は切り替えていた) | 手引きの表と本文・CHANGELOG に書いた(戻すときは `multiRangeSelection={false}`) |
| U1-04 / U2-06 / U3-02 | 中(手引きの不足・型) | 行の型を受ける汎用の部品や `useRef<SpreadsheetGridHandle<unknown>>` が 2.0 で型エラー(`T extends object`。宣言の所の TS2344)。手引きの直し方が `<T>` の包み部品だけだった | 手引きの型の節を書き直した(`unknown` → `object`、列を作る関数の `<T extends object>`、1.x でも包み部品には要っていたこと) |
| U3-01 | 中(ドキュメントの誤り) | API リファレンス(日本語 / 英語)の右クリックメニューの節に「右クリックしてもセル選択は変化しない」が残っていた | 範囲の中は範囲のまま・外は移してから開く・キーと編集中は移さない・通知の順、に直した(サイトの API のページも生成し直し、右クリックのガイドにも通知の順) |
| ほか(U1・U2) | 低(手引きの不足) | `excelShortcuts={false}` は 1.x でも効いていた `Ctrl+X` の切り取りも止める / カレンダーのエディタの `↑` / `↓` は日付を 1 日ずつ動かす(1.x のブラウザの欄は年・月・日の部分を動かしていた)/ 右クリックで選択が移ることと Mantine の Modal の `Esc` の重なり | 手引きの表と本文(日本語 / 英語)・CHANGELOG に書いた |

記録だけの低 3 件(U2-04・U2-05・U3-03)は、点検の報告では直さずに残すとしたもの。報告の本文はこの記録へ写す前にセッションの文脈が要約されたため、中身はこの表に残せていない(どれも高・中ではなく、動きの違いの書き漏れでもない)。

表にあるもののほかに、1.21.1 との動きの違いの報告は無かった(既定の変化 6 つは手引きどおりに効き、1.x に戻す書き方で戻った。`/lite` で部品を入れない構成は 1.x の動きのまま = `audit/dogfood/2026-12-15-upgrade-2.0/U3/` の確かめ)。