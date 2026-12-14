// 取引明細のデータ(決まった種から作る。テストで同じ行を計算し直せるように)

export type Entry = {
  id: string;
  date: string; // YYYY-MM-DD
  dept: string;
  account: string;
  memo: string;
  amount: number | null;
  tax: string;
  staff: string;
  approved: boolean;
  // ツリー表示(伝票 → 明細)のとき
  parentId?: string | null;
  // ラベル行(月の区切り)のとき
  kind?: 'label' | 'voucher';
  label?: string;
};

export const DEPTS = ['営業部', '経理部', '総務部', '人事部', '開発部', '製造部', '購買部', '物流部'];
export const ACCOUNTS = [
  '旅費交通費', '交際費', '消耗品費', '通信費', '水道光熱費', '地代家賃', '広告宣伝費',
  '支払手数料', '会議費', '福利厚生費', '売上高', '仕入高', '外注費', '修繕費', '保険料', '租税公課',
];
export const TAXES = ['課税10%', '軽減8%', '非課税', '不課税', '対象外'];

const FAMILY = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '佐々木', '山口', '松本', '井上', '木村', '林', '斎藤', '清水'];
const GIVEN = ['太郎', '花子', '一郎', '美咲', '健太', '陽菜', '大輔', '結衣', '翔', 'さくら', '直樹', '真由美', '拓也', '愛', '浩二'];
export const STAFF: string[] = [];
for (const f of FAMILY) for (const g of GIVEN) STAFF.push(`${f} ${g}`);
// 20 × 15 = 300 人

const MEMO_HEAD = ['東京出張', '大阪出張', '名古屋出張', '取引先接待', 'コピー用紙', 'トナー', '携帯電話料金', 'インターネット回線', '電気代', '事務所家賃', 'Web 広告', '振込手数料', '社内会議 弁当', '健康診断', '商品売上', '部品仕入', 'システム保守', 'エアコン修理', '火災保険', '印紙代'];
const MEMO_TAIL = ['', '(新幹線)', '(タクシー)', '4月分', '5月分', '追加分', '返金あり', '至急', '(株)山田商事', '(有)青空物流', 'ABC Corp.', 'ﾃｽﾄ ｶﾅ'];
const LONG_MEMO = '取引先との打ち合わせのための出張。往復の新幹線と現地のタクシー代を含む。領収書は経理部へ提出済み。';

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

const pad = (n: number, w: number) => String(n).padStart(w, '0');

export function makeDates(): string[] {
  const out: string[] = [];
  const d = new Date(Date.UTC(2025, 0, 1));
  while (d.getUTCFullYear() < 2027) {
    out.push(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}`);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out; // 730 日
}

export function generateEntries(count: number, seed = 20261214): Entry[] {
  const rnd = mulberry32(seed);
  const dates = makeDates();
  const memos: string[] = [];
  for (const h of MEMO_HEAD) for (const t of MEMO_TAIL) memos.push(t ? `${h} ${t}` : h);
  const rows: Entry[] = new Array(count);
  const perDay = count / dates.length;
  for (let i = 0; i < count; i += 1) {
    const dayIndex = Math.min(dates.length - 1, Math.floor(i / perDay));
    const r = rnd();
    const memo = r < 0.05 ? '' : r < 0.07 ? LONG_MEMO : memos[Math.floor(rnd() * memos.length)];
    const amountRoll = rnd();
    const amount = amountRoll < 0.005 ? null : Math.round(rnd() * rnd() * 600) * 1000 + (amountRoll < 0.3 ? 0 : Math.floor(rnd() * 1000));
    rows[i] = {
      id: `T${pad(i + 1, 7)}`,
      date: dates[dayIndex],
      dept: DEPTS[Math.floor(rnd() * DEPTS.length)],
      account: ACCOUNTS[Math.floor(rnd() * ACCOUNTS.length)],
      memo,
      amount,
      tax: TAXES[Math.floor(rnd() * TAXES.length)],
      staff: STAFF[Math.floor(rnd() * STAFF.length)],
      approved: rnd() < 0.7,
    };
  }
  // 日付 → 部門の順に並べる(帳簿の並び)
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.dept < b.dept ? -1 : a.dept > b.dept ? 1 : 0));
  return rows;
}

// 伝票(同じ日・同じ部門の続く 1〜6 行)を親にしたツリーの行
export function toVoucherTree(rows: Entry[]): Entry[] {
  const out: Entry[] = [];
  let i = 0;
  let v = 0;
  while (i < rows.length) {
    const first = rows[i];
    let size = 1 + ((i * 7) % 6);
    let end = i + 1;
    while (end < rows.length && end - i < size && rows[end].date === first.date && rows[end].dept === first.dept) end += 1;
    size = end - i;
    v += 1;
    const vid = `V${pad(v, 6)}`;
    out.push({
      id: vid,
      date: first.date,
      dept: first.dept,
      account: '',
      memo: `伝票 ${vid}`,
      amount: null,
      tax: '',
      staff: first.staff,
      approved: false,
      parentId: null,
      kind: 'voucher',
    });
    for (let k = i; k < end; k += 1) out.push({ ...rows[k], parentId: vid });
    i = end;
  }
  return out;
}

// 月の区切りのラベル行を挟む
export function withMonthLabels(rows: Entry[]): Entry[] {
  const out: Entry[] = [];
  let month = '';
  for (const row of rows) {
    const m = row.date.slice(0, 7);
    if (m !== month) {
      month = m;
      out.push({
        id: `L${m}`,
        date: '',
        dept: '',
        account: '',
        memo: '',
        amount: null,
        tax: '',
        staff: '',
        approved: false,
        kind: 'label',
        label: `${m.slice(0, 4)}年${Number(m.slice(5))}月`,
      });
    }
    out.push(row);
  }
  return out;
}
