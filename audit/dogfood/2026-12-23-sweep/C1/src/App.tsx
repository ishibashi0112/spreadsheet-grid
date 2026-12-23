import { useState } from 'react';
import { Deals } from './Deals';
import { Plan } from './Plan';

export function App() {
  const [tab, setTab] = useState<'deals' | 'plan'>('deals');
  const [dark, setDark] = useState(false);
  return (
    <div>
      <main className="min-h-screen bg-slate-50 p-3 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <header className="mb-2 flex items-center gap-3">
          <h1 className="text-lg font-bold">案件と受注の管理</h1>
          <button type="button" className="underline" onClick={() => setTab('deals')}>案件</button>
          <button type="button" className="underline" onClick={() => setTab('plan')}>工程</button>
          <label className="text-sm"><input type="checkbox" checked={dark} onChange={(e) => { setDark(e.target.checked); document.documentElement.classList.toggle('dark', e.target.checked); }} /> ダーク</label>
          <input className="outside rounded border px-2 text-sm" placeholder="外の入力欄" />
        </header>
        {tab === 'deals' ? <Deals /> : <Plan />}
      </main>
    </div>
  );
}
