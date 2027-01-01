// 追加(/lazy の基本の部品の後読み 2027-01-01): 入口 /lazy が後から読む、コピーと貼り付けのコントローラです。
import type { ClipboardPart } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/lateClipboardController';
import { createClipboardController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/clipboardController';

export const clipboardPart: ClipboardPart = { createClipboardController };