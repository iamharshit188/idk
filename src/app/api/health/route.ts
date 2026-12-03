import { relay } from '@/lib/live/relay';
export const dynamic = 'force-dynamic';
export function GET() { return Response.json({ ok: true, ...relay.stats() }); }
