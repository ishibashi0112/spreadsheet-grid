// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): 置換の段の知らせの行の文字です(view/GridFindReplace から移した。描いた中身の
//   ctx.replace.message と見えない知らせ = view/findReplaceSlot でも使う)。
import { formatLocaleText, type FeatureLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import type { DEFAULT_FIND_REPLACE_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import type { FindReplaceNotice } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/findReplaceController';

export type FindReplaceTexts = FeatureLocaleText<typeof DEFAULT_FIND_REPLACE_LOCALE_TEXT>;

// 知らせの行の文字(置換の結果 / 今のセルを飛ばした / 範囲が要る)。
export const describeFindReplaceNotice = (notice: FindReplaceNotice, texts: FindReplaceTexts): string => {
  if (notice.kind === 'cellSkipped') {
    // 変更(1.12.0 の実アプリの点検 RC1-06): 理由ごとの文(どれも「変更できない」だと列がロックされていると取り違えやすい)。
    switch (notice.reason) {
      case 'unsupported':
        return texts.findReplaceCellUnsupported;
      case 'notOption':
        return texts.findReplaceCellNotOption;
      case 'invalid':
        return formatLocaleText(texts.findReplaceCellInvalid, { message: notice.message ?? '' });
      case 'unchanged':
        return texts.findReplaceCellUnchanged;
      default:
        return texts.findReplaceCellSkipped;
    }
  }
  if (notice.kind === 'scopeNeedsRange') {
    return texts.findInSelectionNeedsRange;
  }
  if (notice.kind === 'interrupted') {
    return texts.findReplaceInterrupted;
  }
  if (notice.replaced === 0 && notice.skipped === 0) {
    return texts.findReplaceNothing;
  }
  return notice.skipped > 0
    ? formatLocaleText(texts.findReplacedSkipped, { replaced: notice.replaced, skipped: notice.skipped })
    : formatLocaleText(texts.findReplaced, { replaced: notice.replaced });
};