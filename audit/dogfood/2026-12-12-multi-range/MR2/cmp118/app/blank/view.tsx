'use client';

import { useState } from 'react';

export function BlankView() {
  const [n, setN] = useState(0);
  return (
    <main className="p-4">
      <button type="button" onClick={() => setN(n + 1)}>
        {n}
      </button>
      <div role="gridcell">baseline</div>
    </main>
  );
}
