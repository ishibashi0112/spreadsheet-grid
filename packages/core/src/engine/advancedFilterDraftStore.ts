// 追加(1.21.0 / 詳細フィルター): 組み立ての画面の下書きの置き場です(React 版・Solid 版のシェルが 1 つ作り、画面が読み書きする)。
//   ツールパネルを閉じても・タブを替えても下書きは残ります(見本の選択 4 = 「適用」まで表は変えず、下書きは残す)。
//   - draft: 画面で変えた下書き(null = 変えていない = 今の詳細フィルターをそのまま映す)。
//   - resolveBase: 今の詳細フィルターから作った下書き(同じ詳細フィルターの間は同じもの = 行の id が変わらず、フォーカスが外れない)。
//   - focusRequest: openAdvancedFilter() / チップで画面の最初の欄へフォーカスを移す求めの番号(求めるたびに 1 つ増える)。画面は
//     番号が変わったら takeFocusRequest で受けます(受けても知らせない = Solid 版の effect が自分の読む値を書かない。AF5-01)。
//   - draftApplied: 下書きを作ったときの詳細フィルター。表の詳細フィルターがほかの所(チップの ×・applyState・すべてクリア)で
//     変わったら、シェルが syncApplied で下書きを捨てます(1.17.0 の見出しのフィルター欄の打ちかけと同じ)。シェルの effect より
//     前に描くときは、画面が draftApplied と今の詳細フィルターを比べて下書きを読まない。
//   下書きの操作(logic/advancedFilterDraft)は画面(後から読むかたまり)だけが読みます(ここで読むと最初の JS に入るため)。
import type { GridAdvancedFilter } from '../model/gridTypes.unbound';
import type { AdvancedFilterDraft } from '../logic/advancedFilterDraft';

export type AdvancedFilterDraftSnapshot = {
  draft: AdvancedFilterDraft | null;
  draftApplied: GridAdvancedFilter | null;
  focusRequest: number;
};

export type AdvancedFilterDraftStore = {
  getSnapshot: () => AdvancedFilterDraftSnapshot;
  subscribe: (listener: () => void) => () => void;
  // applied は下書きを作ったときの詳細フィルター(null の下書き = 変えていない、のときは省略)。
  setDraft: (draft: AdvancedFilterDraft | null, applied?: GridAdvancedFilter | null) => void;
  // 今の詳細フィルター(シェルが変わるたびに渡す)。下書きの元と違えば下書きを捨てます。
  syncApplied: (applied: GridAdvancedFilter | null) => void;
  requestFocus: () => void;
  // まだ受けていない求めがあれば受けて true(知らせない。描き直した画面・開き直した画面は前の求めを受けない)。
  takeFocusRequest: () => boolean;
  // build は画面が渡す(draftFromAdvancedFilter)。applied が前と同じなら前に作った下書きを返します。
  resolveBase: (applied: GridAdvancedFilter | null, build: () => AdvancedFilterDraft) => AdvancedFilterDraft;
};

export const createAdvancedFilterDraftStore = (): AdvancedFilterDraftStore => {
  let snapshot: AdvancedFilterDraftSnapshot = { draft: null, draftApplied: null, focusRequest: 0 };
  let takenFocusRequest = 0;
  const listeners = new Set<() => void>();
  let base: { applied: GridAdvancedFilter | null; draft: AdvancedFilterDraft } | null = null;
  const emit = (next: AdvancedFilterDraftSnapshot) => {
    snapshot = next;
    for (const listener of [...listeners]) {
      listener();
    }
  };
  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setDraft: (draft, applied = null) => {
      const draftApplied = draft === null ? null : applied;
      if (snapshot.draft !== draft || snapshot.draftApplied !== draftApplied) {
        emit({ ...snapshot, draft, draftApplied });
      }
    },
    syncApplied: (applied) => {
      if (snapshot.draft !== null && snapshot.draftApplied !== applied) {
        emit({ ...snapshot, draft: null, draftApplied: null });
      }
    },
    requestFocus: () => {
      emit({ ...snapshot, focusRequest: snapshot.focusRequest + 1 });
    },
    takeFocusRequest: () => {
      if (takenFocusRequest === snapshot.focusRequest) {
        return false;
      }
      takenFocusRequest = snapshot.focusRequest;
      return true;
    },
    resolveBase: (applied, build) => {
      if (base === null || base.applied !== applied) {
        base = { applied, draft: build() };
      }
      return base.draft;
    },
  };
};