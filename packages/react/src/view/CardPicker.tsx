// 追加(2.10.0 / カード表示 view="cards"): 編集画面の上に重なる、候補を選ぶ画面です(検索・loadOptions・自由な文字・複数選択の列)。
//   絞り込み・取り直し・選んだ印は core controllers/cardFormController の resolvePicker が決めます。候補は見えている分だけ描きます。
import { useRef, useState } from 'react';
import type { CardFormController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/cardFormController';
import type { CardPickerView } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cardForm';
import { resolveCardOptionHeight } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cardView';
import type { CardFormLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextCards';
import { formatLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFilters';
import {
  resolveSelectListWindow,
  splitSelectSearchText,
  toOptionMatch,
  type SelectSearchRange,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/selectSearch';
import { useIsomorphicLayoutEffect } from '../hooks/useController';
import { useGridLocaleText } from '../hooks/useGridLocaleText';
import { usePopupSlots } from '../hooks/usePopupSlots';

type CardPickerProps<T extends object> = {
  view: CardPickerView;
  controller: CardFormController<T>;
  texts: CardFormLocaleText;
};

// 名前の箱は縦に並べる grid なので、1 つの要素で包みます(包まないと、当たった所の前後で行が分かれる)。
const Matched = ({ text, range }: { text: string; range: SelectSearchRange | null }) => (
  <span className="ssg-card-picker-text">
    {splitSelectSearchText(text, range).map((part, index) =>
      part.match ? (
        <mark key={index} className="ssg-select-editor-match">
          {part.text}
        </mark>
      ) : (
        part.text
      ),
    )}
  </span>
);

const CheckIcon = () => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2.6 6.3 4.9 8.6 9.4 3.7" />
  </svg>
);

export function CardPicker<T extends object>({ view, controller, texts }: CardPickerProps<T>) {
  const { retry, noOptions } = useGridLocaleText();
  const slots = usePopupSlots();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [scroll, setScroll] = useState({ top: 0, height: 480 });
  const { results, multiple, columnKey } = view;
  const rowHeight = resolveCardOptionHeight(slots.optionHeight);
  const window_ = resolveSelectListWindow(scroll.top, scroll.height, rowHeight, results.length);

  // 選んでいる候補が見える所から始めます(1 つを選ぶ列だけ。複数は先頭から)。
  useIsomorphicLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) {
      return;
    }
    const at = multiple ? -1 : results.findIndex(({ option }) => view.selected.has(option.value));
    if (at > 0) {
      scroller.scrollTop = Math.max((at + 0.5) * rowHeight - scroller.clientHeight / 2, 0);
    }
    setScroll({ top: scroller.scrollTop, height: scroller.clientHeight || 480 });
    // 開いたときだけ。
  }, []);

  const status =
    view.status === 'loading' ? (
      <p className="ssg-card-picker-status" role="status">
        {texts.cardPickLoading}
      </p>
    ) : view.status === 'error' ? (
      <p className="ssg-card-picker-status ssg-card-picker-status--error" role="alert">
        {view.errorMessage ?? texts.cardPickFailed}
        <button type="button" className="ssg-card-picker-retry" onClick={controller.retryPicker}>
          {retry}
        </button>
      </p>
    ) : results.length === 0 && view.freeText === null ? (
      <p className="ssg-card-picker-status" role="status">
        {view.text === '' ? noOptions : texts.cardPickNoMatch}
      </p>
    ) : null;

  return (
    <div className="ssg-card-picker" role="dialog" aria-modal="true" aria-label={view.title} tabIndex={-1} data-ssg-card-panel="modal">
      <header className="ssg-card-form-header">
        <button type="button" className="ssg-card-form-back" onClick={controller.closePicker}>
          {multiple ? texts.cardPickDone : texts.cardPickBack}
        </button>
        <span className="ssg-card-picker-title">{view.title}</span>
      </header>
      {view.search && (
        <div className="ssg-card-picker-search">
          <input
            type="search"
            value={view.text}
            aria-label={texts.cardPickSearch}
            placeholder={texts.cardPickSearch}
            autoComplete="off"
            enterKeyHint="search"
            data-ssg-card-autofocus=""
            onChange={(event) => controller.searchPicker(event.currentTarget.value, (event.nativeEvent as InputEvent).isComposing === true)}
            onCompositionEnd={(event) => controller.searchPicker(event.currentTarget.value, false)}
          />
        </div>
      )}
      <div
        ref={scrollerRef}
        className="ssg-card-picker-scroller"
        onScroll={(event) => setScroll({ top: event.currentTarget.scrollTop, height: event.currentTarget.clientHeight })}
      >
        {view.freeText !== null && (
          <button type="button" className="ssg-card-picker-free" data-ssg-card-option="" onClick={() => controller.pickFreeText(view.freeText!)}>
            {formatLocaleText(texts.cardPickFreeText, { text: view.freeText })}
          </button>
        )}
        {status}
        {results.length > 0 && (
          <div
            className="ssg-card-picker-list"
            role="listbox"
            aria-label={view.title}
            aria-multiselectable={multiple || undefined}
            aria-busy={view.status === 'loading' || undefined}
            style={{ height: results.length * rowHeight }}
          >
            {results.slice(window_.start, window_.end).map(({ option, labelMatch, descriptionMatch }, offset) => {
              const index = window_.start + offset;
              const selected = view.selected.has(option.value);
              const custom = slots.renderOption?.({
                list: multiple ? 'multiSelect' : 'select',
                columnKey,
                option,
                index,
                active: false,
                selected,
                match: toOptionMatch(labelMatch, descriptionMatch),
              });
              return (
                <div
                  key={`${option.value}-${index}`}
                  role="option"
                  aria-selected={selected}
                  aria-setsize={results.length}
                  aria-posinset={index + 1}
                  tabIndex={offset === 0 ? 0 : -1}
                  className="ssg-card-picker-option"
                  data-ssg-card-option=""
                  style={{ height: rowHeight, transform: `translateY(${index * rowHeight}px)` }}
                  onClick={() => controller.pick(option)}
                >
                  {custom === undefined ? (
                    <span className="ssg-card-picker-label">
                      <Matched text={option.label ?? option.value} range={labelMatch} />
                      {option.description ? (
                        <small>
                          <Matched text={option.description} range={descriptionMatch} />
                        </small>
                      ) : null}
                    </span>
                  ) : (
                    custom
                  )}
                  <span className="ssg-card-picker-check" aria-hidden="true">
                    {selected && <CheckIcon />}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}