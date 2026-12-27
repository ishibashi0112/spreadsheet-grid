// BOM のテンプレート(packages/bom/templates/react)を、写したアプリと同じように並べたページです(t-bom.mjs)。
//   ?s=fan(4 つの製品の見本)/ ?s=loop(親子が輪になっている構成)/ ?s=big(組立を共有する大きな構成。?rows=N で展開した行の目安)。
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { readBom, type Bom } from '@ishibashi0112/spreadsheet-grid-bom';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { BomExplosion } from '../../../packages/bom/templates/react/BomExplosion';
import { BomWhereUsed } from '../../../packages/bom/templates/react/BomWhereUsed';
import type { Part } from '../../../packages/bom/templates/react/part';
import { MASTER_BEFORE } from '../../../packages/bom/test-data/products';
import { readMaster } from '../../../packages/bom/test-data/read';

const params = new URLSearchParams(location.search);
window.__errors = [];
window.addEventListener('error', (event) => window.__errors.push(event.message));

// 製品 20 個が、部品 40 個の組立を分け合って使う構成。組立の中身は 1 回だけ持つ。
const makeBig = (rows: number): Bom<Part> => {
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
const bom = BOMS[scenario].make();

function App() {
  const [screen, setScreen] = useState<{ kind: 'explosion' | 'whereUsed'; code: string }>({ kind: 'explosion', code: params.get('code') ?? BOMS[scenario].code });
  return (
    <main>
      <p>
        <output id="screen">
          {screen.kind} {screen.code}
        </output>
      </p>
      {screen.kind === 'explosion' ? (
        <BomExplosion key={screen.code} bom={bom} code={screen.code} onOpenWhereUsed={(code) => setScreen({ kind: 'whereUsed', code })} />
      ) : (
        <BomWhereUsed key={screen.code} bom={bom} code={screen.code} onOpenExplosion={(code) => setScreen({ kind: 'explosion', code })} />
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
window.__ready = true;