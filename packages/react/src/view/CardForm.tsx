// 追加(2.10.0 / カード表示 view="cards"): カードを押すと開く 1 件の編集画面です(後から読むかたまり。読むのは view/CardFormHost)。
//   見せるもの・下書き・検査・保存は core controllers/cardFormController と logic/cardForm、フォーカス・キー・右へ払って戻るは
//   controllers/cardFormSurface が決めます(Solid 版と共通)。ここは描くだけです。
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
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
import { cx } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cx';
import {
  resolveCardFormLocaleText,
  type CardFormLocaleText,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextCards';
import { formatLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFilters';
import { CustomCellEditor } from '../editors/CustomCellEditor';
import { useIsomorphicLayoutEffect } from '../hooks/useController';
import { useGridLocaleText } from '../hooks/useGridLocaleText';
import { usePopupContainer, usePortalTokens } from '../hooks/usePortalTokens';
import type { GridRowKey } from '../model/gridTypes';
import { CardPicker } from './CardPicker';

export type CardFormProps<T extends object> = {
  initialKey: GridRowKey;
  // コントローラに渡すもの(行モデル・列・検査・書き込み。シェルが作る)。
  args: CardFormControllerArgs<T>;
  // 画面いっぱい('screen')か、表の枠の中('grid')か。
  mode: 'screen' | 'grid';
  themeClassName: string | undefined;
};

export function CardForm<T extends object>({ initialKey, args, mode, themeClassName }: CardFormProps<T>) {
  const gridTexts = useGridLocaleText();
  const texts = resolveCardFormLocaleText(gridTexts);
  const [controller] = useState(() => createCardFormController<T>(initialKey));
  const [surface] = useState(createCardFormSurface);
  const state = useSyncExternalStore(controller.subscribe, controller.getState, controller.getState);
  const view = controller.resolveView(state, args);
  const formRef = useRef<HTMLElement | null>(null);
  const uid = useId();
  const container = usePopupContainer(mode === 'screen');
  usePortalTokens(formRef, mode === 'screen' && view !== null, themeClassName, { origin: false });

  const { asking, customKey } = state;
  const actions = view && resolveCardFormActions(view, asking, texts);
  const submit = () => {
    const move = actions?.main.move;
    if (!actions || !move) {
      return;
    }
    if (actions.main.save) {
      controller.submit(move);
    } else {
      controller.move(move);
    }
  };

  useIsomorphicLayoutEffect(() => {
    controller.connect(surface);
    controller.update(args);
  });
  useIsomorphicLayoutEffect(() => {
    if (formRef.current) {
      surface.attach(formRef.current);
    }
    if (view !== null) {
      controller.drawn(view.openKey);
    }
    surface.update({
      mode,
      panel: view?.panel ?? null,
      canLeave: view === null || view.changedCount === 0,
      onLeft: () => args.setOpenCard(null),
      onBlocked: controller.back,
      onBack: controller.back,
      onSubmit: submit,
    });
  });
  useEffect(
    () => () => {
      controller.dispose();
      surface.dispose();
    },
    [controller, surface],
  );

  if (view === null || actions === null || (mode === 'screen' && container === null)) {
    return null;
  }
  const notice = resolveCardNotice(state.notice, texts);
  const form = (
    <section
      ref={formRef}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      aria-label={formatLocaleText(texts.cardFormLabel, { title: view.title })}
      aria-busy={view.status === 'loading' || undefined}
      className={cx('ssg-card-form', `ssg-card-form--${mode}`, mode === 'screen' && themeClassName)}
      onKeyDown={(event) => {
        surface.handleKeyDown(event.nativeEvent);
        event.stopPropagation();
      }}
    >
      <div className="ssg-card-form-screen" data-ssg-card-screen="">
        <header className="ssg-card-form-header">
          <button type="button" className="ssg-card-form-back" onClick={controller.leave}>
            <BackIcon />
            {texts.cardBack}
          </button>
          {view.position !== null && <span>{formatLocaleText(texts.cardPosition, view.position)}</span>}
        </header>
        <div className="ssg-card-form-fields" data-ssg-card-body="">
          <h2 className="ssg-card-form-title" tabIndex={-1} data-ssg-card-title="">
            {view.title}
          </h2>
          {view.groups.map((group, groupIndex) => (
            <div
              key={groupIndex}
              className="ssg-card-form-group"
              role={group.title === undefined ? undefined : 'group'}
              aria-labelledby={group.title === undefined ? undefined : `${uid}-g${groupIndex}`}
            >
              {group.title !== undefined && (
                <h3 id={`${uid}-g${groupIndex}`} className="ssg-card-form-group-title">
                  {group.title}
                </h3>
              )}
              <div className="ssg-card-form-group-fields">
                {group.fields.map((field) => (
                  <CardField
                    key={field.key}
                    id={`${uid}-${field.colIndex}`}
                    field={field}
                    view={view}
                    controller={controller}
                    texts={texts}
                    customOpen={customKey === field.key}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        {/* 案内は下のボタンのすぐ上に置きます(欄を下まで送っていても見え、押したボタンのそばに理由が出る)。 */}
        <div className="ssg-card-form-notes">
          {view.failed.map(({ rowKey, title, canOpen }, index) => (
            <div key={`${typeof rowKey}:${rowKey}`} className="ssg-card-form-note ssg-card-form-note--error" role="alert">
              <span id={`${uid}-f${index}`}>{formatLocaleText(texts.cardSaveFailed, { title })}</span>
              {canOpen && (
                <button
                  type="button"
                  className="ssg-card-form-note-action"
                  aria-describedby={`${uid}-f${index}`}
                  onClick={() => controller.move({ to: 'row', rowKey })}
                >
                  {texts.cardFailedOpen}
                </button>
              )}
              <button
                type="button"
                className="ssg-card-form-note-action"
                aria-describedby={`${uid}-f${index}`}
                onClick={() => controller.dismissFailed(rowKey)}
              >
                {gridTexts.close}
              </button>
            </div>
          ))}
          {view.canRetryLoad && (
            <div className="ssg-card-form-note ssg-card-form-note--error" role="alert">
              <span>{texts.cardLoadFailed}</span>
              <button type="button" className="ssg-card-form-note-action" onClick={args.retryLoad}>
                {gridTexts.retry}
              </button>
            </div>
          )}
          {view.status === 'filtered' && (
            <p className="ssg-card-form-note" role="status">
              {texts.cardFilteredOut}
            </p>
          )}
          {view.status === 'gone' && (
            <p className="ssg-card-form-note ssg-card-form-note--error" role="alert">
              {texts.cardRowGone}
            </p>
          )}
          {notice !== null && (
            <p className={cx('ssg-card-form-note', notice.error && 'ssg-card-form-note--error')} role={notice.error ? 'alert' : 'status'}>
              {notice.text}
            </p>
          )}
          {view.rowErrors.map((message, index) => (
            <p key={index} className="ssg-card-form-note ssg-card-form-note--error" role="alert">
              {message}
            </p>
          ))}
        </div>
        <footer className="ssg-card-form-footer">
          <button
            type="button"
            className="ssg-card-form-previous"
            disabled={!actions.canGoPrevious}
            onClick={() => controller.move({ to: 'previous' })}
          >
            {texts.cardPrevious}
          </button>
          <button type="button" className="ssg-card-form-main" data-ssg-card-main="" disabled={actions.main.move === null} onClick={submit}>
            {actions.main.label}
          </button>
        </footer>
      </div>
      {view.panel === 'picker' && view.picker !== null && (
        <CardPicker key={view.picker.columnKey} view={view.picker} controller={controller} texts={texts} />
      )}
      {asking !== null && (
        <div className="ssg-card-ask">
          <div
            className="ssg-card-ask-panel"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={`${uid}-ask`}
            tabIndex={-1}
            data-ssg-card-panel="modal"
          >
            <p id={`${uid}-ask`}>{formatLocaleText(texts.cardUnsavedTitle, { count: view.changedCount })}</p>
            {actions.askSave !== null && (
              <button type="button" className="ssg-card-ask-save" data-ssg-card-autofocus="" onClick={() => controller.answer('save')}>
                {actions.askSave}
              </button>
            )}
            <button type="button" className="ssg-card-ask-discard" onClick={() => controller.answer('discard')}>
              {texts.cardDiscard}
            </button>
            <button type="button" className="ssg-card-ask-keep" onClick={() => controller.answer('keep')}>
              {texts.cardKeepEditing}
            </button>
          </div>
        </div>
      )}
    </section>
  );
  return mode === 'screen' ? createPortal(form, container!) : form;
}

const BackIcon = () => (
  <svg className="ssg-card-form-back-icon" viewBox="0 0 12 20" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10 2 2 10l8 8" />
  </svg>
);

const ChevronIcon = () => (
  <svg className="ssg-card-field-chevron" viewBox="0 0 8 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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

function CardField<T extends object>({ id, field, view, controller, texts, customOpen }: CardFieldProps<T>) {
  const { key, kind } = field;
  const message = field.error ?? field.mark;
  const common = {
    id,
    'data-ssg-card-field': key,
    'aria-invalid': field.error !== null || undefined,
    'aria-describedby': message === null ? undefined : `${id}-m`,
  } as const;
  const textProps = {
    ...common,
    value: field.text,
    autoComplete: 'off',
    onBlur: () => controller.blur(key),
  } as const;

  const renderControl = (): ReactNode => {
    switch (kind) {
      case 'readonly':
        return <div className="ssg-card-field-value">{resolveCardFieldDisplay(field, texts)}</div>;
      case 'switch': {
        const editor = field.editor?.type === 'checkbox' ? field.editor : undefined;
        return (
          <input
            {...common}
            type="checkbox"
            role="switch"
            checked={field.checked}
            onChange={(event) =>
              controller.change(key, event.currentTarget.checked ? (editor?.checkedValue ?? true) : (editor?.uncheckedValue ?? false))
            }
          />
        );
      }
      case 'select':
        return (
          <select
            {...common}
            value={field.selectedIndex}
            onChange={(event) => {
              const option = field.options[Number(event.currentTarget.value)];
              if (option) {
                controller.change(key, option.value, option);
              }
            }}
          >
            {field.selectedIndex < 0 && <option value={-1}>{resolveCardFieldDisplay(field, texts)}</option>}
            {field.options.map((option, index) => (
              <option key={index} value={index}>
                {option.label ?? option.value}
              </option>
            ))}
          </select>
        );
      case 'picker':
        return (
          <button {...common} type="button" aria-labelledby={`${id}-l ${id}`} className="ssg-card-field-open" onClick={() => controller.openPicker(key)}>
            <span className="ssg-card-field-value">{resolveCardFieldDisplay(field, texts)}</span>
            <ChevronIcon />
          </button>
        );
      case 'custom':
        return customOpen && field.editor?.type === 'custom' ? (
          <span className="ssg-card-field-custom" data-ssg-card-panel="">
            <CustomCellEditor
              render={field.editor.render}
              context={{
                row: view.draft,
                rowIndex: view.viewIndex,
                sourceRowIndex: view.sourceIndex,
                rowKey: view.rowKey,
                colIndex: field.colIndex,
                column: field.column,
                value: field.value,
                initialText: field.text,
                align: field.column.align,
                commit: (value) => controller.change(key, value),
                cancel: () => controller.openCustom(null),
              }}
            />
          </span>
        ) : (
          <button {...common} type="button" aria-labelledby={`${id}-l ${id}`} className="ssg-card-field-open" onClick={() => controller.openCustom(key)}>
            <span className="ssg-card-field-value">{resolveCardFieldDisplay(field, texts)}</span>
            <ChevronIcon />
          </button>
        );
      case 'multiline':
        return <textarea {...textProps} rows={3} onChange={(event) => controller.input(key, event.currentTarget.value)} />;
      default:
        return (
          <input
            {...textProps}
            type={field.inputType}
            inputMode={field.inputMode}
            step={field.step}
            enterKeyHint="next"
            onChange={(event) => controller.input(key, event.currentTarget.value)}
          />
        );
    }
  };

  return (
    <div
      className={cx(
        'ssg-card-field',
        `ssg-card-field--${kind}`,
        field.changed && 'ssg-card-field--changed',
        field.error !== null && 'ssg-card-field--invalid',
      )}
    >
      <label id={`${id}-l`} htmlFor={kind === 'readonly' ? undefined : id} className="ssg-card-field-label">
        {field.title}
      </label>
      {renderControl()}
      {message !== null && (
        <p id={`${id}-m`} role={field.error === null ? undefined : 'alert'} className="ssg-card-field-message">
          {message}
        </p>
      )}
    </div>
  );
}