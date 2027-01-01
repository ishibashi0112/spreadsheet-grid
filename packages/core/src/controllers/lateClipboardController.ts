// 追加(/lazy のコピーの後読み 2027-01-01): コピー / 貼り付けのコントローラが届くまでの控えです(入口 /lazy だけが使う)。
//   届く前のコピー・切り取り・貼り付けは、押した時点の選択(と貼り付ける文字)を控え、届いたら押した順に行います。
//   行や列がその間に動いて、控えた選択が別の行を指すようになっていたら行いません(別の行へ貼らない)。
import type { CellCoord, GridSelection } from '../model/gridTypes.unbound';
import { shouldIgnoreGridKeydown } from '../logic/domGuards';
import type { ClipboardController, ClipboardControllerArgs, ClipboardScope } from './clipboardController';
import { resolvePasteGuardTarget } from './clipboardSupport';
import { createLateController, type LatePart } from './latePart';
import { isEditingAtEvent, readLiveUiState } from './liveUiState';

// 後から届く部品(両版の features/clipboardPart)。
export type ClipboardPart = {
  createClipboardController: <T extends object>() => ClipboardController<T>;
};

// 選択が指している所(端の行のキーと列のキー)。行・列だけの範囲の、もう片方は見ません。
const identityOf = <T extends object>(args: ClipboardControllerArgs<T>, scope: ClipboardScope): string => {
  const parts: unknown[] = [];
  const addRow = (row: number) => parts.push(args.rowModel.getRowKey(row) ?? null);
  const addColumn = (col: number) => parts.push(args.visibleColumns[col]?.key ?? null);
  const addCell = (cell: CellCoord | null) => {
    if (cell !== null) {
      addRow(cell.row);
      addColumn(cell.col);
    }
  };
  const addSelection = (selection: GridSelection) => {
    if (selection?.type === 'cell') {
      addCell(selection.range.start);
      addCell(selection.range.end);
    } else if (selection?.type === 'row') {
      addRow(selection.startRow);
      addRow(selection.endRow);
    } else if (selection?.type === 'col') {
      addColumn(selection.startCol);
      addColumn(selection.endCol);
    }
  };
  addCell(scope.activeCell);
  addSelection(scope.selection);
  scope.extraSelections?.forEach(addSelection);
  return JSON.stringify(parts);
};

export const createLateClipboardController = <T extends object>(part: LatePart<ClipboardPart>): ClipboardController<T> => {
  const loaded = part.get();
  if (loaded !== undefined) {
    return loaded.createClipboardController<T>();
  }
  type Held = { run: (controller: ClipboardController<T>) => unknown; pastes: boolean };
  let held: Held[] = [];
  let running = false;
  // 届く前にコピーした文字。コピーに続けて貼り付けたときは、貼り付けのイベントの文字(前のクリップボード)ではなくこちらを貼ります。
  let copiedText: string | undefined;
  const forget = () => {
    held = [];
    copiedText = undefined;
  };
  // 控えを順に行います(コピーは書き終わるのを待ってから次へ)。編集中は貼れないので、貼り付けは編集が終わるまで待ちます(update で続ける)。
  const drain = async (controller: ClipboardController<T>) => {
    if (running) {
      return;
    }
    running = true;
    // update の中(描いた直後)から呼ばれるので、表の状態を変えるのはその後にします。
    await null;
    try {
      for (let next = held[0]; next !== undefined; next = held[0]) {
        const args = late.args();
        if (next.pastes && args !== null && isEditingAtEvent(args)) {
          return;
        }
        held.shift();
        await next.run(controller);
      }
    } finally {
      running = false;
    }
  };
  const late = createLateController<ClipboardPart, ClipboardControllerArgs<T>, ClipboardController<T>>(
    part,
    (arrived) => arrived.createClipboardController<T>(),
    (controller) => void drain(controller),
    forget,
  );
  // 今の選択(scope を渡されたらそれ)を控えて、届いたら run を行います。
  const hold = (
    args: ClipboardControllerArgs<T>,
    scope: ClipboardScope | undefined,
    pastes: boolean,
    run: (controller: ClipboardController<T>, scope: ClipboardScope) => unknown,
  ) => {
    // activeCell が無い(行や列の見出しだけを選んだ)ときもそのまま渡します(本物は今の状態と同じに読む)。
    const { selection, activeCell, extraSelections } = readLiveUiState(args);
    const target = scope ?? ({ selection, activeCell, extraSelections } as ClipboardScope);
    const identity = identityOf(args, target);
    held.push({
      pastes,
      run: (controller) => {
        const latest = late.args();
        return latest !== null && identityOf(latest, target) === identity ? run(controller, target) : undefined;
      },
    });
    // 読めなかったら捨てます(後で読み直せたときに、前のコピーや貼り付けを突然行わない)。
    part.load(forget);
  };
  const copy = (method: 'handleCopy' | 'handleCut', scope: ClipboardScope | undefined): Promise<string | undefined> => {
    const controller = late.current();
    const args = late.args();
    if (controller !== null) {
      return controller[method](scope);
    }
    if (args !== null) {
      hold(args, scope, false, async (arrived, target) => {
        copiedText = await arrived[method](target);
      });
    }
    return Promise.resolve(undefined);
  };
  const holdPaste = (text: string, scope: ClipboardScope | undefined): boolean => {
    const args = late.args();
    const afterCopy = held.some((entry) => !entry.pastes);
    if (
      args === null ||
      (text === '' && !afterCopy) ||
      args.readOnly ||
      (!args.onRowsChange && !args.applyServerSideCellEdits) ||
      (scope === undefined && !readLiveUiState(args).activeCell)
    ) {
      return false;
    }
    hold(args, scope, true, (arrived, target) => arrived.pasteText((afterCopy ? copiedText : undefined) ?? text, target));
    return true;
  };
  return {
    update: (args) => {
      late.update(args);
      const controller = late.current();
      if (held.length > 0 && controller !== null) {
        void drain(controller);
      }
    },
    handleCopy: (scope) => copy('handleCopy', scope),
    handleCut: (scope) => copy('handleCut', scope),
    handlePaste: (event) => {
      const controller = late.current();
      const args = late.args();
      if (controller !== null) {
        controller.handlePaste(event);
        return;
      }
      // 受けるかどうかの判定は本物(clipboardController の handlePaste)と同じです。文字はイベントの間しか読めません。
      if (
        args === null ||
        isEditingAtEvent(args) ||
        shouldIgnoreGridKeydown(resolvePasteGuardTarget(event.target ?? null))
      ) {
        return;
      }
      if (args.guardTyping?.() || holdPaste(event.clipboardData?.getData('text/plain') ?? '', undefined)) {
        event.preventDefault();
      }
    },
    pasteText: (text, scope) => {
      const controller = late.current();
      const args = late.args();
      if (controller !== null) {
        return controller.pasteText(text, scope);
      }
      return args !== null && !isEditingAtEvent(args) && holdPaste(text, scope);
    },
    canCopyScope: (scope) => late.current()?.canCopyScope(scope) ?? true,
    dispose: late.dispose,
  };
};