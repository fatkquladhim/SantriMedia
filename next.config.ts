import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Reduce bundle size by tree-shaking icon and date libraries
  experimental: {
    optimizePackageImports: ['lucide-react', 'date-fns'],
  },
  // Remove X-Powered-By header
  poweredByHeader: false,
  // API dipanggil same-origin (lihat src/lib/api.ts); Next yang meneruskan ke
  // backend, jadi satu tunnel cukup untuk front+back dan CORS tidak ikut pusing.
  async rewrites() {
    const backend = process.env.BACKEND_PROXY_URL || 'http://localhost:5000';
    return [{ source: '/api/v1/:path*', destination: `${backend}/api/v1/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        ],
      },
    ];
  },
  // Cloudflare quick tunnel memberi hostname acak *.trycloudflare.com; tanpa ini
  // next dev menolak request lintas origin.
  allowedDevOrigins: ['*.trycloudflare.com'],
};

export default nextConfig;
