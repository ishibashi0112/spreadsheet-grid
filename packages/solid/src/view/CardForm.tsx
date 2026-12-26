// 追加(2.10.0 / カード表示 view="cards"): カードを押すと開く 1 件の編集画面です(後から読むかたまり。読むのは view/CardFormHost。
//   React 版の view/CardForm.tsx と同じ DOM と class)。見せるもの・下書き・検査・保存は core controllers/cardFormController と
//   logic/cardForm、フォーカス・キー・右へ払って戻るは controllers/cardFormSurface が決めます。ここは描くだけです。
//   欄は列のキーで対応づけるので、前後の行へ送っても入力欄は作り直さず、値だけを書き換えます。
import { createEffect, createMemo, createSignal, createUniqueId, For, Match, onCleanup, Show, Switch, untrack } from 'solid-js';
import { Portal, type JSX } from '@solidjs/web';
import {
  createCardFormController,
  type CardFormController,
  type CardFormControllerArgs,
  type CardFormScreen,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/cardFormController';
import { createCardFormSurface } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/cardFormSurface';
import {
  resolveCardFieldDisplay,
  resolveCardFormActions,
  resolveCardNotice,
  type CardFormField,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cardForm';
import {
  resolveCardFormLocaleText,
  type CardFormLocaleText,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextCards';
import { formatLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFilters';
import { useGridLocaleText } from '../context/localeText';
import { useGridPortal } from '../context/portal';
import { CustomCellEditor } from '../editors/CustomCellEditor';
import type { CellEditorContext, GridColumnEditor, GridRowKey } from '../model/gridTypes';
import { connectController } from '../primitives/controller';
import { createExternalStoreSignal } from '../primitives/externalStore';
import { createHeldValue } from '../primitives/heldValue';
import { createInputValue, createSettledInputValue } from '../primitives/inputValue';
import { createPortalTokens } from '../primitives/portalTokens';
import { CardPicker } from './CardPicker';

export type CardFormProps<T extends object> = {
  initialKey: GridRowKey;
  // コントローラに渡すもの(行モデル・列・検査・書き込み。シェルが作る)。
  args: CardFormControllerArgs<T>;
  // 画面いっぱい('screen')か、表の枠の中('grid')か。
  mode: 'screen' | 'grid';
  themeClassName: string | undefined;
};

export function CardForm<T extends object>(props: CardFormProps<T>) {
  const gridTexts = useGridLocaleText();
  const texts = createMemo(() => resolveCardFormLocaleText(gridTexts()));
  const controller = createCardFormController<T>(untrack(() => props.initialKey));
  const surface = createCardFormSurface();
  controller.connect(surface);
  const state = createExternalStoreSignal({ subscribe: controller.subscribe, getSnapshot: controller.getState }, 'cardFormState');
  const view = createMemo(() => controller.resolveView(state(), props.args));
  const heldView = createHeldValue(view);
  connectController(controller, () => props.args, 'render', 'cardForm');

  const container = useGridPortal().container();
  const uid = createUniqueId();
  const [form, setForm] = createSignal<HTMLElement>();
  createPortalTokens(
    () => (props.mode === 'screen' ? form() : undefined),
    () => props.themeClassName,
    () => undefined,
    { origin: false },
  );

  const asking = createMemo(() => state().asking);
  const actions = createMemo(() => {
    const current = view();
    return current && resolveCardFormActions(current, asking(), texts());
  });
  const heldActions = createHeldValue(actions);
  const panel = createMemo(() => view()?.panel ?? null);
  const pickerKey = createMemo(() => (panel() === 'picker' ? (view()?.picker?.columnKey ?? null) : null));
  const heldPicker = createHeldValue(createMemo(() => view()?.picker));

  const submit = () => {
    const current = untrack(actions);
    const move = current?.main.move;
    if (!current || !move) {
      return;
    }
    if (current.main.save) {
      controller.submit(move);
    } else {
      controller.move(move);
    }
  };

  // 描き終わるたびに、フォーカス・キー・右へ払う相手を合わせます(状態が変わった回も = 消えたフォーカスを戻す)。
  createEffect(
    () => ({ element: form(), state: state(), view: view(), mode: props.mode, panel: panel(), setOpenCard: props.args.setOpenCard }),
    ({ element, view: current, mode, panel: open, setOpenCard }) => {
      if (element) {
        surface.attach(element);
      }
      if (current !== null) {
        controller.drawn(current.openKey);
      }
      surface.update({
        mode,
        panel: open,
        canLeave: current === null || current.changedCount === 0,
        onLeft: () => setOpenCard(null),
        onBlocked: controller.back,
        onBack: controller.back,
        onSubmit: submit,
      });
    },
    { name: 'cardFormSurface' },
  );
  onCleanup(() => surface.dispose());

  const notice = createHeldValue(createMemo(() => resolveCardNotice(state().notice, texts())));

  const renderForm = (): JSX.Element => (
    <section
      ref={(element: HTMLElement) => {
        setForm(() => element);
      }}
      role="dialog"
      aria-modal="true"
      tabindex={-1}
      aria-label={formatLocaleText(texts().cardFormLabel, { title: heldView().title })}
      aria-busy={heldView().status === 'loading' ? 'true' : undefined}
      class={['ssg-card-form', `ssg-card-form--${props.mode}`, props.mode === 'screen' ? props.themeClassName : undefined]}
      onKeyDown={(event) => {
        surface.handleKeyDown(event);
        event.stopPropagation();
      }}
    >
      <div class="ssg-card-form-screen" data-ssg-card-screen="">
        <header class="ssg-card-form-header">
          <button type="button" class="ssg-card-form-back" onClick={() => controller.leave()}>
            <BackIcon />
            {texts().cardBack}
          </button>
          <Show when={heldView().position}>{(position) => <span>{formatLocaleText(texts().cardPosition, position())}</span>}</Show>
        </header>
        <div class="ssg-card-form-fields" data-ssg-card-body="">
          <h2 class="ssg-card-form-title" tabindex={-1} data-ssg-card-title="">
            {heldView().title}
          </h2>
          <For each={heldView().groups} keyed={false}>
            {(group, groupIndex) => (
              <div
                class="ssg-card-form-group"
                role={group().title === undefined ? undefined : 'group'}
                aria-labelledby={group().title === undefined ? undefined : `${uid}-g${groupIndex}`}
              >
                <Show when={group().title !== undefined}>
                  <h3 id={`${uid}-g${groupIndex}`} class="ssg-card-form-group-title">
                    {group().title}
                  </h3>
                </Show>
                <div class="ssg-card-form-group-fields">
                  <For each={group().fields} keyed={(field) => field.key}>
                    {(field) => (
                      <CardField<T>
                        id={`${uid}-${field().colIndex}`}
                        field={field()}
                        view={heldView()}
                        controller={controller}
                        texts={texts()}
                        customOpen={state().customKey === field().key}
                      />
                    )}
                  </For>
                </div>
              </div>
            )}
          </For>
        </div>
        {/* 案内は下のボタンのすぐ上に置きます(欄を下まで送っていても見え、押したボタンのそばに理由が出る)。 */}
        <div class="ssg-card-form-notes">
          <For each={heldView().failed} keyed={(entry) => entry.rowKey}>
            {(entry, index) => (
              <div class="ssg-card-form-note ssg-card-form-note--error" role="alert">
                <span id={`${uid}-f${index()}`}>{formatLocaleText(texts().cardSaveFailed, { title: entry().title })}</span>
                <Show when={entry().canOpen}>
                  <button
                    type="button"
                    class="ssg-card-form-note-action"
                    aria-describedby={`${uid}-f${index()}`}
                    onClick={() => controller.move({ to: 'row', rowKey: entry().rowKey })}
                  >
                    {texts().cardFailedOpen}
                  </button>
                </Show>
                <button
                  type="button"
                  class="ssg-card-form-note-action"
                  aria-describedby={`${uid}-f${index()}`}
                  onClick={() => controller.dismissFailed(entry().rowKey)}
                >
                  {gridTexts().close}
                </button>
              </div>
            )}
          </For>
          <Show when={heldView().canRetryLoad}>
            <div class="ssg-card-form-note ssg-card-form-note--error" role="alert">
              <span>{texts().cardLoadFailed}</span>
              <button type="button" class="ssg-card-form-note-action" onClick={() => props.args.retryLoad?.()}>
                {gridTexts().retry}
              </button>
            </div>
          </Show>
          <Show when={heldView().status === 'filtered'}>
            <p class="ssg-card-form-note" role="status">
              {texts().cardFilteredOut}
            </p>
          </Show>
          <Show when={heldView().status === 'gone'}>
            <p class="ssg-card-form-note ssg-card-form-note--error" role="alert">
              {texts().cardRowGone}
            </p>
          </Show>
          <Show when={state().notice !== null}>
            <p class={['ssg-card-form-note', { 'ssg-card-form-note--error': notice().error }]} role={notice().error ? 'alert' : 'status'}>
              {notice().text}
            </p>
          </Show>
          <For each={heldView().rowErrors} keyed={false}>
            {(message) => (
              <p class="ssg-card-form-note ssg-card-form-note--error" role="alert">
                {message()}
              </p>
            )}
          </For>
        </div>
        <footer class="ssg-card-form-footer">
          <button
            type="button"
            class="ssg-card-form-previous"
            disabled={!heldActions().canGoPrevious}
            onClick={() => controller.move({ to: 'previous' })}
          >
            {texts().cardPrevious}
          </button>
          <button type="button" class="ssg-card-form-main" data-ssg-card-main="" disabled={heldActions().main.move === null} onClick={submit}>
            {heldActions().main.label}
          </button>
        </footer>
      </div>
      <Show when={pickerKey()} keyed>
        {(columnKey) => <CardPicker<T> columnKey={columnKey} view={heldPicker()} controller={controller} texts={texts()} />}
      </Show>
      <Show when={asking() !== null}>
        <div class="ssg-card-ask">
          <div
            class="ssg-card-ask-panel"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={`${uid}-ask`}
            tabindex={-1}
            data-ssg-card-panel="modal"
          >
            <p id={`${uid}-ask`}>{formatLocaleText(texts().cardUnsavedTitle, { count: heldView().changedCount })}</p>
            <Show when={heldActions().askSave !== null}>
              <button type="button" class="ssg-card-ask-save" data-ssg-card-autofocus="" onClick={() => controller.answer('save')}>
                {heldActions().askSave}
              </button>
            </Show>
            <button type="button" class="ssg-card-ask-discard" onClick={() => controller.answer('discard')}>
              {texts().cardDiscard}
            </button>
            <button type="button" class="ssg-card-ask-keep" onClick={() => controller.answer('keep')}>
              {texts().cardKeepEditing}
            </button>
          </div>
        </div>
      </Show>
    </section>
  );

  return (
    <Show when={view() !== null}>
      <Show when={props.mode === 'screen'} fallback={renderForm()}>
        <Show when={container}>{(mount) => <Portal mount={mount()}>{renderForm()}</Portal>}</Show>
      </Show>
    </Show>
  );
}

const BackIcon = () => (
  <svg class="ssg-card-form-back-icon" viewBox="0 0 12 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M10 2 2 10l8 8" />
  </svg>
);

const ChevronIcon = () => (
  <svg class="ssg-card-field-chevron" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="m1 1 6 6-6 6" />
  </svg>
);

type CardFieldProps<T extends object> = {
  id: string;
  field: CardFormField<T>;
  view: CardFormScreen<T>;
  controller: CardFormController<T>;
  texts: CardFormLocaleText;
  customOpen: boolean;
};

const messageOf = <T extends object>(field: CardFormField<T>): string | null => field.error ?? field.mark;

function CardField<T extends object>(props: CardFieldProps<T>) {
  const kind = createMemo(() => props.field.kind);
  return (
    <div
      class={[
        'ssg-card-field',
        `ssg-card-field--${kind()}`,
        { 'ssg-card-field--changed': props.field.changed, 'ssg-card-field--invalid': props.field.error !== null },
      ]}
    >
      <label id={`${props.id}-l`} for={kind() === 'readonly' ? undefined : props.id} class="ssg-card-field-label">
        {props.field.title}
      </label>
      <Switch fallback={<TextField<T> {...props} />}>
        <Match when={kind() === 'readonly'}>
          <div class="ssg-card-field-value">{resolveCardFieldDisplay(props.field, props.texts)}</div>
        </Match>
        <Match when={kind() === 'switch'}>
          <SwitchField<T> {...props} />
        </Match>
        <Match when={kind() === 'select'}>
          <SelectField<T> {...props} />
        </Match>
        <Match when={kind() === 'picker'}>
          <OpenButton<T> {...props} onOpen={() => props.controller.openPicker(props.field.key)} />
        </Match>
        <Match when={kind() === 'custom'}>
          <Show
            when={props.customOpen && props.field.editor?.type === 'custom'}
            fallback={<OpenButton<T> {...props} onOpen={() => props.controller.openCustom(props.field.key)} />}
          >
            <CustomField<T> {...props} />
          </Show>
        </Match>
        <Match when={kind() === 'multiline'}>
          <MultilineField<T> {...props} />
        </Match>
      </Switch>
      <Show when={messageOf(props.field) !== null}>
        <p id={`${props.id}-m`} role={props.field.error === null ? undefined : 'alert'} class="ssg-card-field-message">
          {messageOf(props.field)}
        </p>
      </Show>
    </div>
  );
}

// 欄の部品に共通の属性。
const describedBy = <T extends object>(props: CardFieldProps<T>) =>
  messageOf(props.field) === null ? undefined : `${props.id}-m`;
const invalid = <T extends object>(props: CardFieldProps<T>) => (props.field.error === null ? undefined : 'true');

// 欄を離れる処理は、画面がフォーカスを移す effect の中でも呼ばれます(Safari はボタンを押してもフォーカスが欄に残るため)。
//   どの欄かは props ではなく離れた要素から読みます(Shadow DOM の中では window.event が空で、Solid がイベントの中の読み取りと見分けられず警告を出す)。
function TextField<T extends object>(props: CardFieldProps<T>) {
  return (
    <input
      id={props.id}
      data-ssg-card-field={props.field.key}
      aria-invalid={invalid(props)}
      aria-describedby={describedBy(props)}
      type={props.field.inputType}
      inputmode={props.field.inputMode}
      step={props.field.step}
      enterkeyhint="next"
      autocomplete="off"
      ref={createSettledInputValue<HTMLInputElement>(() => props.field.text)}
      onInput={(event) => props.controller.input(props.field.key, event.currentTarget.value)}
      onBlur={(event) => props.controller.blur(event.currentTarget.dataset.ssgCardField ?? '')}
    />
  );
}

function MultilineField<T extends object>(props: CardFieldProps<T>) {
  return (
    <textarea
      id={props.id}
      data-ssg-card-field={props.field.key}
      aria-invalid={invalid(props)}
      aria-describedby={describedBy(props)}
      rows={3}
      autocomplete="off"
      ref={createInputValue<HTMLTextAreaElement>(() => props.field.text)}
      onInput={(event) => props.controller.input(props.field.key, event.currentTarget.value)}
      onBlur={(event) => props.controller.blur(event.currentTarget.dataset.ssgCardField ?? '')}
    />
  );
}

function SwitchField<T extends object>(props: CardFieldProps<T>) {
  const editor = () => (props.field.editor?.type === 'checkbox' ? props.field.editor : undefined);
  return (
    <input
      id={props.id}
      data-ssg-card-field={props.field.key}
      aria-invalid={invalid(props)}
      aria-describedby={describedBy(props)}
      type="checkbox"
      role="switch"
      checked={props.field.checked}
      onChange={(event) => {
        const input = event.currentTarget;
        const next = input.checked;
        // 見た目は下書きの値から決めます(書けなかったときに、押した形のまま残さない)。
        input.checked = !next;
        props.controller.change(props.field.key, next ? (editor()?.checkedValue ?? true) : (editor()?.uncheckedValue ?? false));
      }}
    />
  );
}

function SelectField<T extends object>(props: CardFieldProps<T>) {
  return (
    <select
      id={props.id}
      data-ssg-card-field={props.field.key}
      aria-invalid={invalid(props)}
      aria-describedby={describedBy(props)}
      // 候補が替わったときも選び直します(ブラウザは選んでいた候補が消えると先頭を選ぶ)。
      ref={createSettledInputValue<HTMLSelectElement>(
        () => String(props.field.selectedIndex),
        () => props.field.options,
      )}
      onChange={(event) => {
        const option = props.field.options[Number(event.currentTarget.value)];
        if (option) {
          props.controller.change(props.field.key, option.value, option);
        }
      }}
    >
      <Show when={props.field.selectedIndex < 0}>
        <option value={-1}>{resolveCardFieldDisplay(props.field, props.texts)}</option>
      </Show>
      <For each={props.field.options} keyed={false}>
        {(option, index) => <option value={index}>{option().label ?? option().value}</option>}
      </For>
    </select>
  );
}

// 押すと小さな画面(候補・custom エディタ)を開く欄。
function OpenButton<T extends object>(props: CardFieldProps<T> & { onOpen: () => void }) {
  return (
    <button
      id={props.id}
      data-ssg-card-field={props.field.key}
      aria-invalid={invalid(props)}
      aria-describedby={describedBy(props)}
      type="button"
      aria-labelledby={`${props.id}-l ${props.id}`}
      class="ssg-card-field-open"
      onClick={() => props.onOpen()}
    >
      <span class="ssg-card-field-value">{resolveCardFieldDisplay(props.field, props.texts)}</span>
      <ChevronIcon />
    </button>
  );
}

type CustomEditor<T extends object> = Extract<GridColumnEditor<T>, { type: 'custom' }>;

function CustomField<T extends object>(props: CardFieldProps<T>) {
  const { controller } = props;
  const columnKey = untrack(() => props.field.key);
  const render = untrack(() => (props.field.editor as CustomEditor<T>).render);
  // ctx は表のセルのエディタと同じく、読んだときに引く形です。
  const context: CellEditorContext<T> = {
    get row() {
      return props.view.draft;
    },
    get rowIndex() {
      return props.view.viewIndex;
    },
    get sourceRowIndex() {
      return props.view.sourceIndex;
    },
    get rowKey() {
      return props.view.rowKey;
    },
    get colIndex() {
      return props.field.colIndex;
    },
    get column() {
      return props.field.column;
    },
    get value() {
      return props.field.value;
    },
    get initialText() {
      return props.field.text;
    },
    get align() {
      return props.field.column.align;
    },
    commit: (value) => controller.change(columnKey, value),
    cancel: () => controller.openCustom(null),
  };
  return (
    <span class="ssg-card-field-custom" data-ssg-card-panel="">
      <CustomCellEditor<T> render={render} context={context} />
    </span>
  );
}