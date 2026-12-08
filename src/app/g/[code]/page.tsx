import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Studio from '@/components/studio/Studio';
import { decodeGarden } from '@/engine/config/codec';

type Props = { params: Promise<{ code: string }> };
/** a malformed percent-escape in the URL is a bad link (404), not a server error */
const decode = (code: string) => { try { return decodeGarden(decodeURIComponent(code)); } catch { return null; } };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params, g = decode(code);
  if (!g) return { title: 'Garden not found' };
  const img = `/api/og?code=${encodeURIComponent(code)}`, title = `"${g.text.slice(0, 60)}"`;
  return { title, description: 'A garden grown from typed letters.', openGraph: { title, images: [{ url: img, width: 1200, height: 630 }] }, twitter: { card: 'summary_large_image', images: [img] }, robots: { index: false } };
}
export default async function Shared({ params }: Props) {
  const { code } = await params, g = decode(code);
  if (!g) notFound();
  return <Studio initial={g} />;
}
