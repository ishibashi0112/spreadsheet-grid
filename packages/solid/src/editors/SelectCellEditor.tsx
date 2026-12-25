// select エディタ(候補の一覧から選ぶ)。React 版の editors/SelectCellEditor.tsx と同じ DOM と class。
//   セルの中は文字の入力欄(フォーカスの置き場 + ハイライト中の名前。スマホのソフトキーボードは inputmode="none" で出さない)、
//   候補の一覧はグリッドの外(既定はグリッドを囲むダイアログの中、無ければ body)へ fixed で置きます(テーマの修飾子とトークンを
//   写す。z-index 1000)。選ぶとすぐ確定する(下書きは無い)ので、フォーカスが外れたときと Escape は取り消しです。
//   - キーの割り当て(上下 / Home / End / PageUp / PageDown / Enter / Tab / Escape / タイプアヘッド)は core logic/selectEditorState
//     の handleSelectEditorKeyDown(React 版は同じ割り当てを展開して持つ)。
//   - IME で確定した文字(日本語の名前など)でも候補を探します(変換が始まるときに表示中の名前を選んで変換の文字に置き換えさせ、
//     確定したらその文字で始まる、無ければ含む候補へ)。変換中でない文字の変更(Backspace など)は受けず、名前のまま。
//   - ハイライトが変わるたびに名前の先頭を見せます(細い列で入力欄が末尾までスクロールしていた)。
//   - Solid 2.0 は signal への書き込みが次のマイクロタスクまで読めないので、イベントの中で続けて読むハイライトと変換中の文字は
//     手元の変数にも持ちます(同じタスクの中で続けて届いたキーが古い値から動かないように)。
//   - 入力欄の value は JSX の式では結ばず、今の値と違うときだけ書きます(React 版の制御された入力欄と同じ。式で結ぶと同じ要素の
//     描き直しのたびに同じ値でも書き直し、IME の変換中にも書いてしまう)。
//   - エディタが外れるときのブラウザの blur では取り消しません(text エディタと同じ。列を固定してペインが変わったときは、新しい
//     ペインで開き直す = React 版と同じ)。
import {
  For,
  Show,
  createEffect,
  createMemo,
  createRenderEffect,
  createSignal,
  createUniqueId,
  onCleanup,
  onSettled,
  untrack,
} from 'solid-js';
import { Portal } from '@solidjs/web';
import type {
  EditorCommitDirection,
  EditorCommitResult,
  EditorEnterMove,
  GridSelectEditorOption,
} from '@ishibashi0112/spreadsheet-grid-core';
import {
  computeSelectPopoverPlacement,
  createTypeaheadState,
  findOptionByComposedText,
  handleSelectEditorKeyDown,
  resolveSelectEditorStart,
  resolveSelectOptionRowHeight,
  typeaheadJump,
  type SelectPopoverPlacement,
  createPointerMoveFilter,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/selectEditorState';
import { withAnchorVisibility } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/editorVisibleBounds';
import { revealOverflowTitle } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/overflowTitle';
import { isImeComposingKeyEvent } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/domGuards';
import type { GridResolvedSlot } from '../model/gridTypes';
import { useGridLocaleText } from '../context/localeText';
import { useGridPortal } from '../context/portal';
import { createPortalTokens } from '../primitives/portalTokens';
import { createTopAlignedInput } from '../primitives/topAlignedInput';
import { px } from '../primitives/style';
import { CellEditorError } from './CellEditorErrorBubble';
import { isCommitToSelectionKey } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/editorKeys';
import { toEditorKeyEvent } from '../primitives/eventKey';
import { usePopupSlots } from '../context/popupSlots';
import { createOptionContent, optionRowClass, optionRowStyle } from './optionRows';
import { valueText } from '@ishibashi0112/spreadsheet-grid-core/internal/utils/valueText';

type SelectCellEditorProps = {
  ariaLabel?: string | undefined;
  options: readonly GridSelectEditorOption[];
  // 編集を始めたときのセルの値(開いたときのハイライトと、候補に無い値の表示に使う)。
  value: unknown;
  // 変更(1.7.0): 選んだ候補を添えます(fillRow)。
  onCommit: (
    value: unknown,
    direction?: EditorCommitDirection,
    option?: GridSelectEditorOption,
  ) => EditorCommitResult | void;
  onCancel: () => void;
  // 追加(1.10.0 / Excel のキー): Ctrl / ⌘ + Enter の一括入力(ハイライトした候補を選択範囲の全部のセルへ)。未指定は Enter と同じ。
  onCommitToSelection?: ((value: unknown) => EditorCommitResult | void) | undefined;
  align?: 'left' | 'center' | 'right' | undefined;
  // 候補の一覧へ付けるテーマ / モーションの修飾子。
  themeClassName?: string | undefined;
  // classNames.popover(候補の一覧)。
  popoverSlot?: GridResolvedSlot | undefined;
  enterMove?: EditorEnterMove | undefined;
  // 印字キー / IME 確定で編集を始めたときの文字列。開いた時点でタイプアヘッドに 1 回使います。
  initialText?: string | undefined;
  cellHeight?: number | undefined;
  alignTop?: boolean | undefined;
  // 編集しているセルの置き場所(ペインの中の座標)。開いたまま並びが変わって動いたら候補の一覧を測り直す(1.3.0 / S8-05)。
  cellTop?: number | undefined;
  cellLeft?: number | undefined;
  // 追加(2.3.0 / ポップアップの差し替え口の 1 回目): 列のキー(renderOption の ctx.columnKey)。
  columnKey?: string | undefined;
};

// 入力欄の名前の先頭を見せます(キャレットを先頭へ置き、横のスクロールを戻す)。文書に入った入力欄だけに使います(R2-01)。
const showTextStart = (element: HTMLInputElement) => {
  element.setSelectionRange(0, 0);
  element.scrollLeft = 0;
};

export function SelectCellEditor(props: SelectCellEditorProps) {
  const texts = useGridLocaleText();
  const portal = useGridPortal();
  const [input, setInput] = createSignal<HTMLInputElement>();
  const [list, setList] = createSignal<HTMLDivElement>();
  createTopAlignedInput(input, () => props.alignTop ?? false, () => props.cellHeight ?? 0);
  // 候補の一覧と候補の id(aria-controls / aria-activedescendant)。
  const listId = createUniqueId();
  // 開いたときのハイライトは候補と値から導く値にし、ハイライトは「書き換えられる memo」(createSignal(() => …)。solid-js の
  //   CHEATSHEET の Writable derived)で持ちます(2.0.0)。候補は編集中の行で引く memo なので、開いた直後の描画ではまだ前の値の
  //   ことがあり(Solid 2.0 の untrack の読み取りは引き直さない)、開いた時点で 1 回だけ読むと候補の無い状態で決まっていた。
  //   導く値なら候補が届いた同じ flush の中で合わせ直る。候補が後から変わったときも開いたときと同じ規則で決め直す。
  const startedAt = Date.now();
  const start = createMemo(() => resolveSelectEditorStart(props.options, props.value, props.initialText, startedAt));
  // タイプアヘッドの控え(打った文字と時刻だけで、候補には依らない)。
  let typeahead = untrack(start).typeahead;
  const [highlight, setHighlight] = createSignal(() => start().highlight);
  // 追加(実アプリの点検 S5-01): ハイライトはポインタが本当に動いたときだけ移す。
  const pointerMoved = createPointerMoveFilter();
  // キーは 1 つのタスクの中で続けて届くことがあり(RV5-1)、signal は次の flush まで前の値なので、書いた値をここにも控えます。
  //   控えは書いた時点の開始の値に結び付け、開始の値が決め直されたら使わない(上の memo が決め直すのと同じ)。
  let written: { start: ReturnType<typeof start>; index: number } | null = null;
  const currentHighlight = (): number => {
    const base = untrack(start);
    return written !== null && written.start === base ? written.index : base.highlight;
  };
  const updateHighlight = (next: number | ((current: number) => number)) => {
    const index = typeof next === 'function' ? next(currentHighlight()) : next;
    written = { start: untrack(start), index };
    setHighlight(index);
  };
  const [placement, setPlacement] = createSignal<SelectPopoverPlacement | null>(null);
  // 候補の行の高さ(表の optionHeight。既定 28px、タッチが主の端末は 44px 以上)。開いたときに 1 回だけ決めます。
  const slots = usePopupSlots();
  const optionHeightProp = untrack(() => slots.optionHeight);
  const optionRowHeight = resolveSelectOptionRowHeight(optionHeightProp);
  const explicitOptionHeight = optionHeightProp !== undefined;
  // 追加(2.3.0 / ポップアップの差し替え口の 1 回目): 候補の行の中身を描く口(箱・役割・ハイライト・高さはグリッドのまま)。
  const renderOptionFn = createMemo(() => slots.renderOption);
  // 入力の検査の NG の文言(出ている間も選び直せる)。
  const [error, setError] = createSignal<string | null>(null);
  // IME の変換中の入力欄の文字(変換中でなければ null = ハイライト中の名前を出す)。
  const [composing, setComposing] = createSignal<string | null>(null);
  let composingNow: string | null = null;
  const updateComposing = (next: string | null) => {
    composingNow = next;
    setComposing(next);
  };

  // 測るのは描き終わった後 / ウィンドウのイベント / 候補の数が変わったときで、どれも追従させない読み取り(untrack)。
  const measure = () => {
    const element = untrack(input);
    if (!element) {
      return;
    }
    setPlacement(
      withAnchorVisibility(
        element,
        computeSelectPopoverPlacement(
          element.getBoundingClientRect(),
          untrack(() => props.options.length),
          window.innerWidth,
          window.innerHeight,
          optionRowHeight,
        ),
      ),
    );
  };
  // 描き終わった後にフォーカスして一覧の位置を測り、ウィンドウの大きさ / スクロール(capture: グリッドの中のスクロールにも)で
  //   測り直します。
  onSettled(() => {
    const element = untrack(input);
    element?.focus();
    if (element && untrack(composing) === null) {
      showTextStart(element);
    }
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  });
  // 候補の数が変わったら(行で決まる候補)フォーカスし直して測り直します(React 版は ref のコールバックを付け直す)。
  //   この effect と下の測り直しは DOM を読んで書き、compute の値は使わないので、apply は引数を取りません(公式の手引き
  //   skills/reactivity-diagnostics の EFFECT_RELAY_TEAR = 測ることの手間。2.0.0 段 3b で包む関数 outsideGraphApply をやめた)。
  let refocusSeen = false;
  createEffect(
    () => props.options.length,
    () => {
      if (refocusSeen) {
        untrack(input)?.focus();
        measure();
      }
      refocusSeen = true;
    },
    { name: 'selectEditorOptionsRefocus' },
  );
  // 開いたまま並びが変わってセルが動いたら(applyState でソートを外す・URL の戻る など)、候補の一覧を測り直してエディタに
  //   付いていかせます(1.3.0 / S8-05。元の位置に残ってエディタに重なっていた。React 版と同じ)。
  let followedOnce = false;
  createEffect(
    // 変わったかは memo が比べます(Solid 2 の effect は compute の値を比べない)。
    createMemo(() => `${props.cellTop ?? 0}:${props.cellLeft ?? 0}`),
    () => {
      if (followedOnce) {
        measure();
      }
      followedOnce = true;
    },
    { name: 'selectEditorFollowCell' },
  );
  // 描く場所は開いている間だけ決めます(ダイアログを後から開いたときも、開いた時点の場所になる)。
  const mount = () => (placement() !== null ? portal.container() : null);

  // ハイライトが変わったら候補を見える範囲へ(jsdom は scrollIntoView が無いので、あれば呼ぶ)。
  createEffect(
    () => [highlight(), list()] as const,
    ([index, element]) => {
      const option = element?.children[index] as HTMLElement | undefined;
      option?.scrollIntoView?.({ block: 'nearest' });
    },
    { name: 'selectEditorScrollHighlight' },
  );

  // rejected はエラーの吹き出しを出して選び直しを続けます。
  // 変更(1.7.0): 選んだ候補を添えます(fillRow)。
  const commitValue = (option: GridSelectEditorOption, direction?: EditorCommitDirection) => {
    const result = props.onCommit(option.value, direction, option);
    if (result && result.status === 'rejected') {
      setError(result.message);
    }
  };
  const commitHighlighted = (direction?: EditorCommitDirection) => {
    const option = props.options[currentHighlight()];
    if (!option) {
      props.onCancel();
      return;
    }
    commitValue(option, direction);
  };

  const handleKeyDown = (event: KeyboardEvent & { currentTarget: HTMLInputElement }) => {
    // IME の変換中の操作は扱いません。変換が始まる前に表示中の名前を選び、変換の文字で置き換えさせます。
    if (isImeComposingKeyEvent(event)) {
      if (composingNow === null) {
        event.currentTarget.select();
      }
      return;
    }
    // 追加(1.10.0 / Excel のキー): Ctrl / ⌘ + Enter はハイライトした候補を選択範囲の全部のセルへ(React 版と同じ)。
    const toSelection = props.onCommitToSelection;
    if (toSelection !== undefined && isCommitToSelectionKey(event)) {
      event.preventDefault();
      const option = props.options[currentHighlight()];
      if (!option) {
        props.onCancel();
        return;
      }
      const result = toSelection(option.value);
      if (result && result.status === 'rejected') {
        setError(result.message);
      }
      return;
    }
    handleSelectEditorKeyDown(toEditorKeyEvent(event), {
      optionCount: props.options.length,
      enterMove: props.enterMove,
      onMove: (next) => {
        updateHighlight(next);
        setError(null);
      },
      onCommit: commitHighlighted,
      onCancel: () => props.onCancel(),
      onTypeahead: (key) => {
        const result = typeaheadJump(typeahead, key, Date.now(), props.options);
        typeahead = result.state;
        if (result.index !== null) {
          updateHighlight(result.index);
          setError(null);
        }
      },
    });
  };

  const highlightedOption = () => props.options[highlight()];
  const shownText = () => highlightedOption()?.label ?? valueText(props.value);
  const initialShownText = untrack(shownText);
  let disposed = false;
  onCleanup(() => {
    disposed = true;
  });

  const view = (
    <>
      <input
        ref={setInput}
        type="text"
        inputmode="none"
        value={initialShownText}
        onInput={(event) => {
          // 変換中だけ文字を受けます(それ以外の変更 = Backspace など は受けず、名前のまま)。
          if (event.isComposing) {
            updateComposing(event.currentTarget.value);
          } else {
            event.currentTarget.value = composingNow ?? untrack(shownText);
          }
        }}
        // 変換の始まりでは入力欄の文字を変えません(変えると変換が止まるブラウザがある)。
        onCompositionStart={(event) => updateComposing(event.currentTarget.value)}
        onCompositionEnd={(event) => {
          updateComposing(null);
          const index = findOptionByComposedText(props.options, event.data);
          typeahead = createTypeaheadState();
          if (index !== null) {
            updateHighlight(index);
            setError(null);
          }
        }}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          if (!disposed) {
            props.onCancel();
          }
        }}
        // 選ぶだけの combobox(WAI-ARIA の select-only combobox)。候補の一覧を aria-controls で指し、ハイライト中の候補を
        //   aria-activedescendant で読ませます。
        role="combobox"
        aria-label={props.ariaLabel}
        aria-expanded={placement() !== null ? 'true' : 'false'}
        aria-controls={placement() !== null ? listId : undefined}
        aria-activedescendant={placement() !== null && highlightedOption() ? `${listId}-${highlight()}` : undefined}
        aria-invalid={error() !== null ? 'true' : undefined}
        class={[
          'ssg-cell-editor-input',
          'ssg-cell-editor-input--select',
          { 'ssg-cell-editor-input--invalid': error() !== null },
        ]}
        style={props.align ? { 'text-align': props.align } : undefined}
      />
      <CellEditorError message={error()} />
      <Show when={mount()}>
        {(container) => (
          <Portal mount={container()}>
            <div
              ref={setList}
              role="listbox"
              id={listId}
              aria-label={props.ariaLabel}
              class={['ssg-select-editor-popover', props.themeClassName, props.popoverSlot?.className]}
              style={{
                ...props.popoverSlot?.style,
                left: px(placement()?.left ?? 0),
                top: px(placement()?.top ?? 0),
                width: px(placement()?.width ?? 0),
                'max-height': px(placement()?.maxHeight ?? 0),
                visibility: placement()?.hidden ? 'hidden' : undefined,
              }}
              // 候補を押したときにセルの中の入力欄の blur(= 取り消し)が先に起きないよう、一覧の中の pointerdown はフォーカスを
              //   動かしません(一覧のスクロールバーの操作でも blur させない)。
              onPointerDown={(event) => event.preventDefault()}
            >
              <Show
                when={props.options.length > 0}
                fallback={<div class="ssg-select-editor-empty">{texts().noOptions}</div>}
              >
                {/* 候補の要素は位置で使い回します(行で決まる候補の関数が新しい配列を返しても作り直さない。React 版の
                    key={`${value}-${index}`} に近い) */}
                <For each={props.options} keyed={false}>
                  {(option, index) => {
                    // renderOption が undefined を返した候補は標準の中身(2.8.0)。
                    const content = createOptionContent(renderOptionFn, () => ({
                      list: 'select',
                      columnKey: props.columnKey ?? '',
                      option: option(),
                      index,
                      active: index === highlight(),
                      selected: option().value === valueText(props.value),
                      match: null,
                    }));
                    const custom = () => content() !== undefined;
                    return (
                      <div
                        id={`${listId}-${index}`}
                        role="option"
                        aria-selected={index === highlight() ? 'true' : 'false'}
                        class={optionRowClass(index === highlight(), custom())}
                        style={optionRowStyle(optionRowHeight, undefined, custom(), explicitOptionHeight)}
                        onClick={() => commitValue(option())}
                        onPointerEnter={(event: PointerEvent & { currentTarget: HTMLDivElement }) =>
                          revealOverflowTitle(event.currentTarget)
                        }
                        onPointerMove={(event: PointerEvent) => {
                          if (pointerMoved(event)) {
                            updateHighlight(index);
                          }
                        }}
                      >
                        <Show when={custom()} fallback={option().label}>
                          {content()}
                        </Show>
                      </div>
                    );
                  }}
                </For>
              </Show>
            </div>
          </Portal>
        )}
      </Show>
    </>
  );
  // 表で決まったトークン(--ssg-*)を候補の一覧へ写します(グリッドの外なので継承で届かない)。一覧の class(テーマの修飾子)を
  //   書く描画の後に測るよう、JSX を作った後に作ります(先に作ると、開いたままテーマを変えたときに古い class のまま測っていた)。
  createPortalTokens(list, () => props.themeClassName, placement);
  // 入力欄の値はハイライト中の名前(変換中はその文字)。今の値と違うときだけ書きます。
  createRenderEffect(
    () => [input(), composing() ?? shownText()] as const,
    ([element, text]) => {
      if (element && element.value !== text) {
        element.value = text;
      }
    },
    { name: 'selectEditorInputText' },
  );
  // 名前の先頭を見せます(細い列で入力欄が末尾までスクロールしていた)。変換中は触りません。入力欄の値を書く描画の後に
  //   動くよう、JSX を作った後に作ります(同じ更新の中では作った順に動く)。
  // 修正(2.0.2 / 総点検 R2-01): 文書に入る前の入力欄(開いた最初の回。テンプレートから写した要素)の選択範囲を触ると、
  //   Chromium がその入力欄の selectionchange を文書に入らないまま待ち続け、閉じた後もグリッドを外した後も入力欄と表が
  //   メモリに残っていました(0.1.0 から)。最初の回は文書に入った後(上の onSettled)の 1 回だけにします。
  createRenderEffect(
    () => [input(), shownText(), composing()] as const,
    ([element, , composingText]) => {
      if (!element || composingText !== null || !element.isConnected) {
        return;
      }
      showTextStart(element);
    },
    { name: 'selectEditorInputScroll' },
  );
  return view;
}