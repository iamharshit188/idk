import Link from 'next/link';
export default function NotFound() {
  return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0b0d10', color: '#fff', font: '16px system-ui', textAlign: 'center' }}><div><h1 style={{ fontFamily: 'Georgia, serif', fontSize: 48, margin: 0 }}>Nothing grows here</h1><p style={{ opacity: .7 }}>That garden link is invalid or has been damaged.</p><Link href="/" style={{ color: '#7CFFCB' }}>Plant a new one</Link></div></main>;
}
