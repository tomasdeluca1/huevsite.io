import { NextResponse } from 'next/server';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

// Las previews ya compartidas de un sub-sitio piden esta imagen: ahora sale la del perfil.
export function GET(request: Request, { params }: { params: { username: string } }) {
  return NextResponse.redirect(new URL(`/api/og/${encodeURIComponent(params.username)}`, request.url), 308);
}
