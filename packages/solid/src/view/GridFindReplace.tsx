// 追加(1.12.0 / 検索と置換): 検索バーの置換の段の部品です(機能 features/findReplace。find={{ replace: true }})。React 版の
//   view/GridFindReplace.tsx と同じ DOM と class。
//   - GridFindReplaceToggle: 検索バーの左端の ▸(置換の段を開く / 閉じる)。
//   - GridFindReplaceSection: 置換後の入力欄・置換・すべて置換・「選んだ範囲だけ」・知らせの行。
//   - GridFindScopeOverlay: 「選んだ範囲だけ」の範囲の薄い色(選択の塗りと同じ座標系)。
//   入力欄の値は置換後の文字(ハンドルの replaceNext(text) でも変わる)。今の値と違うときだけ書きます(変換中の文字を消さない。
//   検索の入力欄と同じ)。チェックボックスは状態から決めた値で書き直します(範囲が無くて入れられないときは外れたまま)。
//   追加(2.4.0 / ポップアップの差し替え口の 2 回目): createFindReplaceSlot は renderFindBar へ渡す置換の段の文脈(ctx.replace。
//   項目ごとに読んだときの値)と、描いた中身のときに残す見えない知らせを作ります(React 版の view/findReplaceSlot)。入力欄は今の段と
//   同じ部品(GridFindReplaceInput)。
import { Show, createMemo, createRenderEffect, createSignal, untrack } from 'solid-js';
import type { JSX } from '@solidjs/web';
import type {
  FindReplaceNotice,
  FindReplaceSnapshot,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/findReplaceController';
import { formatLocaleText, type FeatureLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import { isImeComposingKeyEvent } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/domGuards';
import type { DEFAULT_FIND_REPLACE_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { useFeatureLocaleText } from '../context/localeText';
import { createHeldValue } from '../primitives/heldValue';
import { px } from '../primitives/style';
import { sameFields } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/memo';
import type { OverlayRect } from './Overlay';
import type { GridFindReplaceContext } from '../model/gridTypes';
import { FIND_REPLACE_CONTEXT_KEYS } from '../context/popupSlots';
import { createLiveObject } from '../primitives/liveObject';

type FindReplaceTexts = FeatureLocaleText<typeof DEFAULT_FIND_REPLACE_LOCALE_TEXT>;

// 知らせの行の文字(React 版と同じ)。
const describeFindReplaceNotice = (notice: FindReplaceNotice, texts: FindReplaceTexts): string => {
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

export function GridFindReplaceToggle(props: { expanded: boolean; onToggle: () => void }) {
  const texts = useFeatureLocaleText<typeof DEFAULT_FIND_REPLACE_LOCALE_TEXT>();
  return (
    <button
      type="button"
      class="ssg-find-bar-btn ssg-find-bar-toggle"
      aria-expanded={props.expanded ? 'true' : 'false'}
      aria-label={props.expanded ? texts().findReplaceHide : texts().findReplaceShow}
      data-ssg-tooltip={texts().findReplaceToggleHint}
      onClick={() => props.onToggle()}
    >
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="9 6 15 12 9 18" />
      </svg>
    </button>
  );
}

type GridFindReplaceSectionProps = {
  snapshot: FindReplaceSnapshot;
  // 追加(2.0.0 段 3b): 「選んだ範囲だけ」が効いているか(今の範囲はシェルが導く。表の見え方が変わると外れる。React 版と同じ)。
  scopeEnabled: boolean;
  // 今の検索の当たりの数(0 なら置換を止める)。
  matchCount: number;
  onReplacementChange: (text: string) => void;
  onReplace: () => void;
  onReplaceAll: () => void;
  onScopeChange: (enabled: boolean) => void;
  onClose: () => void;
};

type GridFindReplaceInputProps = {
  value: string;
  // Enter で置換するか(置き換え中でない・当たりがある)。
  canReplace: boolean;
  onChange: (text: string) => void;
  onReplace: () => void;
  onClose: () => void;
};

// 置き換える文字の入力欄(今の段と、描いた中身の ctx.replace.input で同じもの)。
function GridFindReplaceInput(props: GridFindReplaceInputProps) {
  const texts = useFeatureLocaleText<typeof DEFAULT_FIND_REPLACE_LOCALE_TEXT>();
  const [input, setInput] = createSignal<HTMLInputElement>();
  const initialReplacement = untrack(() => props.value);
  createRenderEffect(
    () => [input(), props.value] as const,
    ([element, replacement]) => {
      if (element && element.value !== replacement) {
        element.value = replacement;
      }
    },
    { name: 'findReplaceInput' },
  );
  const handleKeyDown = (event: KeyboardEvent) => {
    if (isImeComposingKeyEvent(event)) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (props.canReplace) {
        props.onReplace();
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      props.onClose();
    } else if (event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === 'h') {
      // 置換の入力欄の Ctrl+H はブラウザの履歴を開かせない(検索の入力欄の Ctrl+H と同じく置換の段のまま。React 版と同じ)。
      event.preventDefault();
    }
    event.stopPropagation();
  };
  return (
    <input
      ref={setInput}
      class="ssg-find-bar-input"
      type="text"
      value={initialReplacement}
      placeholder={texts().findReplacePlaceholder}
      aria-label={texts().findReplaceInput}
      onInput={(event) => props.onChange(event.currentTarget.value)}
      onKeyDown={handleKeyDown}
    />
  );
}

export function GridFindReplaceSection(props: GridFindReplaceSectionProps) {
  const texts = useFeatureLocaleText<typeof DEFAULT_FIND_REPLACE_LOCALE_TEXT>();
  const message = () => {
    const snapshot = props.snapshot;
    if (snapshot.running) {
      return texts().findReplacing;
    }
    return snapshot.notice ? describeFindReplaceNotice(snapshot.notice, texts()) : '';
  };
  const disabled = () => props.snapshot.running || props.matchCount === 0;
  return (
    <>
      <div class="ssg-find-bar-row">
        <span class="ssg-find-bar-indent" aria-hidden="true" />
        <GridFindReplaceInput
          value={props.snapshot.replacement}
          canReplace={!props.snapshot.running && props.matchCount > 0}
          onChange={(text) => props.onReplacementChange(text)}
          onReplace={() => props.onReplace()}
          onClose={() => props.onClose()}
        />
        {/* 使えないときは disabled ではなく aria-disabled(押したボタンのフォーカスを body へ落とさない。React 版と同じ)。 */}
        <button
          type="button"
          class="ssg-find-bar-text-btn"
          onClick={() => {
            // 当たりが無いときに押すと「置換するものがありません」を出します(前の知らせを残さない。RC3-13)。
            if (!props.snapshot.running) {
              props.onReplace();
            }
          }}
          aria-disabled={disabled() ? 'true' : undefined}
          data-ssg-tooltip={texts().findReplaceHint}
        >
          {texts().findReplace}
        </button>
        <button
          type="button"
          class="ssg-find-bar-text-btn"
          onClick={() => {
            if (props.snapshot.running) {
              return;
            }
            if (props.matchCount === 0) {
              props.onReplace();
            } else {
              props.onReplaceAll();
            }
          }}
          aria-disabled={disabled() ? 'true' : undefined}
        >
          {texts().findReplaceAll}
        </button>
      </div>
      <div class="ssg-find-bar-options">
        <label class="ssg-find-bar-check">
          <input
            type="checkbox"
            checked={props.scopeEnabled}
            onChange={(event) => {
              const target = event.currentTarget;
              const wanted = target.checked;
              // 状態から決めた値で書き直します(入れられなかったら外れたまま)。
              target.checked = !wanted;
              props.onScopeChange(wanted);
            }}
          />
          {texts().findInSelection}
        </label>
      </div>
      {/* 知らせのたびに文の要素を作り直します(同じ文が続いても読み上げに届く。React 版と同じ)。 */}
      <div class={['ssg-find-bar-message', { 'ssg-find-bar-message--empty': message().length === 0 }]} aria-live="polite">
        <Show when={props.snapshot.noticeId + 1} keyed>
          {(noticeKey) => {
            // 番号は要素を作り直す合図だけに使います。
            void noticeKey;
            return <span>{message()}</span>;
          }}
        </Show>
      </div>
    </>
  );
}

export type FindReplaceSlotArgs = {
  snapshot: () => FindReplaceSnapshot;
  scopeEnabled: () => boolean;
  matchCount: () => number;
  onToggle: () => void;
  onReplacementChange: (text: string) => void;
  onReplace: () => void;
  onReplaceAll: () => void;
  onScopeChange: (enabled: boolean) => void;
  onClose: () => void;
};

// 追加(2.4.0): renderFindBar の ctx.replace と、描いた中身のときに残す見えない知らせ(今の段の知らせの行と同じ読み上げ)。
//   部品の中で呼びます(入力欄と memo を作る)。値は読まずに渡します(memo と JSX の中で読む)。
export function createFindReplaceSlot(args: FindReplaceSlotArgs): { context: GridFindReplaceContext; live: JSX.Element } {
  const texts = useFeatureLocaleText<typeof DEFAULT_FIND_REPLACE_LOCALE_TEXT>();
  const message = createMemo(() => {
    const snapshot = args.snapshot();
    if (snapshot.running) {
      return texts().findReplacing;
    }
    return snapshot.notice ? describeFindReplaceNotice(snapshot.notice, texts()) : '';
  });
  const canReplace = () => !args.snapshot().running && args.matchCount() > 0;
  const input = (
    <GridFindReplaceInput
      value={args.snapshot().replacement}
      canReplace={canReplace()}
      onChange={(text) => args.onReplacementChange(text)}
      onReplace={() => args.onReplace()}
      onClose={() => args.onClose()}
    />
  );
  // 押したときに呼ぶ(今のボタンと同じ: 当たりが無いときの置換は知らせを出す。置き換え中は何もしない)。
  const replace = () => {
    if (!args.snapshot().running) {
      args.onReplace();
    }
  };
  const replaceAll = () => {
    if (args.snapshot().running) {
      return;
    }
    if (args.matchCount() === 0) {
      args.onReplace();
    } else {
      args.onReplaceAll();
    }
  };
  const scopeSet = (enabled: boolean) => args.onScopeChange(enabled);
  // 入れ子のオブジェクト(scope / texts)は中身が変わったときだけ作り直します。打つたびに作ると、描く関数の本体で
  //   `ctx.replace.texts` などを読む書き方が 1 文字ごとに中身を作り直し、置換の入力欄のフォーカスが外れます(2.4.0 の見直し)。
  const scope = createMemo(
    (): GridFindReplaceContext['scope'] => ({ enabled: args.scopeEnabled(), set: scopeSet }),
    { lazy: true, equals: sameFields },
  );
  const slotTexts = createMemo(
    (): GridFindReplaceContext['texts'] => {
      const localeTexts = texts();
      return {
        toggle: args.snapshot().expanded ? localeTexts.findReplaceHide : localeTexts.findReplaceShow,
        toggleHint: localeTexts.findReplaceToggleHint,
        replace: localeTexts.findReplace,
        replaceHint: localeTexts.findReplaceHint,
        replaceAll: localeTexts.findReplaceAll,
        inSelection: localeTexts.findInSelection,
      };
    },
    { lazy: true, equals: sameFields },
  );
  const context = createMemo(
    (): GridFindReplaceContext => {
      const snapshot = args.snapshot();
      const text = message();
      return {
        open: snapshot.expanded,
        toggle: args.onToggle,
        input,
        canReplace: canReplace(),
        running: snapshot.running,
        replace,
        replaceAll,
        scope: scope(),
        message: text.length > 0 ? text : null,
        texts: slotTexts(),
      };
    },
    { lazy: true },
  );
  return {
    context: createLiveObject(FIND_REPLACE_CONTEXT_KEYS, context),
    live: (
      <div class="ssg-visually-hidden" aria-live="polite">
        <Show when={args.snapshot().noticeId + 1} keyed>
          {(noticeKey) => {
            // 番号は要素を作り直す合図だけに使います。
            void noticeKey;
            return <span>{message()}</span>;
          }}
        </Show>
      </div>
    ),
  };
}

export function GridFindScopeOverlay(props: {
  rect: OverlayRect | null;
  headerHeight: number;
  leadingWidth: number;
  baseOffset: number;
}) {
  // 変更(2.0.0 / Solid の流儀 段 3): 矩形は中身が同じなら前のオブジェクトのまま受けます(置き場所は描くたびに新しいオブジェクトで
  //   求まるので、そのまま <Show when> に渡すと条件の memo が毎回変わる = 開発時の UNSTABLE_MEMO_OUTPUT)。
  const rect = createMemo(() => props.rect, { equals: sameFields });
  // 変更(2.0.0 段 4 / B1): 中では最後に出ていた矩形を読みます(primitives/heldValue)。行を props から直接読むようにした後、利用者の
  //   保存(action)の間にスクロールすると、矩形が null になった直後に片付く前の中の描き方が読み直され、<Show> の値の読み取りが
  //   例外になっていた(本番のビルドの lowerShow と同じ形)。
  const shown = createHeldValue(rect);
  return (
    <Show when={rect()}>
      <div
        class="ssg-find-scope-overlay"
        style={{
          position: 'absolute',
          left: px(props.leadingWidth + shown().left),
          top: px(props.headerHeight + shown().top - props.baseOffset),
          width: px(shown().width),
          height: px(shown().height),
        }}
        data-ssg-find-scope=""
      />
    </Show>
  );
}