// 取引明細のデータ(生成)。決まった種から作るので、同じ番号の行はいつも同じ中身。

export type Status = '未承認' | '承認済' | '差戻し';

export type Txn = {
  kind: 'txn';
  id: number;
  parentId: number | null;
  date: string; // YYYY-MM-DD
  dept: string;
  account: string;
  memo: string;
  amount: number;
  staff: string;
  status: Status;
};

export type LabelRow = {
  kind: 'label';
  id: string;
  title: string;
};

export type LedgerRow = Txn | LabelRow;

export const DEPTS = ['営業一部', '営業二部', '経理部', '総務部', '開発部', '製造部', '物流部'];
export const ACCOUNTS = ['旅費交通費', '消耗品費', '通信費', '会議費', '交際費', '支払手数料', '広告宣伝費', '売上高', '外注費', '地代家賃'];
export const STAFF = ['佐藤 健太', '鈴木 美咲', '高橋 翔', '田中 陽子', '伊藤 大輔', '渡辺 真由美', '山本 拓也', '中村 さくら', '小林 誠', '加藤 由美'];
export const STATUSES: Status[] = ['未承認', '承認済', '差戻し'];

const MEMO0 = ['文具購入', '交通費 東京⇔大阪', 'タクシー代', '切手代', 'コピー用紙', '会議の弁当', '振込手数料', '電話代 10 月分', '駐車場代', '名刺印刷'];
const MEMO1 = [
  '取引先との打合せ(新製品の価格について)',
  '展示会の出展料 前払い分の振替',
  '新入社員用のノートパソコン 3 台',
  '大阪支店の月額家賃(11 月分)',
  '広告代理店への 10 月分の支払い',
  '社内研修の講師謝礼と交通費',
  '倉庫の棚卸しに伴う臨時の人件費',
];
const MEMO2 = [
  '北海道の取引先 3 社を回る出張(札幌・旭川・函館)。航空券と 2 泊分の宿泊費、レンタカー代を含む。',
  '年末の販促キャンペーンに使うチラシ 5 万部の印刷代。デザインの修正 2 回分の追加料金を含む。',
  '基幹システムの保守契約(年額)の更新。今年から監視の範囲を広げたため前年より 12% 増。',
  '取引先の担当者交代に伴う挨拶回りの手土産代。名古屋・京都・神戸の 3 か所。',
  '製造ラインの部品交換。メーカーの技術者の出張費と部品代、交換作業の立会いの残業代。',
];
const MEMO3 = [
  '第 3 四半期の決算の修正仕訳。前期に計上した外注費のうち、検収の終わっていなかった 2 件(合計 1,240,000 円)を今期へ振り替える。\n監査法人の指摘による。経理部長の承認済み。',
  '海外の展示会(シンガポール)への出展に関わる費用の一括計上。ブースの設営費、通訳 2 名の日当、現地での輸送費、為替の差額を含む。為替は支払日の TTS で換算した。',
  '物流倉庫の移転に伴う一時費用。旧倉庫の原状回復工事、新倉庫の棚と照明の工事、引越し業者への支払い、移転期間中の臨時の配送委託費をまとめて計上する。\n(詳細は別紙の明細を参照)',
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BASE = Date.UTC(2020, 0, 1);
const DAY = 86400000;

function pad(n: number) {
  return n < 10 ? `0${n}` : String(n);
}

export function toDateString(ms: number) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function generateTxns(count: number, opts: { tree?: boolean } = {}): Txn[] {
  const rand = mulberry32(20261213);
  const out: Txn[] = new Array(count);
  let dept = DEPTS[0]!;
  const perDay = Math.max(1, Math.round(count / 2500));
  for (let i = 0; i < count; i++) {
    if (rand() < 0.3) dept = DEPTS[Math.floor(rand() * DEPTS.length)]!;
    const r = rand();
    const memo =
      r < 0.4
        ? MEMO0[Math.floor(rand() * MEMO0.length)]!
        : r < 0.7
          ? MEMO1[Math.floor(rand() * MEMO1.length)]!
          : r < 0.9
            ? MEMO2[Math.floor(rand() * MEMO2.length)]!
            : MEMO3[Math.floor(rand() * MEMO3.length)]!;
    const s = rand();
    const status: Status = s < 0.6 ? '未承認' : s < 0.97 ? '承認済' : '差戻し';
    const id = i + 1;
    out[i] = {
      kind: 'txn',
      id,
      parentId: opts.tree ? (i % 5 === 0 ? null : i - (i % 5) + 1) : null,
      date: toDateString(BASE + Math.floor(i / perDay) * DAY),
      dept,
      account: ACCOUNTS[Math.floor(rand() * ACCOUNTS.length)]!,
      memo: opts.tree && i % 5 === 0 ? `伝票 V${String(id).padStart(7, '0')} のまとめ` : memo,
      amount: Math.round((rand() * 2_500_000 - 500_000) / 10) * 10,
      staff: STAFF[Math.floor(rand() * STAFF.length)]!,
      status,
    };
  }
  return out;
}

/** 1000 行ごとに区切りのラベル行を入れる */
export function withLabels(txns: Txn[], every = 1000): LedgerRow[] {
  const out: LedgerRow[] = [];
  for (let i = 0; i < txns.length; i++) {
    if (i % every === 0) {
      const t = txns[i]!;
      out.push({ kind: 'label', id: `L-${i / every}`, title: `${t.date.slice(0, 7)} 第 ${i / every + 1} 区分(No.${t.id}〜)` });
    }
    out.push(txns[i]!);
  }
  return out;
}

export const isLabel = (row: LedgerRow): row is LabelRow => row.kind === 'label';
