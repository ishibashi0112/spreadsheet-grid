import { makeSales } from '@/lib/data';
import { SalesReport, type ReportConfig } from './SalesReport';

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const config: ReportConfig = params.cfg === 'b' ? 'b' : params.cfg === 'c' ? 'c' : params.cfg === 'd' ? 'd' : 'a';
  const webmcp = params.webmcp === '1';
  return (
    <div>
      <h1 style={{ fontSize: 20 }}>売上レポート(設定 {config})</h1>
      <SalesReport initialRows={makeSales(3000)} config={config} webmcp={webmcp} />
    </div>
  );
}