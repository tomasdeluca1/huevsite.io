import { createClient } from '@/lib/supabase/server'
import { NextResponse, type NextRequest } from 'next/server'
import { safeInternalPath } from '@/lib/safe-url'
import {
  NEWSLETTER_OPT_IN_COOKIE,
  NEWSLETTER_OPT_IN_PARAM,
  newsletterOptInRequested,
} from '@/lib/newsletter-consent'
import { subscribeToResendNewsletter } from '@/lib/resend-newsletter'

const NEWSLETTER_COOKIE_MAX_AGE = 60 * 60 * 24

function setNewsletterCookie(response: NextResponse, optedIn: boolean) {
  response.cookies.set({
    name: NEWSLETTER_OPT_IN_COOKIE,
    value: optedIn ? '1' : '',
    path: '/',
    maxAge: optedIn ? NEWSLETTER_COOKIE_MAX_AGE : 0,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  })
}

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
        // Opt-in explícito (Ley 25.326). Sin el checkbox no tocamos el flag
        // de quien ya existe, y una alta nueva queda en false. Un fallo de
        // Resend no cambia el redirect.
        const response = NextResponse.redirect(`${origin}${next}`)
        // El consentimiento de este login viaja en el redirect (igual que `next`).
        // La cookie solo conserva ese sí hasta que exista el perfil: no se lee
        // como un opt-in nuevo, porque un cookie httpOnly viejo no se puede
        // borrar desde el checkbox.
        const optedIn = newsletterOptInRequested(searchParams.get(NEWSLETTER_OPT_IN_PARAM))

        if (!optedIn) {
          setNewsletterCookie(response, false)
        } else {
          try {
            const { data: { user } } = await supabase.auth.getUser()
            const meta = user?.user_metadata as { full_name?: string; name?: string } | undefined
            if (user?.id) {
              const { data: profile } = await supabase
                .from('profiles')
                .select('name')
                .eq('id', user.id)
                .maybeSingle()
              if (profile) {
                const { error: flagError } = await supabase
                  .from('profiles')
                  .update({ newsletter_subscribed: true })
                  .eq('id', user.id)
                if (flagError) {
                  console.error('// newsletter flag:', flagError.message)
                } else {
                  const consent = await supabase
                    .from('profiles')
                    .update({ newsletter_consent_at: new Date().toISOString() })
                    .eq('id', user.id)
                  if (consent.error) {
                    console.warn('// newsletter_consent_at skipped:', consent.error.message)
                  }
                  if (user.email) {
                    const sync = await subscribeToResendNewsletter({
                      email: user.email,
                      name: profile.name || meta?.full_name || meta?.name || null,
                    })
                    if (!sync.ok) console.error('// resend newsletter:', sync.error)
                  }
                }
                setNewsletterCookie(response, false)
              } else {
                // El perfil se crea en el onboarding. La cookie viaja hasta ahí.
                setNewsletterCookie(response, true)
              }
            } else {
              setNewsletterCookie(response, true)
            }
          } catch (err) {
            console.error('// newsletter sync failed:', err)
            setNewsletterCookie(response, true)
          }
        }

        console.log('// Auth Exchange Success -> Redirecting to', next);
        return response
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
