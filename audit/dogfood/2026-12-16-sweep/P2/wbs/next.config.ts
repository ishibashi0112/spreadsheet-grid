import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(process.env.NEXT_DIST ? { distDir: process.env.NEXT_DIST } : {}),
};

export default nextConfig;
