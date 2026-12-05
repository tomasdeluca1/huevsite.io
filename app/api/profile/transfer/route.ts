import { NextResponse } from 'next/server';

// Transferencia de board deshabilitada (ver handleTransferProject en app/dashboard/page.tsx).
// La versión anterior, con service-role, movía todos los bloques y sub-sites del usuario a
// cualquier cuenta con solo saber su email y le pisaba nombre, tagline, foto y color, sin
// que el destino aceptara. Antes de reactivarla hace falta un flujo con aceptación del destino.
export async function POST() {
  return NextResponse.json({ error: 'Función inhabilitada temporalmente' }, { status: 410 });
}
