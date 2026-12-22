// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): renderFindBar へ渡す置換の段の文脈(ctx.replace)と、描いた中身のときに残す
//   見えない知らせ(今の段の知らせの行と同じ aria-live)を作ります(機能 findReplace の部品。描く口があるときだけシェルが呼ぶ)。
//   入力欄は今の段と同じ部品(GridFindReplaceInput)、ボタンの動きも今の段と同じ(当たりが無いときの置換は知らせを出す)。
import type { ReactNode } from 'react';
import type { GridFindReplaceContext } from '../model/gridTypes';
import { GridFindReplaceInput, type GridFindReplaceSectionProps } from './GridFindReplace';
import { describeFindReplaceNotice, type FindReplaceTexts } from './findReplaceNotice';

type FindReplaceSlotArgs = GridFindReplaceSectionProps & {
  onToggle: () => void;
  texts: FindReplaceTexts;
};

export const buildFindReplaceSlot = ({
  snapshot,
  scopeEnabled,
  matchCount,
  onReplacementChange,
  onReplace,
  onReplaceAll,
  onScopeChange,
  onClose,
  onToggle,
  texts,
}: FindReplaceSlotArgs): { context: GridFindReplaceContext; live: ReactNode } => {
  const message = snapshot.running
    ? texts.findReplacing
    : snapshot.notice
      ? describeFindReplaceNotice(snapshot.notice, texts)
      : '';
  const canReplace = !snapshot.running && matchCount > 0;
  return {
    context: {
      open: snapshot.expanded,
      toggle: onToggle,
      input: (
        <GridFindReplaceInput
          value={snapshot.replacement}
          canReplace={canReplace}
          onChange={onReplacementChange}
          onReplace={onReplace}
          onClose={onClose}
        />
      ),
      canReplace,
      running: snapshot.running,
      // 今のボタンと同じ: 当たりが無いときは「置換するものがありません」を出す。置き換え中は何もしない。
      replace: () => {
        if (!snapshot.running) {
          onReplace();
        }
      },
      replaceAll: () => {
        if (snapshot.running) {
          return;
        }
        if (matchCount === 0) {
          onReplace();
        } else {
          onReplaceAll();
        }
      },
      scope: { enabled: scopeEnabled, set: onScopeChange },
      message: message.length > 0 ? message : null,
      texts: {
        toggle: snapshot.expanded ? texts.findReplaceHide : texts.findReplaceShow,
        toggleHint: texts.findReplaceToggleHint,
        replace: texts.findReplace,
        replaceHint: texts.findReplaceHint,
        replaceAll: texts.findReplaceAll,
        inSelection: texts.findInSelection,
      },
    },
    live: (
      <div className="ssg-visually-hidden" aria-live="polite">
        <span key={snapshot.noticeId}>{message}</span>
      </div>
    ),
  };
};