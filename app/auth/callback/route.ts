import { createClient } from '@/lib/supabase/server'
import { registerProductUser } from '@/lib/resend-contacts'
import { trackSignup } from '@/lib/analytics/mixpanel-server'
import { NextResponse, type NextRequest } from 'next/server'
import { safeInternalPath } from '@/lib/safe-url'

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  // `next` viaja en el link de login: si no es un path interno, `${origin}${next}` con
  // next="@evil.com" o ".evil.com" redirige afuera con la sesión recién abierta.
  const next = safeInternalPath(searchParams.get('next'), '/dashboard')

  console.log('// Auth Callback Triggered');
  console.log('// Code present:', !!code);

  if (code) {
    const supabase = createClient()

    try {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error) {
        // Todo usuario entra a la base de Resend ("Usuarios de productos").
        // La newsletter no se toca acá: sólo el switch del dashboard la prende
        // (consentimiento explícito). Idempotente; nunca demora el redirect.
        try {
          const { data: { user } } = await supabase.auth.getUser()
          if (user) trackSignup(user)
          if (user?.email) {
            void registerProductUser({ email: user.email, product: 'huevsite-io', newsletter: false })
          }
        } catch (err) {
          console.error('// resend base getUser failed:', err)
        }

        console.log('// Auth Exchange Success -> Redirecting to', next);
        return NextResponse.redirect(`${origin}${next}`)
      } else {
        console.error('// Auth Exchange Error:', error.message);
      }
    } catch (e) {
      console.error('// Auth unexpected error:', e);
    }
  } else {
    console.warn('// No code found in callback URL');
  }

  // Si algo falla, lo mandamos al login de nuevo
  return NextResponse.redirect(`${origin}/login?error=auth_failed`)
}
