import type * as O from 'olds/locales/en'; import type * as N from 'news/locales/en'
interface Row { id: number; name: string; at: Date; who: { id: number } }
export function v_gridAskLocaleTextEn(x: typeof N.gridAskLocaleTextEn): typeof O.gridAskLocaleTextEn { return x }
export function v_localeTextEn(x: typeof N.localeTextEn): typeof O.localeTextEn { return x }
