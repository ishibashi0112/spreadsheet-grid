import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { MinRepro } from './min/MinRepro';
import { MinSwitch } from './min/MinSwitch';

const sp = new URLSearchParams(location.search);
createRoot(document.getElementById('root')!).render(
  <StrictMode>{sp.has('min2') ? <MinSwitch /> : sp.has('min') ? <MinRepro /> : <App />}</StrictMode>,
);
