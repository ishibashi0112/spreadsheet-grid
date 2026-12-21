// 追加(見た目なしの CSS): style-base.mjs の型宣言です(vitest の styleBase.test.ts から純関数を import するため)。
export declare const STRUCTURE_PROPERTY: RegExp;
export declare const KEPT_MEDIA: RegExp;
export declare const POPUP_SELECTOR: RegExp;
export declare const MARK_SELECTOR: RegExp;
export declare const DETAIL_SELECTOR: RegExp;
export declare const FACE_SELECTORS: ReadonlySet<string>;
export declare const REWRITES: ReadonlyMap<string, Readonly<Record<string, string | true>>>;
export declare const SURFACE_SELECTORS: ReadonlySet<string>;
export declare const SURFACE_PROPERTY: RegExp;
export declare function classifySelector(selector: string): 'popup' | 'mark' | 'detail' | 'surface' | 'face';
export declare function classifyProperty(property: string): 'token' | 'structure' | 'look';
export interface RemovedDeclaration {
  selector: string;
  prop: string;
  value: string;
  /** 値を置き換えて残したときの、残した値(すき間を埋める影の分 / 置き換えた値)。外した宣言では無い。 */
  keptPart?: string;
}
export declare function buildBaseCss(css: string): { css: string; removed: RemovedDeclaration[]; kept: number };