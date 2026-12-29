'use client'

import { useEffect } from 'react'

// Reemplaza al layout raíz cuando falla el propio layout: no hay globals.css,
// fuentes ni traducciones, por eso los estilos van inline.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
    if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
      import('@/lib/observability/sentry-client')
        .then(({ captureBoundaryError }) => captureBoundaryError(error, 'global-error'))
        .catch(() => {})
    }
  }, [error])

  const button = { padding: '12px 24px', borderRadius: 8, fontSize: 16, fontWeight: 500, cursor: 'pointer' }

  return (
    <html lang="es">
      <body style={{ margin: 0, background: '#050505', color: '#fff', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div style={{ textAlign: 'center', maxWidth: 448 }}>
            <h1 style={{ fontSize: 128, lineHeight: 1, margin: '0 0 16px', letterSpacing: '-0.05em' }}>500</h1>
            <h2 style={{ fontSize: 30, margin: '0 0 16px' }}>Algo salió mal</h2>
            <p style={{ color: '#9ca3af', margin: '0 0 32px' }}>
              Ocurrió un error inesperado. Podés intentarlo de nuevo o volver al inicio.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
              <button onClick={reset} style={{ ...button, background: '#fff', color: '#000', border: '1px solid #fff' }}>
                Intentar de nuevo
              </button>
              {/* <a> y no <Link>: hace falta recargar, el router puede estar roto. */}
              <a href="/" style={{ ...button, color: '#fff', border: '1px solid rgba(255,255,255,0.2)', textDecoration: 'none' }}>
                Volver al inicio
              </a>
            </div>
          </div>
        </div>
      </body>
    </html>
  )
}
