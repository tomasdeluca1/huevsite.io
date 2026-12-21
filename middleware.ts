import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { hasProAccess } from '@/lib/pro-access'
import { isBingSiteAuthPath } from '@/lib/bing-site-auth'
import { postLoginPath } from '@/lib/post-login-path'

function withOauthFrameGuard(response: NextResponse, pathname: string) {
  if (pathname.startsWith('/oauth')) {
    response.headers.set('X-Frame-Options', 'DENY')
    response.headers.set('Content-Security-Policy', "frame-ancestors 'none'")
  }
  return response
}

export async function middleware(request: NextRequest) {
  const url = request.nextUrl

  // Bing Webmaster Tools fetches /BingSiteAuth.xml with no cookies. Skip auth,
  // the ?lang= redirect and the custom-domain rewrite so the static file is a 200.
  if (isBingSiteAuthPath(url.pathname)) {
    return NextResponse.next()
  }

  const hostname = request.headers.get('host') || ''

  // www.huevsite.io sirve el mismo contenido que huevsite.io en 200 (Vercel
  // no lo redirige solo), y es contenido duplicado para Google aunque el
  // canonical apunte al apex. Se resuelve acá, antes que nada más, para no
  // gastar una consulta a Supabase en una request que termina en redirect.
  if (hostname === 'www.huevsite.io') {
    return NextResponse.redirect(new URL(url.pathname + url.search, 'https://huevsite.io'), 308)
  }

  // ?lang=en fija la cookie y se saca de la URL. Es la URL que linkeamos desde
  // Product Hunt: garantiza inglés sin depender del Accept-Language del
  // visitante y sin agregar rutas con prefijo de locale (el modo cookie de
  // next-intl se eligió para no tocar el catch-all /[username]).
  //
  // Los valores van literales y no importados de lib/locale.ts: ese módulo
  // arrastra next/headers, que no corre en el edge runtime del middleware.
  const requestedLang = url.searchParams.get('lang')
  if (requestedLang && ['es', 'en'].includes(requestedLang)) {
    const clean = new URL(url)
    clean.searchParams.delete('lang')
    const redirect = NextResponse.redirect(clean)
    redirect.cookies.set('NEXT_LOCALE', requestedLang, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
    })
    return withOauthFrameGuard(redirect, url.pathname)
  }

  // 1. Definir hosts reservados (la plataforma principal)
  const reservedHosts = [
    'huevsite.io',
    'www.huevsite.io',
    'localhost:3000',
    'huevsite-io.vercel.app',
  ]

  // Si termina en .vercel.app es un preview deployment, no lo tratamos como dominio custom
  const isReserved = reservedHosts.some(h => hostname === h) || hostname.endsWith('.vercel.app')

  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  // 2. Lógica de Dominio Custom (Multi-tenant)
  // Solo para usuarios PRO que hayan configurado su dominio
  if (!isReserved) {
    // Si intentan entrar a rutas de sistema por un dominio custom, mandarlos al sitio principal
    const systemPaths = ['/dashboard', '/login', '/welcome', '/onboarding', '/checkout', '/admin', '/oauth', '/taste', '/taste-master', '/sugerencias']
    if (systemPaths.some(path => url.pathname.startsWith(path))) {
      return NextResponse.redirect(new URL(url.pathname + url.search, 'https://huevsite.io'))
    }

    // No reescribir rutas técnicas de Next.js o la API interna
    if (!url.pathname.startsWith('/_next') && !url.pathname.startsWith('/api') && !url.pathname.startsWith('/static')) {
      // Normalizamos el host para buscarlo (quitar www si existe)
      const possibleDomains = [hostname, hostname.replace(/^www\./, '')];
      
      const { data: profile } = await supabase
        .from('profiles')
        .select('username, subscription_tier, pro_since, referral_reward_expires_at, free_trial_claimed_at, free_trial_started_at, free_trial_ends_at, free_trial_last_insights_viewed_at')
        .in('custom_domain', possibleDomains)
        .maybeSingle()

      // Verificamos que el perfil exista y sea PRO
      const isPro = profile && hasProAccess(profile)

      if (profile && isPro) {
        // Reescribimos domain.com/path -> huevsite.io/username/path
        return NextResponse.rewrite(new URL(`/${profile.username}${url.pathname}${url.search}`, request.url))
      }
    }
  }

  // 3. Protecciones de la plataforma (Dashboard / Login / Welcome)
  // Estas solo aplican cuando estamos en el dominio principal o si la reescritura no ocurrió
  const isDashboard = url.pathname.startsWith('/dashboard')
  const isLogin = url.pathname.startsWith('/login')

  if (isDashboard && !user) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // Con sesión ya abierta, /login?next=/testimonio va directo al destino (no al dashboard).
  if (isLogin && user) {
    return NextResponse.redirect(new URL(postLoginPath(url.searchParams.get('next')), request.url))
  }

  return withOauthFrameGuard(response, url.pathname)
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
}
