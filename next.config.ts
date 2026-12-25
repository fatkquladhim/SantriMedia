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
    const isProd = process.env.NODE_ENV === 'production';
    const scriptSrc = isProd
      ? "script-src 'self' 'unsafe-inline'"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";
    const csp = [
      "default-src 'self'",
      scriptSrc,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://santri-media-bcknd.vercel.app",
      "frame-src 'self' https://drive.google.com https://docs.google.com https://www.youtube-nocookie.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; ');

    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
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
