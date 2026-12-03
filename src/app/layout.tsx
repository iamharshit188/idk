import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: { default: 'Grapotapy', template: '%s · Grapotapy' },
  authors: [{ name: 'Harshit Tiwari', url: 'https://github.com/iamharshit188' }],
  creator: 'Harshit Tiwari and Claude',
  description: 'Type, and a garden grows from your letters. Space cuts the stems, backspace withers them.',
  applicationName: 'Grapotapy',
  openGraph: { title: 'Grapotapy', description: 'A garden grown from typed letters.', type: 'website', images: [{ url: '/api/og?t=grapotapy', width: 1200, height: 630 }] },
  twitter: { card: 'summary_large_image' },
  appleWebApp: { capable: true, title: 'Grapotapy', statusBarStyle: 'black-translucent' }
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#000000' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><link rel="preload" href="/fonts/serif.woff" as="font" type="font/woff" crossOrigin="anonymous" /></head>
      <body>{children}</body>
    </html>
  );
}
