// BOM のテンプレート(packages/bom/templates/react)を、写したアプリと同じように並べたページです(t-bom.mjs)。
//   ?s=fan(4 つの製品の見本)/ ?s=loop(親子が輪になっている構成)/ ?s=big(組立を共有する大きな構成。?rows=N で展開した行の目安)。
//   ?s=compare(TF-100 の変更前と変更後)/ ?s=compare-big(大きな構成の中の 1 つの組立と 1 つの製品を直したもの)/ ?s=compare-same(同じものどうし)。
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { readBom, type Bom } from '@ishibashi0112/spreadsheet-grid-bom';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { BomCompare } from '../../../packages/bom/templates/react/BomCompare';
import { BomExplosion } from '../../../packages/bom/templates/react/BomExplosion';
import { BomWhereUsed } from '../../../packages/bom/templates/react/BomWhereUsed';
import type { Part } from '../../../packages/bom/templates/react/part';
import { MASTER_AFTER, MASTER_BEFORE } from '../../../packages/bom/test-data/products';
import { readMaster } from '../../../packages/bom/test-data/read';

const params = new URLSearchParams(location.search);
window.__errors = [];
window.addEventListener('error', (event) => window.__errors.push(event.message));

// 製品 20 個が、部品 40 個の組立を分け合って使う構成。組立の中身は 1 回だけ持つ。
const makeBig = (rows: number, edited = false): Bom<Part> => {
  const perProduct = Math.round(rows / 41);
  const lines: (Part & { parent: string; code: string; qty: number })[] = [];
  for (let product = 0; product < 20; product += 1) {
    for (let index = 0; index < perProduct; index += 1) {
      const unit = (index + product) % 2000;
      lines.push({ parent: `MACHINE-${product}`, code: `U${unit}`, qty: 1 + (index % 3), name: `組立 ${unit}` });
    }
  }
  for (let unit = 0; unit < 2000; unit += 1) {
    for (let part = 0; part < 40; part += 1) {
      lines.push({ parent: `U${unit}`, code: `P${(unit * 7 + part) % 5000}`, qty: 1 + (part % 4), name: `部品 ${(unit * 7 + part) % 5000}`, supply: part % 5 === 0 ? '支給' : '社内' });
    }
  }
  if (edited) {
    lines.filter((line) => line.parent === 'U7')[3].qty += 1; // 分け合って使う組立の中(何か所にも出る)
    lines.push({ parent: 'MACHINE-0', code: 'P-NEW', qty: 1, name: '足した部品' });
  }
  return readBom(lines, { shape: 'parent', parent: 'parent', code: 'code', qty: 'qty' });
};

const scenario = params.get('s') ?? 'fan';
const loopLines = [
  { parent: 'FAN', code: 'HEAD', qty: 1, name: 'ヘッド組立' },
  { parent: 'HEAD', code: 'MOTOR', qty: 2, name: 'モーター組立' },
  { parent: 'MOTOR', code: 'HEAD', qty: 1, name: 'ヘッド組立' },
];
const BOMS: Record<string, { code: string; make: () => Bom<Part> }> = {
  fan: { code: 'TF-100', make: () => readMaster(MASTER_BEFORE) },
  loop: { code: 'FAN', make: () => readBom(loopLines, { shape: 'parent', parent: 'parent', code: 'code', qty: 'qty' }) },
  big: { code: 'MACHINE-0', make: () => makeBig(Number(params.get('rows') ?? 80000)) },
};
const rowCount = Number(params.get('rows') ?? 80000);
const COMPARES: Record<string, { code: string; make: () => [Bom<Part>, Bom<Part>] }> = {
  compare: { code: 'TF-100', make: () => [readMaster(MASTER_BEFORE), readMaster(MASTER_AFTER)] },
  'compare-same': { code: 'TF-100', make: () => [readMaster(MASTER_BEFORE), readMaster(MASTER_BEFORE)] },
  'compare-big': { code: 'MACHINE-0', make: () => [makeBig(rowCount), makeBig(rowCount, true)] },
};
const pair = COMPARES[scenario]?.make();
const bom = pair ? pair[1] : BOMS[scenario].make();

function App() {
  const [screen, setScreen] = useState<{ kind: 'explosion' | 'whereUsed' | 'compare'; code: string }>({
    kind: pair ? 'compare' : 'explosion',
    code: params.get('code') ?? (COMPARES[scenario] ?? BOMS[scenario]).code,
  });
  return (
    <main>
      <p>
        <output id="screen">
          {screen.kind} {screen.code}
        </output>
      </p>
      {screen.kind === 'compare' && pair ? (
        <BomCompare
          before={{ bom: pair[0], code: screen.code, title: '変更前' }}
          after={{ bom: pair[1], code: screen.code, title: '変更後' }}
          onOpenExplosion={(code) => setScreen({ kind: 'explosion', code })}
        />
      ) : screen.kind === 'explosion' ? (
        <BomExplosion key={screen.code} bom={bom} code={screen.code} onOpenWhereUsed={(code) => setScreen({ kind: 'whereUsed', code })} />
      ) : (
        <BomWhereUsed key={screen.code} bom={bom} code={screen.code} onOpenExplosion={(code) => setScreen({ kind: 'explosion', code })} />
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
window.__ready = true;