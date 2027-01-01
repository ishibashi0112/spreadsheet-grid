'use client';

import { useMemo, useState } from 'react';
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid';
import './elements.css';
import type { SampleProps } from '../types';

const SYMBOL = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');
const NAME = '水素 ヘリウム リチウム ベリリウム ホウ素 炭素 窒素 酸素 フッ素 ネオン ナトリウム マグネシウム アルミニウム ケイ素 リン 硫黄 塩素 アルゴン カリウム カルシウム スカンジウム チタン バナジウム クロム マンガン 鉄 コバルト ニッケル 銅 亜鉛 ガリウム ゲルマニウム ヒ素 セレン 臭素 クリプトン ルビジウム ストロンチウム イットリウム ジルコニウム ニオブ モリブデン テクネチウム ルテニウム ロジウム パラジウム 銀 カドミウム インジウム スズ アンチモン テルル ヨウ素 キセノン セシウム バリウム ランタン セリウム プラセオジム ネオジム プロメチウム サマリウム ユウロピウム ガドリニウム テルビウム ジスプロシウム ホルミウム エルビウム ツリウム イッテルビウム ルテチウム ハフニウム タンタル タングステン レニウム オスミウム イリジウム 白金 金 水銀 タリウム 鉛 ビスマス ポロニウム アスタチン ラドン フランシウム ラジウム アクチニウム トリウム プロトアクチニウム ウラン ネプツニウム プルトニウム アメリシウム キュリウム バークリウム カリホルニウム アインスタイニウム フェルミウム メンデレビウム ノーベリウム ローレンシウム ラザホージウム ドブニウム シーボーギウム ボーリウム ハッシウム マイトネリウム ダームスタチウム レントゲニウム コペルニシウム ニホニウム フレロビウム モスコビウム リバモリウム テネシン オガネソン'.split(' ');
type Line = { id: number } & Record<`g${number}`, number | null>;
const ROWS: Line[] = Array.from({ length: 9 }, (_, id) => ({ id, ...Object.fromEntries(Array.from({ length: 18 }, (_, g) => [`g${g + 1}`, null])) }) as Line);
const put = (r: number, g: number, n: number) => { ROWS[r]![`g${g}`] = n; };
put(0, 1, 1); put(0, 18, 2);
[[1, 3], [2, 11]].forEach(([r, n]) => { put(r!, 1, n!); put(r!, 2, n! + 1); for (let i = 0; i < 6; i++) put(r!, 13 + i, n! + 2 + i); });
[[3, 19], [4, 37]].forEach(([r, n]) => { for (let i = 0; i < 18; i++) put(r!, i + 1, n! + i); });
[[5, 55, 7], [6, 87, 8]].forEach(([r, n, f]) => { put(r!, 1, n!); put(r!, 2, n! + 1); for (let i = 0; i < 16; i++) { if (i < 15) put(f!, i + 3, n! + 2 + i); if (i) put(r!, i + 3, n! + 16 + i); } });
const NAME_EN = 'Hydrogen Helium Lithium Beryllium Boron Carbon Nitrogen Oxygen Fluorine Neon Sodium Magnesium Aluminium Silicon Phosphorus Sulfur Chlorine Argon Potassium Calcium Scandium Titanium Vanadium Chromium Manganese Iron Cobalt Nickel Copper Zinc Gallium Germanium Arsenic Selenium Bromine Krypton Rubidium Strontium Yttrium Zirconium Niobium Molybdenum Technetium Ruthenium Rhodium Palladium Silver Cadmium Indium Tin Antimony Tellurium Iodine Xenon Caesium Barium Lanthanum Cerium Praseodymium Neodymium Promethium Samarium Europium Gadolinium Terbium Dysprosium Holmium Erbium Thulium Ytterbium Lutetium Hafnium Tantalum Tungsten Rhenium Osmium Iridium Platinum Gold Mercury Thallium Lead Bismuth Polonium Astatine Radon Francium Radium Actinium Thorium Protactinium Uranium Neptunium Plutonium Americium Curium Berkelium Californium Einsteinium Fermium Mendelevium Nobelium Lawrencium Rutherfordium Dubnium Seaborgium Bohrium Hassium Meitnerium Darmstadtium Roentgenium Copernicium Nihonium Flerovium Moscovium Livermorium Tennessine Oganesson'.split(' ');
const KIND_EN = ['Hydrogen and nonmetals', 'Alkali metals', 'Alkaline earth metals', 'Transition metals', 'Other metals', 'Metalloids', 'Halogens', 'Noble gases', 'Lanthanides', 'Actinides'];
const KIND = ['水素と非金属', 'アルカリ金属', 'アルカリ土類金属', '遷移元素', 'ほかの金属', '半金属', 'ハロゲン', '貴ガス', 'ランタノイド', 'アクチノイド'];
const has = (n: number, list: number[]) => list.includes(n);
const kind = (n: number) => has(n, [1, 6, 7, 8, 15, 16, 34]) ? 0 : has(n, [3, 11, 19, 37, 55, 87]) ? 1 : has(n, [4, 12, 20, 38, 56, 88]) ? 2 : n >= 57 && n <= 71 ? 8 : n >= 89 && n <= 103 ? 9
  : has(n, [2, 10, 18, 36, 54, 86, 118]) ? 7 : has(n, [9, 17, 35, 53, 85, 117]) ? 6 : has(n, [5, 14, 32, 33, 51, 52]) ? 5 : (n >= 21 && n <= 30) || (n >= 39 && n <= 48) || (n >= 72 && n <= 80) || (n >= 104 && n <= 112) ? 3 : 4;

export default function Elements({ bare, lang }: SampleProps) {
  const names = lang === 'en' ? NAME_EN : NAME, kinds = lang === 'en' ? KIND_EN : KIND;
  const [at, setAt] = useState(79);
  const [only, setOnly] = useState<number | null>(null);
  const columns = useMemo<GridColumn<Line>[]>(() => Array.from({ length: 18 }, (_, i): GridColumn<Line> => ({
    key: `g${i + 1}`, title: `${i + 1}`, width: bare ? 80 : 64, flex: bare ? undefined : 1, minWidth: bare ? 80 : 52, align: 'center',
    valueFormatter: ({ value }) => (value ? SYMBOL[Number(value) - 1]! : ''),
    renderCell: bare ? undefined : ({ value }) => {
      if (!value) return null;
      const n = Number(value), k = kind(n);
      return <span className={`el k${k}`} data-dim={(only !== null && only !== k) || undefined} data-at={n === at || undefined} aria-label={`${n} ${names[n - 1]}`}><small>{n}</small><b>{SYMBOL[n - 1]}</b></span>;
    },
  })), [bare, names, only, at]);
  const k = kind(at);
  return (
    <div className={bare ? undefined : 'periodic'}>
      <SpreadsheetGrid className={bare ? undefined : 'elements'} rows={ROWS} columns={columns} rowKeyGetter={(r) => r.id} readOnly enableRangeSelection={bare}
        height={bare ? 400 : 14 + 9 * 66} rowHeight={bare ? undefined : 66} getRowHeight={bare ? undefined : (r) => (r.id === 7 ? 80 : 66)} headerHeight={bare ? undefined : 0} rowHeaderWidth={bare ? undefined : 0}
        showTopBar={bare} showBottomBar={bare} enableColumnMenu={bare} enableRowHover={bare}
        onActiveCellChange={(c) => { if (c?.value) setAt(Number(c.value)); }} />
      {!bare && <>
        <div className="big" aria-live="polite"><span key={at} className={`el k${k}`}><small>{at}</small><b>{SYMBOL[at - 1]}</b></span><p><b>{names[at - 1]}</b>{kinds[k]}</p></div>
        <div className="kinds">{kinds.map((t, i) => <button type="button" key={t} aria-pressed={only === i} onClick={() => setOnly(only === i ? null : i)}><i className={`k${i}`} />{t}</button>)}</div>
      </>}
    </div>
  );
}