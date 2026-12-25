import { StrictMode } from 'react'; import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { OrdersPage } from './orders'; import { ItemsPage } from './items'; import { LazyPage } from './lazy'; import { SharedPage } from './shared';
export const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } }); (window as any).qc = qc;
const App = () => <><nav style={{ display: 'flex', gap: 12 }}><Link to="/orders">受注</Link><Link to="/items">明細</Link><Link to="/shared">共有</Link><Link to="/blank">空</Link></nav>
  <Routes><Route path="/orders" element={<OrdersPage />} /><Route path="/items" element={<ItemsPage />} /><Route path="/lazy" element={<LazyPage />} /><Route path="/shared" element={<SharedPage />} /><Route path="*" element={<p>空のページ</p>} /></Routes></>;
const strict = !new URLSearchParams(location.search).has('nostrict');
const tree = <BrowserRouter><QueryClientProvider client={qc}><App /></QueryClientProvider></BrowserRouter>;
createRoot(document.getElementById('root')!, { onUncaughtError: (e) => { (window as any).fatal = String((e as any)?.stack ?? e); console.error('FATAL', e); } }).render(strict ? <StrictMode>{tree}</StrictMode> : tree);