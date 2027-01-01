'use client';

import { useMemo } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './tv.css';
import type { SampleProps } from '../types';

// 1 行 = 30 分。同じ番組が続く行は spanRows で 1 つのセルになる
const CH: [string, string, [string, number, string, string][]][] = [
  ['1', 'あさひ丘', [['ニュース 6', 2, '年の瀬の市場から中継', 'news'], ['川と橋の旅', 2, '沈下橋を 12 本渡る▽橋の下の食堂', ''], ['連続ドラマ 灯台の人', 2, '最終回 嵐の夜、灯が消えた。守り人が選んだのは…', 'drama'], ['ニュース 9', 2, '一年を振り返る▽天気', 'news'], ['夜の音楽室', 4, '弦楽四重奏 冬の三曲▽弓の職人を訪ねて▽楽譜の余白', '']]],
  ['3', 'まなび', [['こどもの実験', 1, '卵は立つか', 'kids'], ['手で話そう', 1, '年末のあいさつ', ''], ['きょうの一品', 1, '大根まるごと', ''], ['囲碁の時間', 3, '準決勝 解説つき▽終盤の逆転を読む', ''], ['数の話', 2, '0 を発明した人たち', ''], ['大人の理科', 2, '氷はなぜすべるのか', ''], ['語学 冬の復習', 2, '買い物で使う 20 の言い方', '']]],
  ['5', 'みなと', [['夕方ワイド', 2, '駅前の行列の正体▽値下げの品', 'news'], ['クイズ 三択の館', 4, '年末 2 時間 答えを外すと床が開く▽優勝者は館に泊まれる', 'quiz'], ['映画 終電のあとで', 5, '終電を逃した 7 人が、朝まで駅で過ごす一夜の物語。', 'drama'], ['天気', 1, '初日の出の空', 'news']]],
  ['7', 'スポーツ', [['駅伝 直前情報', 2, '全区間の下見▽坂の攻略', 'sport'], ['バスケットボール', 5, '東西対抗 生中継 延長のときは以降の番組がずれます', 'sport'], ['きょうの結果', 1, '全試合', 'news'], ['釣りの極意', 2, '寒ブリを待つ 14 時間', ''], ['卓球 名勝負', 2, 'あの 11 点をもう一度', 'sport']]],
  ['9', 'わらい', [['アニメ 豆腐小僧', 1, '豆腐を落とす', 'kids'], ['アニメ 月面商店', 1, '閉店セール', 'kids'], ['漫才 冬の陣', 6, '3 時間 生放送 32 組がひと晩で激突▽審査員も途中で舞台へ▽視聴者の投票で決着', 'quiz'], ['寝る前の一席', 1, '落語 時そば', ''], ['おもしろ通販', 3, '何に使うのか最後までわからない道具 10 選', 'quiz']]],
];
type Slot = { t: number } & Record<`ch${number}`, string>;
const INFO = new Map<string, [string, number, string, string]>();
const ROWS: Slot[] = Array.from({ length: 12 }, (_, t) => ({ t }) as Slot);
CH.forEach(([, , list], c) => { let t = 0; for (const p of list) { INFO.set(p[0], p); for (let i = 0; i < p[1]; i++, t++) ROWS[t]![`ch${c}`] = p[0]; } });
const first = (c: number, name: string) => ROWS.findIndex((r) => r[`ch${c}`] === name);

export default function Tv({ bare }: SampleProps) {
  const columns = useMemo<GridColumn<Slot>[]>(() => [
    { key: 't', title: '時', width: bare ? 80 : 46, pinned: 'left', align: 'center', getValue: (r) => (bare ? `${18 + Math.floor(r.t / 2)}:${r.t % 2 ? '30' : '00'}` : 18 + Math.floor(r.t / 2)), spanRows: !bare },
    ...CH.map(([no, station], c): GridColumn<Slot> => ({
      key: `ch${c}`, title: station, width: 210, flex: 1, minWidth: 176,
      ...(bare ? {} : {
        spanRows: true,
        cellClassName: ({ value }: { value: unknown }) => `prog ${INFO.get(String(value))?.[3] ?? ''}`,
        renderHeader: () => <span className="station-name"><b>{no}</b>{station}</span>,
        renderCell: ({ value }: { value: unknown }) => { const p = INFO.get(String(value)); return p ? <span className="show" style={{ height: p[1] * 58 - 2 }}><b><i>{first(c, p[0]) % 2 ? '30' : '00'}</i>{p[0]}</b>{p[2]}</span> : null; },
      }),
    })),
  ], [bare]);
  return <SpreadsheetGrid className={bare ? undefined : 'tv'} rows={ROWS} columns={columns} rowKeyGetter={(r) => r.t} readOnly
    height={bare ? 400 : 52 + 12 * 58} rowHeight={bare ? undefined : 58} headerHeight={bare ? undefined : 52} rowHeaderWidth={bare ? undefined : 0}
    showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableRowHover={bare} />;
}