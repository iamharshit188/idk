import { relay } from '@/lib/relay';
export const dynamic = 'force-dynamic';
export function GET() { return Response.json({ ok: true, ...relay.stats() }); }
