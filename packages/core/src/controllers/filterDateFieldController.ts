// 追加(2.3.0 / ポップアップの差し替え口の 1 回目): 列フィルターの日付の欄(dateSet の条件の日付。React 版・Solid 版の
//   view/FilterDateField)の状態と操作です(DOM / フレームワーク非依存)。打った文字・読めない印・カレンダーの開閉・段・
//   見ている年月を 1 つのスナップショットで持ち、確定は update で受け取った onCommit を呼びます。
//   これまで React 版と Solid 版の画面の中にそれぞれあった状態をここへ移しました(動きは変えていない)。カレンダーの中身を
//   描く口(renderCalendar)へ、セルのエディタのカレンダーと同じ形の状態と操作を渡すためです(logic/calendarContext)。
//   - 打った文字は Enter / フォーカスが外れたときに読む(セルの date エディタと同じ読み方 = logic/editorValues の
//     parseFilterDateText)。空は条件を消す、読めない文字は確定せず読めない印のまま打ち続ける。
//   - カレンダーは開くたびに、今の値(無ければ今日)の月の日の段から始める。日・今日・クリアは確定して閉じる。
import type { DateTimeCalendarView } from './dateTimeEditorController';
import { parseFilterDateText } from '../logic/editorValues';
import { toDateKey } from '../logic/filtering';
import { createValueStore } from '../logic/valueStore';

export type FilterDateFieldSnapshot = {
  // 打っている文字。null = 打っていない(欄は値を表示の形で見せる)。
  editingText: string | null;
  // 読めない文字を確定しようとした。
  invalid: boolean;
  panelOpen: boolean;
  view: DateTimeCalendarView;
  // 見ている年と月(month は 0 始まり)。
  year: number;
  month: number;
};

export type FilterDateFieldArgs = {
  // 'YYYY-MM-DD' か ''(未入力)。
  value: string;
  // 正規化した値で確定する('' = 条件を消す)。
  onCommit: (value: string) => void;
};

export type FilterDateFieldController = {
  getSnapshot: () => FilterDateFieldSnapshot;
  subscribe: (listener: () => void) => () => void;
  update: (args: FilterDateFieldArgs) => void;
  // 入力欄の文字が変わった。
  input: (text: string) => void;
  // 打った文字を確定する(Enter / フォーカスが外れた)。打っていなければ何もしない。
  commitText: () => void;
  openPanel: () => void;
  closePanel: () => void;
  togglePanel: () => void;
  // カレンダー。日・今日・クリアは確定して閉じる。月と年は 0 始まりの月 / 西暦。
  chooseDay: (key: string) => void;
  chooseToday: () => void;
  clear: () => void;
  navigate: (direction: 1 | -1) => void;
  drillUp: () => void;
  drillDown: () => void;
  chooseMonth: (monthIndex: number) => void;
  chooseYear: (year: number) => void;
  // 今日の日付のキー('YYYY-MM-DD')。
  todayKey: () => string;
};

// 追加(2.12.0 / WCAG 3.3.1): 読めない日付の理由の文字を欄の下に出すまでの間です。読めないと分かるのは欄から出たときなので、
//   すぐ出すと、押し下げたボタンが下へずれて押せなくなります。
export const FILTER_DATE_ERROR_DELAY_MS = 250;

export const createFilterDateFieldController = (now: () => Date = () => new Date()): FilterDateFieldController => {
  const today = now();
  const store = createValueStore<FilterDateFieldSnapshot>({
    editingText: null,
    invalid: false,
    panelOpen: false,
    view: 'days',
    year: today.getFullYear(),
    month: today.getMonth(),
  });
  let args: FilterDateFieldArgs = { value: '', onCommit: () => {} };
  const set = (patch: Partial<FilterDateFieldSnapshot>) => {
    const current = store.getSnapshot();
    let changed = false;
    for (const key of Object.keys(patch) as (keyof FilterDateFieldSnapshot)[]) {
      if (!Object.is(current[key], patch[key])) {
        changed = true;
        break;
      }
    }
    if (changed) {
      store.setSnapshot({ ...current, ...patch });
    }
  };
  const todayKey = () => toDateKey(now()) ?? '';
  const openPanel = () => {
    const seed = args.value !== '' ? args.value : todayKey();
    const [yearText, monthText] = seed.split('-');
    set({ year: Number(yearText), month: Number(monthText) - 1, view: 'days', panelOpen: true });
  };
  const closePanel = () => set({ panelOpen: false });
  const commitAndClose = (value: string) => {
    args.onCommit(value);
    set({ editingText: null, invalid: false, panelOpen: false });
  };
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    update: (next) => {
      args = next;
    },
    input: (text) => set({ editingText: text, invalid: false }),
    commitText: () => {
      const { editingText } = store.getSnapshot();
      if (editingText === null) {
        return;
      }
      const raw = editingText.trim();
      if (raw === '') {
        args.onCommit('');
        set({ editingText: null, invalid: false });
        return;
      }
      const key = parseFilterDateText(raw);
      if (key === null) {
        set({ invalid: true });
        return;
      }
      args.onCommit(key);
      set({ editingText: null, invalid: false });
    },
    openPanel,
    closePanel,
    togglePanel: () => {
      if (store.getSnapshot().panelOpen) {
        closePanel();
      } else {
        openPanel();
      }
    },
    chooseDay: (key) => commitAndClose(key),
    chooseToday: () => commitAndClose(todayKey()),
    clear: () => commitAndClose(''),
    navigate: (direction) => {
      const { view, year, month } = store.getSnapshot();
      if (view === 'days') {
        const next = new Date(year, month + direction, 1);
        set({ year: next.getFullYear(), month: next.getMonth() });
        return;
      }
      set({ year: year + (view === 'months' ? direction : direction * 12) });
    },
    drillUp: () => set({ view: store.getSnapshot().view === 'days' ? 'months' : 'years' }),
    drillDown: () => set({ view: store.getSnapshot().view === 'years' ? 'months' : 'days' }),
    chooseMonth: (monthIndex) => set({ month: monthIndex, view: 'days' }),
    chooseYear: (year) => set({ year, view: 'months' }),
    todayKey,
  };
};