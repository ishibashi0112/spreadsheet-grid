import type * as O from 'old/testing'; import type * as N from 'new/testing'
interface Row { id: number; name: string; at: Date; who: { id: number } }
export function v_installJsdomLayoutStubs(x: typeof N.installJsdomLayoutStubs): typeof O.installJsdomLayoutStubs { return x }
export function i_JsdomLayoutStubOptions(x: O.JsdomLayoutStubOptions): N.JsdomLayoutStubOptions { return x }
export function o_JsdomLayoutStubOptions(x: N.JsdomLayoutStubOptions): O.JsdomLayoutStubOptions { return x }
