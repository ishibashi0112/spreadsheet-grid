// 追加(2.7.1 / 2.7 の総点検 R3-03・R3-04): getExportData が返したデータに、公開の形には出さない控えを結びつけます(AI エージェントの
//   道具だけが使う)。ハンドルはフレームワークや /lazy の包みで写されるので、ハンドルではなく返したデータそのものを鍵にします。
//   - rows: 各行の行オブジェクト。serverSide では、読んだ行がキャッシュから外れると getRow(rowKey) で引けなくなり、列の ai.read を
//     通せないまま元の値を読んでいました。読んだ時点の行を控えて使います。
//   - loadMore: 読み込んでいない行で止まったとき、そこから先を表を動かさずに読み込みます。
//   - revision: serverSide の行の中身か並びが変わるたびに替わる印(2.8.1 / 総点検 V1-12。何回かに分けて読むときに比べる)。
import type { GridExportData } from '../model/gridTypes.unbound';

export type ExportInternals = {
  rows: readonly (object | null)[];
  /** 読み込みが終わる(失敗する)と解決。`false` は、表を動かさずには読めないとき。 */
  loadMore?: (() => Promise<boolean>) | undefined;
  revision?: object | undefined;
};

const internals = /* @__PURE__ */ new WeakMap<GridExportData, ExportInternals>();

export const setExportInternals = (data: GridExportData, value: ExportInternals): void => {
  internals.set(data, value);
};
export const exportInternalsOf = (data: GridExportData): ExportInternals | undefined => internals.get(data);