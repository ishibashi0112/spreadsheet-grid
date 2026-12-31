// 追加(2.12.0 / アクセシビリティ): 絞り込みと並べ替えの結果を読み上げの利用者に伝えます(WCAG 4.1.3。React 版・Solid 版で共有)。
//   画面では上下のバーの件数と並び替えの文字が変わりますが、フォーカスは条件の欄やセルにあるので、変わったことが伝わりませんでした。
//   - 絞り込み: 結果の行の数。打っている間に何度も読まないように、最後の変化から少し待ち、行を数え終わってから 1 回だけ読みます。
//   - 並べ替え: バーと同じ文(「並び替え: 単価 昇順」)。ツールパネルの中で変えている間は、欄そのものが読まれるので出しません。
//   - 最初の状態と、列幅などのほかの変化では読みません。
import { formatLocaleText } from '../logic/localeText';
import type { GridFilterState, GridLocaleText, GridSortState } from '../model/gridTypes.unbound';
import { isSameFilterState, isSameSortState } from '../logic/gridState';
import { getDeepActiveElement } from '../utils/shadowDom';
import { announce } from './liveAnnouncer';

// 最後の変化からここまで静かなら読む(文字を打つ間隔より長く)。
const SETTLE_MS = 700;
// 行がそろうのを待つ回数の上限(約 30 秒。アプリが行を入れ直さないときに待ち続けない)。
const MAX_WAITS = 42;

export type ViewChangeAnnouncerArgs = {
  getRoot: () => HTMLElement | null;
  filters: GridFilterState;
  sort: GridSortState;
  // 行を数えている途中か(大きな表の時間分割の検索・loading)。
  busy: boolean;
  // manualFiltering の表の行(条件の後にアプリが入れ直すまで待つ。ほかの表は undefined)。
  manualRows: unknown;
  getRowCounts: () => { shown: number; total: number; loading?: boolean };
  getSortText: () => string;
  texts: Pick<GridLocaleText, 'rowsShown' | 'rowsFiltered'>;
};

export type ViewChangeAnnouncer = {
  update: (args: ViewChangeAnnouncerArgs) => void;
  dispose: () => void;
};

export const createViewChangeAnnouncer = (): ViewChangeAnnouncer => {
  let args: ViewChangeAnnouncerArgs | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let filtersChanged = false;
  let sortChanged = false;
  let staleRows: unknown;
  let waits = 0;

  const fire = () => {
    timer = undefined;
    const current = args;
    if (current === null) {
      return;
    }
    let counts = filtersChanged ? current.getRowCounts() : null;
    const loading = counts !== null && (current.busy || counts.loading === true);
    if (loading || (counts !== null && staleRows !== undefined && staleRows === current.manualRows)) {
      waits += 1;
      if (waits <= MAX_WAITS) {
        timer = setTimeout(fire, SETTLE_MS);
        return;
      }
      // 待ち切ったとき。読み込みが終わっていなければ件数は読まない(古い件数)。manualFiltering の親が同じ rows を返し続けた
      //   (結果が同じだった)なら、今の件数を読む。どちらも印は下で外す(次の並べ替えの知らせまで止めない)。
      if (loading) {
        counts = null;
      }
    }
    const parts: string[] = [];
    if (sortChanged && getDeepActiveElement()?.closest('.ssg-toolpanel') == null) {
      parts.push(current.getSortText());
    }
    if (counts !== null) {
      parts.push(
        formatLocaleText(counts.shown === counts.total ? current.texts.rowsShown : current.texts.rowsFiltered, {
          rows: counts.shown,
          total: counts.total,
        }),
      );
    }
    filtersChanged = false;
    sortChanged = false;
    staleRows = undefined;
    if (parts.length > 0) {
      announce(current.getRoot(), parts.join(' / '));
    }
  };

  return {
    update: (next) => {
      const prev = args;
      args = next;
      if (prev === null) {
        return;
      }
      const filtered = prev.filters !== next.filters && !isSameFilterState(prev.filters, next.filters);
      const sorted = prev.sort !== next.sort && !isSameSortState(prev.sort, next.sort);
      if (!filtered && !sorted) {
        return;
      }
      if (filtered) {
        filtersChanged = true;
        staleRows = prev.manualRows;
      }
      sortChanged = sortChanged || sorted;
      waits = 0;
      clearTimeout(timer);
      timer = setTimeout(fire, SETTLE_MS);
    },
    dispose: () => {
      clearTimeout(timer);
      timer = undefined;
      args = null;
      filtersChanged = false;
      sortChanged = false;
    },
  };
};