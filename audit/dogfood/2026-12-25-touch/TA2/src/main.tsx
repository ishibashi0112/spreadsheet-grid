import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './app.css';
import layerCss from '@ishibashi0112/spreadsheet-grid/style.layer.css?inline';
import baseLayerCss from '@ishibashi0112/spreadsheet-grid/style.base.layer.css?inline';
import plainCss from '@ishibashi0112/spreadsheet-grid/style.css?inline';
import strongCss from './unlayered-button.css?inline';
import { App } from './App';

const q = new URLSearchParams(location.search);
const add = (css: string) => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); };
add({ layer: layerCss, base: baseLayerCss, plain: plainCss }[q.get('css') ?? 'layer'] ?? layerCss);
if (q.has('strong')) add(strongCss);
if (q.has('dark')) document.documentElement.classList.add('dark');

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
