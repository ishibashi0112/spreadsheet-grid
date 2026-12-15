// 追加(1.10.0 / Excel のキー): excelShortcuts の指定を、キーごとに効くかの表へ直します(本体。切り取りの判定に使う)。
//   - 何も渡さない(undefined)= 7 つとも効く(変更(2.0.0 / XK-1)。1.x は切り取りだけで、ほかの 6 つ = 下へコピー・右へコピー・
//     一括入力・今日の日付・行を選ぶ・列を選ぶ は書いた表だけだった)。/lite で機能の部品が無い表は切り取りだけ(6 つは部品にある)。
//   - true = 7 つとも。false = 7 つとも効かない(切り取りも止める。1.x の既定と同じ「切り取りだけ」は、6 つを false と書く)。
//   - オブジェクト = 書かなかったキーは効く(false を書いたキーだけ外す)。
//   6 つのキーの中身は機能の部品(engine/excelShortcutCommands。/lite の excelShortcutsFeature)にあり、ここは判定だけです。
import type { GridExcelShortcutsOptions } from '../model/gridTypes.unbound';

export type ExcelShortcutName = keyof GridExcelShortcutsOptions;

export type ResolvedExcelShortcuts = {
  readonly cut: boolean;
  readonly fillDown: boolean;
  readonly fillRight: boolean;
  readonly fillSelection: boolean;
  readonly today: boolean;
  readonly selectRow: boolean;
  readonly selectColumn: boolean;
};

const ALL_ON: ResolvedExcelShortcuts = {
  cut: true,
  fillDown: true,
  fillRight: true,
  fillSelection: true,
  today: true,
  selectRow: true,
  selectColumn: true,
};
const ALL_OFF: ResolvedExcelShortcuts = {
  cut: false,
  fillDown: false,
  fillRight: false,
  fillSelection: false,
  today: false,
  selectRow: false,
  selectColumn: false,
};

export const resolveExcelShortcuts = (
  option: boolean | GridExcelShortcutsOptions | undefined,
): ResolvedExcelShortcuts => {
  if (option === undefined || option === true) {
    return ALL_ON;
  }
  if (option === false || option === null || typeof option !== 'object') {
    return ALL_OFF;
  }
  return {
    cut: option.cut !== false,
    fillDown: option.fillDown !== false,
    fillRight: option.fillRight !== false,
    fillSelection: option.fillSelection !== false,
    today: option.today !== false,
    selectRow: option.selectRow !== false,
    selectColumn: option.selectColumn !== false,
  };
};

// 切り取り以外の 6 つのどれかが効くか(機能の部品が要るか。/lite で部品が無いときの開発時の警告に使う)。
export const usesExcelShortcutCommands = (shortcuts: ResolvedExcelShortcuts): boolean =>
  shortcuts.fillDown ||
  shortcuts.fillRight ||
  shortcuts.fillSelection ||
  shortcuts.today ||
  shortcuts.selectRow ||
  shortcuts.selectColumn;