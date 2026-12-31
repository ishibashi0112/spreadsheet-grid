// 追加(2.12.0 / アクセシビリティ): 列メニューの「列の幅…」を選んだ後の、幅を打つ欄です(見出しの右端を引かずに幅を変える)。React 版の
//   view/ColumnWidthBox.tsx と同じ DOM・同じ動きです。変えた値はその場で表に効き、↑↓ と − ＋ は 10px ずつ、Enter と「決定」で
//   閉じます。Escape(開いたときの幅へ戻して閉じる)と Tab の巡回は列メニューのコントローラ。値の決め方は core logic/columnWidthBox。
import { createSignal, untrack } from 'solid-js';
import {
  COLUMN_WIDTH_STEP,
  readFinalColumnWidth,
  readTypedColumnWidth,
  stepColumnWidth,
  type ColumnWidthLimits,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/columnWidthBox';
import { formatLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import type { DEFAULT_COLUMN_MENU_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFeatures';
import { useFeatureLocaleText } from '../context/localeText';

type ColumnWidthBoxProps = {
  title: string;
  label: string;
  width: number;
  limits: ColumnWidthLimits;
  onChange: (width: number) => void;
  onClose: () => void;
};

export function ColumnWidthBox(props: ColumnWidthBoxProps) {
  const texts = useFeatureLocaleText<typeof DEFAULT_COLUMN_MENU_LOCALE_TEXT>();
  // 欄の文字は開いたときの幅から始め、その後は打った文字(自分が変えた幅で書き直さない)。
  const [text, setText] = createSignal(untrack(() => String(Math.round(props.width))));
  const [announcement, setAnnouncement] = createSignal('');
  const current = () => readFinalColumnWidth(text(), props.limits) ?? Math.round(props.width);

  const step = (amount: number): number => {
    const next = stepColumnWidth(current(), amount, props.limits);
    setText(String(next));
    props.onChange(next);
    return next;
  };
  // ボタンで変えたときは欄にフォーカスが無いので、変えた後の幅を読み上げます(欄の ↑↓ は支援技術が欄の値を読む)。
  const stepFromButton = (amount: number) => {
    const width = step(amount);
    setAnnouncement(formatLocaleText(texts().columnWidthChanged, { column: props.title, width }));
  };
  // 何も変えていなければ書きません(書くと、flex の列や自動の幅の列が、今の幅で固まってしまう)。
  const finish = () => {
    const width = current();
    if (width !== Math.round(props.width)) {
      props.onChange(width);
    }
    props.onClose();
  };
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.isComposing) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      finish();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      step(event.key === 'ArrowUp' ? COLUMN_WIDTH_STEP : -COLUMN_WIDTH_STEP);
    }
  };

  return (
    <>
      <div class="ssg-menu-title" aria-hidden="true">
        {props.label}
      </div>
      <div class="ssg-menu-width">
        <button
          type="button"
          class="ssg-filter-btn-secondary"
          aria-label={texts().columnWidthNarrower}
          disabled={current() <= props.limits.min}
          onClick={() => stepFromButton(-COLUMN_WIDTH_STEP)}
        >
          −
        </button>
        <input
          type="text"
          inputmode="numeric"
          role="spinbutton"
          autocomplete="off"
          class="ssg-filter-input"
          aria-label={props.label}
          aria-valuenow={current()}
          aria-valuemin={props.limits.min}
          aria-valuemax={Number.isFinite(props.limits.max) ? props.limits.max : undefined}
          value={text()}
          onInput={(event) => {
            const typed = readTypedColumnWidth(event.currentTarget.value, props.limits);
            setText(event.currentTarget.value);
            if (typed !== null) {
              props.onChange(typed);
            }
          }}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          class="ssg-filter-btn-secondary"
          aria-label={texts().columnWidthWider}
          disabled={current() >= props.limits.max}
          onClick={() => stepFromButton(COLUMN_WIDTH_STEP)}
        >
          ＋
        </button>
        <button type="button" class="ssg-filter-btn-primary" onClick={finish}>
          {texts().columnWidthDone}
        </button>
      </div>
      <div role="status" class="ssg-visually-hidden">
        {announcement()}
      </div>
    </>
  );
}