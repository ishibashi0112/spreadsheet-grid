import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // 本番のビルドの大きさを測るので、ソースマップは出さない
  productionBrowserSourceMaps: false,
};

export default nextConfig;
