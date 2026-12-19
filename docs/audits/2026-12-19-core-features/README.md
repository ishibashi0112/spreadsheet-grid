# 機能の配線を core へ寄せる(A 案)のパイロット — 2026-12-19

設計は Claude Doc「/lite を core に寄せて小さくする設計(A 案)」https://claude.ai/artifact/Q1iZyyvXyamoQp4vG48Cwv 。ユーザーの選択は
「A を core に寄せて進める」(2026-12-19 13:45Z)と「パイロットから始める」(14:04Z)。パイロットで減った大きさと 2.1.0 との差を
測り、続けるかをもう一度決める約束。

## 進み具合

| 段 | 内容 | 状況 |
| --- | --- | --- |
| 0 | ベースライン(2.1.0 = 25d5610): tsc 2 つ 0・eslint 0・vp test 392 files / 4,705・Solid typecheck 0 / test 604 / ssr 15 / prod 604・build:lib 0・size:check 上限内 | 済み |
| 1 | ページ送りの配線を core の `engine/paginationController` へ(下の「移したもの」) | 済み(このブランチだけ。PR は作っていない) |
| 1 の確かめ | tsc 2 つ 0・eslint 0・vp test 392 files / 4,705・Solid typecheck 0 / test 604 / ssr 15 / prod 604・build:lib 0・size:check 上限内。ハーネスと 2.1.0 との `t-diff.mjs` は続けると決まってから回す | 済み |
| 1 の判断 | 減りが設計の「0.5KB も減らなければ形を考え直す」より小さいので、続けるかをユーザーに聞く | 待ち |

## 移したもの(段 1)

- core `engine/paginationController` に `setup`(pagination prop の解決・自動のページの大きさ・autoPageSize + autoHeight の開発時の
  警告)・`derive`(今のページ・ページだけの行モデル・下部バーの今のページと操作。中身が同じ間は同じ参照)・`pageView`(ハンドルの
  範囲の選択が使うページの行モデル)・`historyLocator`(元に戻すの行の探し方のページの読み替え。前の
  `controllers/historyController` の `pageHistoryRowLocator`)を足した。代役(`engine/features.ts`)は区切らない値を返す。
- React 版の殻(`GridShell.tsx`)と Solid 版の殻(`SpreadsheetGrid.tsx`)はこれを呼ぶだけにした。機能の部品から
  `resolvePaginationOptions` / `resolveAutoPageSize` を外した。React 版の帯の包み(`.ssg-pager-band`)は `view/GridPager` へ。
- Solid 版は `featureOf('pagination')` を読む memo で決め直す(後から読む表で機能が届いたら差し替えたコントローラで決め直すため)。

## 大きさ(size:check、esbuild gzip、KB)

| 構成 | 2.1.0 | パイロット | 差 |
| --- | --- | --- | --- |
| lite(React 版の機能なし) | 131.35 | 131.10 | −0.25 |
| standard | 161.17 | 160.89 | −0.28 |
| lazy | 186.86 | 186.68 | −0.18 |
| full | 295.62 | 295.84 | +0.22 |
| solid-lite | 142.39 | 142.19 | −0.20 |
| solid-standard | 177.69 | 177.46 | −0.23 |
| solid-lazy | 203.88 | 203.77 | −0.11 |
| solid-full | 320.74 | 320.96 | +0.22 |

設計で見込んだのは lite −1KB 前後・full +0.3KB 以内(0.5KB も減らなければ考え直す)。

## 見込みより小さかった理由

- 設計の 1.9KB は「ページ送りの名前が出てくる行」を数えた値で、上限寄りだった。移せたのは、ページ送りがあるときだけ動くまとまり
  (prop の解決の呼び出し・範囲と行モデルの導き方・下部バーの値・開発時の警告)だけ。prop の解決と自動の大きさの関数は 2.1.0 でも
  機能の部品にあり、もともと /lite に入っていなかった。
- 残りは機能の有無に関係なく動く所: 公開の番号(ハンドル・通知・`renderCell`・行番号の `+ pageStart`。殻で約 1KB min・
  `engine/gridApi` で約 1.6KB min)、ページをまたぐラベル行の固定、ツリー × ページの選択の付け替え。これらは呼ぶ所が残るので、
  部品へ移しても減らない。
- 列フィルター(見積もり 3.8KB)の行を同じ目で見ると、まとめて移せそうなのは見出しのフィルター欄と詳細フィルターの配線と
  状態の扱いの一部で、約 1〜1.2KB。ほかは行の段へ値を渡す所と /lite の代役。
- このため A を最後まで進めた見込みは、機能なしの /lite で −5〜8KB(React 版 約 123〜126KB・Solid 版 約 134〜137KB)、
  全部入り +3〜4KB。目標(React 版 120KB・Solid 版 130KB 以下)には届かない見込み。