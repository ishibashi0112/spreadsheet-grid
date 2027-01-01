// 追加(/lazy の基本の部品の後読み 2027-01-01): 入口 /lazy が後から読む、エディタの画面です。
import { CellEditorLayer } from '../editors/CellEditorLayer';

export type CellEditorPart = { CellEditorLayer: typeof CellEditorLayer };
export const cellEditorPart: CellEditorPart = { CellEditorLayer };