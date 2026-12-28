import { Resvg } from '@resvg/resvg-js';
import { renderGardenSvg } from '@/engine/garden/svg';
import { serverFonts } from '@/lib/platform/fonts-server';
import { dim, gardenFromParams } from '@/lib/app/garden-params';
export const runtime = 'nodejs';
export const maxDuration = 30;

/** GET /api/og?code=... -> PNG (default 1200x630, the social-card size). Rendered from glyph outlines, so no system fonts are needed. */
export function GET(req: Request) {
  const u = new URL(req.url), g = gardenFromParams(u.searchParams), W = dim(u.searchParams.get('w'), 1200, 200, 1600), H = dim(u.searchParams.get('h'), 630, 200, 1600);
  const svg = renderGardenSvg(serverFonts(), g.text, g.settings, { width: W, height: H, planted: g.planted });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: W } }).render().asPng();
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=3600, s-maxage=86400' } });
}
