import type { Metadata, Viewport } from 'next';
import '@fontsource/instrument-sans/latin-400.css';
import '@fontsource/instrument-sans/latin-500.css';
import '@fontsource/fraunces/latin-400.css';
import './globals.css';

/** explicit override, else the Vercel production/preview host, else localhost */
function siteUrl() {
  const e = process.env;
  if (e.NEXT_PUBLIC_SITE_URL) return e.NEXT_PUBLIC_SITE_URL;
  const host = e.VERCEL_PROJECT_PRODUCTION_URL || e.VERCEL_URL;
  return host ? `https://${host}` : 'http://localhost:3000';
}

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: 'Grapotapy', template: '%s · Grapotapy' },
  authors: [{ name: 'Harshit Tiwari', url: 'https://github.com/iamharshit188' }],
  creator: 'Harshit Tiwari and Claude',
  description: 'Type, and a garden grows from your letters. Space cuts the stems, backspace withers them.',
  applicationName: 'Grapotapy',
  openGraph: { title: 'Grapotapy', description: 'A garden grown from typed letters.', type: 'website', images: [{ url: '/api/og?t=grapotapy', width: 1200, height: 630 }] },
  twitter: { card: 'summary_large_image' },
  appleWebApp: { capable: true, title: 'Grapotapy', statusBarStyle: 'black-translucent' }
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#1B201D', colorScheme: 'dark' };

/** the same versioned URL the canvas fetches (fonts-client), so a file that serves both is downloaded once */
const font = (name: string) => `/fonts/${name}.woff?v=${process.env.NEXT_PUBLIC_FONT_V ?? '0'}`;
const face = (family: string, name: string) => `@font-face{font-family:"${family}";src:url(${font(name)}) format("woff");font-display:swap}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><link rel="preload" href={font('serif')} as="fetch" crossOrigin="anonymous" /><style dangerouslySetInnerHTML={{ __html: face('TG Mono', 'mono') + face('TG Serif', 'serif') }} /></head>
      <body>{children}</body>
    </html>
  );
}
