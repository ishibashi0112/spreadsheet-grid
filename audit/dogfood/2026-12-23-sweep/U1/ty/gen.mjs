import ts from 'ts59'; import fs from 'node:fs'
const opts = { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, strict: true, jsx: ts.JsxEmit.ReactJSX, skipLibCheck: true }
const [o, n, entry, out] = process.argv.slice(2)
fs.writeFileSync('_e.ts', `import * as O from '${o}${entry}'; import * as N from '${n}${entry}'; export { O, N }`)
const p = ts.createProgram(['_e.ts'], opts), c = p.getTypeChecker(), sf = p.getSourceFile('_e.ts')
const ex = (i) => { const s = c.getSymbolAtLocation(sf.statements[i].moduleSpecifier); const m = new Map(); for (const e of c.getExportsOfModule(s)) { const a = e.flags & ts.SymbolFlags.Alias ? c.getAliasedSymbol(e) : e; const d = a.declarations?.[0]; const isT = !!(a.flags & (ts.SymbolFlags.Interface | ts.SymbolFlags.TypeAlias | ts.SymbolFlags.Class)); m.set(e.name, { isT, isV: !!(a.flags & ts.SymbolFlags.Value), tp: isT ? (d.typeParameters ?? []).map((t) => [t.name.text, t.constraint?.getText(), t.default?.getText()]) : [] }) } return m }
const A = ex(0), B = ex(1); let s = `import type * as O from '${o}${entry}'; import type * as N from '${n}${entry}'\ninterface Row { id: number; name: string; at: Date; who: { id: number } }\n`
console.log(entry, 'old', A.size, 'new', B.size, 'missing', [...A.keys()].filter((k) => !B.has(k)), 'tpdiff', [...A].filter(([k, v]) => B.has(k) && JSON.stringify(v.tp) !== JSON.stringify(B.get(k).tp)).map(([k, v]) => k + JSON.stringify(v.tp) + '→' + JSON.stringify(B.get(k).tp)))
const arg = ([nm, con]) => nm === 'T' || nm === 'Row' || nm === 'TRow' || con === 'object' ? 'Row' : con === undefined ? 'unknown' : con.startsWith('keyof') ? 'any' : 'any'
for (const [k, v] of A) if (B.has(k)) { if (v.isT) { const a = v.tp.length ? `<${v.tp.map(arg).join(', ')}>` : ''; s += `export function i_${k}(x: O.${k}${a}): N.${k}${a} { return x }\nexport function o_${k}(x: N.${k}${a}): O.${k}${a} { return x }\n` } if (v.isV) s += `export function v_${k}(x: typeof N.${k}): typeof O.${k} { return x }\n` }
fs.writeFileSync(out, s)
