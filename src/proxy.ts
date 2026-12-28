import { NextResponse, type NextRequest } from 'next/server';
/** A malformed percent-escape in a share link (/g/%E0%A4%A) is a bad link: Next's router would otherwise answer 500 while decoding the parameter. */
export function proxy(req: NextRequest) {
  try { decodeURIComponent(req.nextUrl.pathname); } catch { return NextResponse.rewrite(new URL('/_not-found', req.url), { status: 404 }); }
  return NextResponse.next();
}
export const config = { matcher: '/g/:path*' };
