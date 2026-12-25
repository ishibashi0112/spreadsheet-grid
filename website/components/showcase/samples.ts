import type { ComponentType, CSSProperties } from 'react';
import dynamic from 'next/dynamic';
import type { SampleProps } from './types';

// 見本帳の一覧。表の部品は見本ごとに別のチャンクで、画面に近づいてから読む(gallery.tsx)。
// ssr: false = 見本は幅や時刻で中身が変わるものがあり、近づくまで描かないので、サーバーでは描かない。
type Text = { ja: string; en: string };
type Base = { id: string; name: Text; tryIt: Text; Comp: ComponentType<SampleProps> };
export type WorkSample = Base & { ask: Text; why: { ja: string[]; en: string[] } };
export type FunSample = Base & { line: Text; room: CSSProperties };

export const WORK_SAMPLES: WorkSample[] = [
  {
    id: 'orders', Comp: dynamic(() => import('./work/orders'), { ssr: false }),
    name: { ja: '受注一覧', en: 'Orders' },
    ask: { ja: '納期の近い順に、手配の進み具合を管理する', en: 'Track how far each order has moved, nearest due date first' },
    why: {
      ja: ['赤と黄は、遅れと「今日・明日」の納期だけに使う', '進み具合は 4 つの目盛りで、読まずに比べられる', '選んだ受注をまとめて次の段階へ進められる'],
      en: ['Red and yellow are kept for late orders and those due today or tomorrow', 'Progress is a four-step scale you can compare without reading', 'Selected orders move to the next step together'],
    },
    tryIt: { ja: '「遅れ」で絞り、行を選んで進める。', en: 'Filter by late orders, select rows and move them on.' },
  },
  {
    id: 'shift', Comp: dynamic(() => import('./work/shift'), { ssr: false }),
    name: { ja: 'シフト表', en: 'Shift schedule' },
    ask: { ja: '2 週間分の勤務を割り当て、必要な人数を確かめる', en: 'Assign two weeks of shifts and check the headcount' },
    why: {
      ja: ['日勤は白のまま、ほかの勤務と休みだけを塗り分ける', '下の行がその場で数え直し、足りない人数を出す', '休みが 4 日に届かない人は右端が赤くなる'],
      en: ['Day shifts stay white; only other shifts and days off are filled', 'The bottom rows recount as you edit and show any shortage', 'The right edge turns red for anyone with fewer than four days off'],
    },
    tryIt: { ja: 'ますを引いて選び、「日勤」を押す。角の四角を引いてもよい。', en: 'Drag to select cells, then press Day. Dragging the corner handle works too.' },
  },
  {
    id: 'stock', Comp: dynamic(() => import('./work/stock'), { ssr: false }),
    name: { ja: '在庫と発注', en: 'Stock and purchasing' },
    ask: { ja: '在庫の残りと発注の目安を見て、発注数を決める', en: 'Decide how much to order from stock levels and reorder points' },
    why: {
      ja: ['在庫の棒と「発注の目安」の線を重ねて見せる', '売れる速さから、あと何日もつかを出す', '数を打つ列だけを入力欄の見た目にして、右に固定する'],
      en: ['The stock bar carries a line for the reorder point', 'Days left are worked out from how fast each item sells', 'Only the column you type in looks like an input, and it stays pinned on the right'],
    },
    tryIt: { ja: '「必要な数を入れる」を押してから、数を直す。', en: 'Fill in the suggested quantities, then adjust them.' },
  },
  {
    id: 'quote', Comp: dynamic(() => import('./work/quote'), { ssr: false }),
    name: { ja: '見積書', en: 'Quotation' },
    ask: { ja: '紙の書式のまま明細を入力し、合計を計算する', en: 'Type line items straight into the paper form and get the total' },
    why: {
      ja: ['紙の見積書の中で、明細をそのまま打てる', '最後の行に打つと、明細が 1 行増える', '小計、消費税、合計は打つたびに変わる'],
      en: ['Line items are edited inside the document itself', 'Typing in the last row adds another line', 'Subtotal, tax and total update with every entry'],
    },
    tryIt: { ja: '数量を変える。最後の行に品名を打つ。', en: 'Change a quantity. Type an item name in the last row.' },
  },
  {
    id: 'budget', Comp: dynamic(() => import('./work/budget'), { ssr: false }),
    name: { ja: '予算と実績', en: 'Budget and actuals' },
    ask: { ja: '科目ごとに予算との差を見る', en: 'See the gap from budget for each account' },
    why: {
      ja: ['差の棒は、右が予算より多く、左が少ない', '色は良し悪し。費用が増えたときは右でも赤になる', '利益の行は、内訳を直すと計算し直す'],
      en: ['Bars point right when over budget and left when under', 'Color means good or bad, so an overspent cost is red even on the right', 'Profit rows recalculate when you edit the details'],
    },
    tryIt: { ja: '見出しの三角で内訳を閉じる。実績を打ち替える。', en: 'Close a section with its triangle. Edit an actual figure.' },
  },
  {
    id: 'roles', Comp: dynamic(() => import('./work/roles'), { ssr: false }),
    name: { ja: '権限の設定', en: 'Permissions' },
    ask: { ja: '役割ごとに、使える操作を決める', en: 'Decide what each role is allowed to do' },
    why: {
      ja: ['許可は塗り、不許可は枠。色に頼らず形で読める', '役割ごとの人数を見て、影響の大きさが分かる', '変えた所に印が付き、保存する前に戻せる'],
      en: ['Allowed is filled, denied is outlined, so shape carries the meaning', 'Each role shows how many people a change affects', 'Edited cells are marked and can be undone before saving'],
    },
    tryIt: { ja: 'ますを押して変え、「元に戻す」か「保存する」を押す。', en: 'Click cells to change them, then undo or save.' },
  },
  {
    id: 'monitor', Comp: dynamic(() => import('./work/monitor'), { ssr: false }),
    name: { ja: '稼働の監視', en: 'Service monitoring' },
    ask: { ja: '応答の遅れと障害を見つける', en: 'Spot slow responses and outages' },
    why: {
      ja: ['正常な行は沈め、問題のある行だけに色を敷く', '障害が起きると、その行が一番上へすべって上がる', '印の形も変えるので、色が見分けにくい人にも伝わる'],
      en: ['Healthy rows recede; only rows with a problem are tinted', 'When a service goes down, its row slides to the top', 'Marks change shape as well, so color is never the only cue'],
    },
    tryIt: { ja: '十数秒待つと、行が入れ替わる。', en: 'Wait ten seconds or so and the rows reorder.' },
  },
];

const zen = '"Zen Kaku Gothic New", sans-serif';
// 部屋の色と見出しの書体。--show-* は gallery.css が使う
const room = (bg: string, ink: string, button: string, buttonInk: string, weight = 900, font = zen) =>
  ({ '--show-bg': bg, '--show-ink': ink, '--show-button': button, '--show-button-ink': buttonInk, '--show-weight': weight, '--show-font': font }) as CSSProperties;

export const FUN_SAMPLES: FunSample[] = [
  {
    id: 'menu', Comp: dynamic(() => import('./fun/menu'), { ssr: false }),
    name: { ja: 'お品書き', en: 'Restaurant menu' },
    line: { ja: 'セルが短冊。縦書きなので、右から読む。', en: 'Each cell is a paper strip. The text runs vertically, so read from the right.' },
    tryIt: { ja: '品を押すと売り切れになる。もう一度押すと戻る。', en: 'Click a dish to mark it sold out. Click again to bring it back.' },
    room: room('#e9b872', '#35180a', '#35180a', '#ffffff', 400, '"Yuji Syuku", serif'),
  },
  {
    id: 'elements', Comp: dynamic(() => import('./fun/elements'), { ssr: false }),
    name: { ja: '元素周期表', en: 'Periodic table' },
    line: { ja: '空いているますは、何も描かないセル。', en: 'The gaps are cells that draw nothing.' },
    tryIt: { ja: '元素を押す。下の種類を押すと、その仲間だけが残る。', en: 'Click an element. Click a family below to keep only its members.' },
    room: room('#d8ccff', '#24124f', '#24124f', '#ffffff', 700, `"Jost", ${zen}`),
  },
  {
    id: 'reversi', Comp: dynamic(() => import('./fun/reversi'), { ssr: false }),
    name: { ja: 'リバーシ', en: 'Reversi' },
    line: { ja: '8 列 8 行の表で対戦する。石は裏返る。', en: 'A game on an 8 by 8 table, with discs that flip.' },
    tryIt: { ja: '点のあるますを押す。相手はコンピューター。', en: 'Click a dotted square. You play against the computer.' },
    room: room('#ffc894', '#401400', '#401400', '#ffffff'),
  },
  {
    id: 'glass', Comp: dynamic(() => import('./fun/glass'), { ssr: false }),
    name: { ja: 'ガラス', en: 'Glass' },
    line: { ja: '透ける板を 1 枚置いて、その上の表は全部透明に。', en: 'One translucent pane, with a fully transparent table on top.' },
    tryIt: { ja: '通知のスイッチを押す。見出しの「最低と最高」の幅を変える。', en: 'Flip the switches. Resize a column from its header.' },
    room: room('#cfe6ff', '#062a55', '#0b63d8', '#ffffff', 700, `-apple-system, "Hiragino Sans", ${zen}`),
  },
  {
    id: 'stitch', Comp: dynamic(() => import('./fun/stitch'), { ssr: false }),
    name: { ja: '刺しゅうの図案', en: 'Cross-stitch' },
    line: { ja: 'セルが布の目。範囲を選んで、糸の色を押すと縫える。', en: 'Cells are the weave. Select a range and pick a thread to stitch it.' },
    tryIt: { ja: 'ますを引いて選び、糸の色を押す。角の四角を引くと模様が続く。', en: 'Drag to select, then click a thread color. Drag the corner handle to repeat the pattern.' },
    room: room('#17633f', '#ffffff', '#ffffff', '#17633f'),
  },
  {
    id: 'race', Comp: dynamic(() => import('./fun/race'), { ssr: false }),
    name: { ja: 'レースの計時', en: 'Race timing' },
    line: { ja: '順位が入れ替わると、行がすべって動く。', en: 'Rows slide when positions change.' },
    tryIt: { ja: '順位の見出しを押して並べ替える。', en: 'Click the position header to sort.' },
    room: room('#d4122b', '#ffffff', '#ffffff', '#15161a', 900, `"Barlow Condensed", ${zen}`),
  },
  {
    id: 'rpg', Comp: dynamic(() => import('./fun/rpg'), { ssr: false }),
    name: { ja: 'ゲームの道具屋', en: 'Item shop' },
    line: { ja: '選んだ品物の説明が、下の窓に 1 文字ずつ出る。', en: 'The description of the selected item types itself out below.' },
    tryIt: { ja: '品物を選んで「かう」を押す。矢印キーでも選べる。', en: 'Pick an item and press the first button to buy it. Arrow keys work too.' },
    room: room('#2447d8', '#ffffff', '#000000', '#ffffff', 400, '"DotGothic16", monospace'),
  },
  {
    id: 'moon', Comp: dynamic(() => import('./fun/moon'), { ssr: false }),
    name: { ja: '月の暦', en: 'Moon calendar' },
    line: { ja: '1 年ぶんの月を、日ごとに 1 セル。', en: 'A year of moons, one cell a day.' },
    tryIt: { ja: '日を押すか、矢印キーで動く。', en: 'Click a day, or move with the arrow keys.' },
    room: room('#aeb5c0', '#2a2f3a', '#2a2f3a', '#ffffff', 500, `"Jost", ${zen}`),
  },
  {
    id: 'tv', Comp: dynamic(() => import('./fun/tv'), { ssr: false }),
    name: { ja: '番組表', en: 'TV listings' },
    line: { ja: '長い番組は、縦に結合したセル。', en: 'Longer programs are cells merged down the column.' },
    tryIt: { ja: '番組を押す。結合したセルもまとめて選べる。', en: 'Click a program. Merged cells are selected as one.' },
    room: room('#b9c0bb', '#111111', '#111111', '#ffffff', 700, '"BIZ UDPGothic", sans-serif'),
  },
  {
    id: 'seq', Comp: dynamic(() => import('./fun/seq'), { ssr: false }),
    name: { ja: 'リズムマシン', en: 'Rhythm machine' },
    line: { ja: '列が拍、行が音。セルを押すと曲が変わる。', en: 'Columns are beats, rows are sounds. Click cells to change the tune.' },
    tryIt: { ja: '「音を出す」を押してから、ますを押す。', en: 'Press Play sound, then click the cells.' },
    room: room('#ff5fa8', '#1d1450', '#241a5e', '#ffffff'),
  },
  {
    id: 'chalk', Comp: dynamic(() => import('./fun/chalk'), { ssr: false }),
    name: { ja: '黒板の時間割', en: 'Blackboard timetable' },
    line: { ja: '同じ教科が続くと、1 つのますにつながる。', en: 'Back-to-back lessons in the same subject join into one cell.' },
    tryIt: { ja: '教科を打ち替える。上と同じ教科にするとつながる。', en: 'Edit a subject. Match the one above and the cells join.' },
    room: room('#f3d9a4', '#3b2a10', '#24564a', '#ffffff', 400, '"Yusei Magic", sans-serif'),
  },
  {
    id: 'records', Comp: dynamic(() => import('./fun/records'), { ssr: false }),
    name: { ja: 'レコード棚', en: 'Record shelf' },
    line: { ja: '背の高い行に、ジャケットと溝の絵。', en: 'Tall rows with sleeves and grooves.' },
    tryIt: { ja: '行にポインタを乗せると、盤が出てくる。', en: 'Hover a row and the record slides out.' },
    room: room('#f7b9c4', '#2a0a12', '#2a0a12', '#ffffff', 900, `"Syne", ${zen}`),
  },
  {
    id: 'station', Comp: dynamic(() => import('./fun/station'), { ssr: false }),
    name: { ja: '駅の発車標', en: 'Departure board' },
    line: { ja: '文字が変わった札だけが、ぱたぱたとめくれる。', en: 'Only the flaps whose letters change flip over.' },
    tryIt: { ja: '「次の電車を発車させる」を押す。', en: 'Send off the next train with the button below the board.' },
    room: room('#dfe6e3', '#1f2629', '#1f2629', '#ffffff', 700),
  },
  {
    id: 'gantt', Comp: dynamic(() => import('./fun/gantt'), { ssr: false }),
    name: { ja: '工程表', en: 'Construction schedule' },
    line: { ja: 'バーは結合したセル。日数を打ち替えると伸び縮みする。', en: 'Bars are merged cells that stretch when you change the number of days.' },
    tryIt: { ja: '日数のセルに数字を打つ。', en: 'Type a number in a days cell.' },
    room: room('#ffd21f', '#1c1c1c', '#1c1c1c', '#ffd21f'),
  },
  {
    id: 'ledger', Comp: dynamic(() => import('./fun/ledger'), { ssr: false }),
    name: { ja: '出納帳', en: 'Cash book' },
    line: { ja: '金額は 1 けた 1 ます。残高と合計は打つたびに変わる。', en: 'One digit per box. The balance and totals change as you type.' },
    tryIt: { ja: '収入か支出のセルに金額を打つ。', en: 'Type an amount in an income or expense cell.' },
    room: room('#bfe0cf', '#12402c', '#1b5c40', '#ffffff', 700, '"Shippori Mincho", serif'),
  },
];