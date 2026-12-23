import type { NextConfig } from 'next';
const nextConfig: NextConfig = { productionBrowserSourceMaps: false, distDir: process.env.DIST ?? '.next' };
export default nextConfig;
