// 追加(2.10.0 / カード表示 view="cards"): 編集画面の上に重なる、候補を選ぶ画面です(検索・loadOptions・自由な文字・複数選択の列。
//   React 版の view/CardPicker.tsx と同じ DOM と class)。絞り込み・取り直し・選んだ印は core controllers/cardFormController の
//   resolvePicker が決めます。候補は見えている分だけ描きます。
import { createEffect, createMemo, createSignal, For, Match, Show, Switch, untrack } from 'solid-js';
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
import { useGridLocaleText } from '../context/localeText';
import { usePopupSlots } from '../context/popupSlots';
import { createOptionContent } from '../editors/optionRows';
import { createInputValue } from '../primitives/inputValue';
import { px } from '../primitives/style';

type CardPickerProps<T extends object> = {
  columnKey: string;
  view: CardPickerView;
  controller: CardFormController<T>;
  texts: CardFormLocaleText;
};

// 名前の箱は縦に並べる grid なので、1 つの要素で包みます(包まないと、当たった所の前後で行が分かれる)。
const Matched = (props: { text: string; range: SelectSearchRange | null }) => (
  <span class="ssg-card-picker-text">
    <For each={splitSelectSearchText(props.text, props.range)} keyed={false}>
      {(part) => (
        <Show when={part().match} fallback={part().text}>
          <mark class="ssg-select-editor-match">{part().text}</mark>
        </Show>
      )}
    </For>
  </span>
);

const CheckIcon = () => (
  <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M2.6 6.3 4.9 8.6 9.4 3.7" />
  </svg>
);

export function CardPicker<T extends object>(props: CardPickerProps<T>) {
  const gridTexts = useGridLocaleText();
  const slots = usePopupSlots();
  const { controller } = props;
  const [scroller, setScroller] = createSignal<HTMLDivElement>();
  const [scroll, setScroll] = createSignal({ top: 0, height: 480 });
  const rowHeight = createMemo(() => resolveCardOptionHeight(slots.optionHeight));
  const count = createMemo(() => props.view.results.length);
  const range = createMemo(() => resolveSelectListWindow(scroll().top, scroll().height, rowHeight(), count()));
  const shown = createMemo(() => {
    const { start, end } = range();
    return props.view.results.slice(start, end).map((result, offset) => ({ ...result, index: start + offset }));
  });
  const freeText = createMemo(() => props.view.freeText);

  // 選んでいる候補が見える所から始めます(1 つを選ぶ列だけ。複数は先頭から)。開いたときだけ。
  createEffect(
    scroller,
    (element) => {
      if (!element) {
        return;
      }
      const { multiple, results, selected } = untrack(() => props.view);
      const at = multiple ? -1 : results.findIndex(({ option }) => selected.has(option.value));
      if (at > 0) {
        element.scrollTop = Math.max((at + 0.5) * untrack(rowHeight) - element.clientHeight / 2, 0);
      }
      setScroll({ top: element.scrollTop, height: element.clientHeight || 480 });
    },
    { name: 'cardPickerStart' },
  );

  return (
    <div class="ssg-card-picker" role="dialog" aria-modal="true" aria-label={props.view.title} tabindex={-1} data-ssg-card-panel="modal">
      <header class="ssg-card-form-header">
        <button type="button" class="ssg-card-form-back" onClick={() => controller.closePicker()}>
          {props.view.multiple ? props.texts.cardPickDone : props.texts.cardPickBack}
        </button>
        <span class="ssg-card-picker-title">{props.view.title}</span>
      </header>
      <Show when={props.view.search}>
        <div class="ssg-card-picker-search">
          <input
            type="search"
            ref={createInputValue<HTMLInputElement>(() => props.view.text)}
            aria-label={props.texts.cardPickSearch}
            placeholder={props.texts.cardPickSearch}
            autocomplete="off"
            enterkeyhint="search"
            data-ssg-card-autofocus=""
            onInput={(event) => controller.searchPicker(event.currentTarget.value, event.isComposing === true)}
            onCompositionEnd={(event) => controller.searchPicker(event.currentTarget.value, false)}
          />
        </div>
      </Show>
      <div
        ref={(element: HTMLDivElement) => {
          setScroller(() => element);
        }}
        class="ssg-card-picker-scroller"
        onScroll={(event) => setScroll({ top: event.currentTarget.scrollTop, height: event.currentTarget.clientHeight })}
      >
        <Show when={freeText() !== null}>
          <button
            type="button"
            class="ssg-card-picker-free"
            data-ssg-card-option=""
            onClick={() => {
              const text = freeText();
              if (text !== null) {
                controller.pickFreeText(text);
              }
            }}
          >
            {formatLocaleText(props.texts.cardPickFreeText, { text: freeText() ?? '' })}
          </button>
        </Show>
        <Switch>
          <Match when={props.view.status === 'loading'}>
            <p class="ssg-card-picker-status" role="status">
              {props.texts.cardPickLoading}
            </p>
          </Match>
          <Match when={props.view.status === 'error'}>
            <p class="ssg-card-picker-status ssg-card-picker-status--error" role="alert">
              {props.view.errorMessage ?? props.texts.cardPickFailed}
              <button type="button" class="ssg-card-picker-retry" onClick={() => controller.retryPicker()}>
                {gridTexts().retry}
              </button>
            </p>
          </Match>
          <Match when={count() === 0 && freeText() === null}>
            <p class="ssg-card-picker-status" role="status">
              {props.view.text === '' ? gridTexts().noOptions : props.texts.cardPickNoMatch}
            </p>
          </Match>
        </Switch>
        <Show when={count() > 0}>
          <div
            class="ssg-card-picker-list"
            role="listbox"
            aria-label={props.view.title}
            aria-multiselectable={props.view.multiple ? 'true' : undefined}
            aria-busy={props.view.status === 'loading' ? 'true' : undefined}
            style={{ height: px(count() * rowHeight()) }}
          >
            <For each={shown()} keyed={(result) => `${result.option.value}-${result.index}`}>
              {(result) => {
                const selected = createMemo(() => props.view.selected.has(result().option.value));
                const custom = createOptionContent(
                  () => slots.renderOption,
                  () => ({
                    list: props.view.multiple ? 'multiSelect' : 'select',
                    columnKey: props.columnKey,
                    option: result().option,
                    index: result().index,
                    active: false,
                    selected: selected(),
                    match: toOptionMatch(result().labelMatch, result().descriptionMatch),
                  }),
                );
                return (
                  <div
                    role="option"
                    aria-selected={selected() ? 'true' : 'false'}
                    aria-setsize={count()}
                    aria-posinset={result().index + 1}
                    tabindex={result().index === range().start ? 0 : -1}
                    class="ssg-card-picker-option"
                    data-ssg-card-option=""
                    style={{ height: px(rowHeight()), transform: `translateY(${result().index * rowHeight()}px)` }}
                    onClick={() => controller.pick(result().option)}
                  >
                    <Show when={custom() === undefined} fallback={custom()}>
                      <span class="ssg-card-picker-label">
                        <Matched text={result().option.label ?? result().option.value} range={result().labelMatch} />
                        <Show when={result().option.description}>
                          {(description) => (
                            <small>
                              <Matched text={description()} range={result().descriptionMatch} />
                            </small>
                          )}
                        </Show>
                      </span>
                    </Show>
                    <span class="ssg-card-picker-check" aria-hidden="true">
                      <Show when={selected()}>
                        <CheckIcon />
                      </Show>
                    </span>
                  </div>
                );
              }}
            </For>
          </div>
        </Show>
      </div>
    </div>
  );
}