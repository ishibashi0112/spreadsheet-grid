'use client';
import { useState } from 'react';
export function Hello() {
  const [n, setN] = useState(0);
  return <button onClick={() => setN(n + 1)}>clicked {n}</button>;
}
