import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
// a short hash of the font files: the client asks for /fonts/x.woff?v=<hash>, which may be cached for a year because the URL changes with the bytes
const FONT_V = (() => { try { const h = createHash('md5'); for (const f of readdirSync('public/fonts').sort()) h.update(f).update(readFileSync('public/fonts/' + f)); return h.digest('hex').slice(0, 10); } catch { return '0'; } })();
/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { NEXT_PUBLIC_FONT_V: FONT_V },
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ['@resvg/resvg-js'],
  outputFileTracingIncludes: { '/api/**': ['./public/fonts/**'], '/g/**': ['./public/fonts/**'] },
  async headers() {
    return [{ source: '/fonts/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] }, { source: '/fonts/:file*', has: [{ type: 'query', key: 'v' }], headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] }, { source: '/(.*)', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' }
    ] }];
  }
};
export default nextConfig;
