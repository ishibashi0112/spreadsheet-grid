// 追加(2.12.0 / アクセシビリティ): 列メニューの「列の幅…」を選んだ後の、幅を打つ欄です(見出しの右端を引かずに幅を変える)。
//   メニューの項目の代わりに同じパネルに出します。変えた値はその場で表に効き、↑↓ と − ＋ は 10px ずつ、Enter と「決定」で閉じます。
//   Escape(開いたときの幅へ戻して閉じる)と Tab の巡回は列メニューのコントローラ。値の決め方は core logic/columnWidthBox。
import { useState, type KeyboardEvent } from 'react';
import {
  COLUMN_WIDTH_STEP,
  readFinalColumnWidth,
  readTypedColumnWidth,
  stepColumnWidth,
  type ColumnWidthLimits,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/columnWidthBox';
import { formatLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import type { DEFAULT_COLUMN_MENU_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFeatures';
import { useFeatureLocaleText } from '../hooks/useGridLocaleText';

type ColumnWidthBoxProps = {
  title: string;
  label: string;
  width: number;
  limits: ColumnWidthLimits;
  onChange: (width: number) => void;
  onClose: () => void;
};

export function ColumnWidthBox({ title, label, width, limits, onChange, onClose }: ColumnWidthBoxProps) {
  const texts = useFeatureLocaleText<typeof DEFAULT_COLUMN_MENU_LOCALE_TEXT>();
  const [text, setText] = useState(() => String(Math.round(width)));
  const [announcement, setAnnouncement] = useState('');
  const current = readFinalColumnWidth(text, limits) ?? Math.round(width);

  const step = (amount: number): number => {
    const next = stepColumnWidth(current, amount, limits);
    setText(String(next));
    onChange(next);
    return next;
  };
  // ボタンで変えたときは欄にフォーカスが無いので、変えた後の幅を読み上げます(欄の ↑↓ は支援技術が欄の値を読む)。
  const stepFromButton = (amount: number) => {
    setAnnouncement(formatLocaleText(texts.columnWidthChanged, { column: title, width: step(amount) }));
  };
  // 何も変えていなければ書きません(書くと、flex の列や自動の幅の列が、今の幅で固まってしまう)。
  const finish = () => {
    if (current !== Math.round(width)) {
      onChange(current);
    }
    onClose();
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) {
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
      <div className="ssg-menu-title" aria-hidden="true">
        {label}
      </div>
      <div className="ssg-menu-width">
        <button
          type="button"
          className="ssg-filter-btn-secondary"
          aria-label={texts.columnWidthNarrower}
          disabled={current <= limits.min}
          onClick={() => stepFromButton(-COLUMN_WIDTH_STEP)}
        >
          −
        </button>
        <input
          type="text"
          inputMode="numeric"
          role="spinbutton"
          autoComplete="off"
          className="ssg-filter-input"
          aria-label={label}
          aria-valuenow={current}
          aria-valuemin={limits.min}
          aria-valuemax={Number.isFinite(limits.max) ? limits.max : undefined}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            const typed = readTypedColumnWidth(event.target.value, limits);
            if (typed !== null) {
              onChange(typed);
            }
          }}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          className="ssg-filter-btn-secondary"
          aria-label={texts.columnWidthWider}
          disabled={current >= limits.max}
          onClick={() => stepFromButton(COLUMN_WIDTH_STEP)}
        >
          ＋
        </button>
        <button type="button" className="ssg-filter-btn-primary" onClick={finish}>
          {texts.columnWidthDone}
        </button>
      </div>
      <div role="status" className="ssg-visually-hidden">
        {announcement}
      </div>
    </>
  );
}