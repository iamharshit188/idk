import { renderGardenSvg } from '@/engine/garden/svg';
import { serverFonts } from '@/lib/platform/fonts-server';
import { dim, gardenFromParams } from '@/lib/app/garden-params';
export const runtime = 'nodejs';
export const maxDuration = 30;

/** GET /api/garden?code=v2.xxx | ?t=hello&palette=3&bloom=cherry  ->  finished garden as SVG (w,h in 200..2400). */
export function GET(req: Request) {
  const u = new URL(req.url), g = gardenFromParams(u.searchParams);
  const svg = renderGardenSvg(serverFonts(), g.text, g.settings, { width: dim(u.searchParams.get('w'), 1200, 200, 2400), height: dim(u.searchParams.get('h'), 800, 200, 2400), planted: g.planted });
  const h: Record<string, string> = { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=3600, s-maxage=86400', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'x-content-type-options': 'nosniff' };
  if (u.searchParams.get('download')) h['content-disposition'] = 'attachment; filename="grapotapy.svg"';
  return new Response(svg, { headers: h });
}
