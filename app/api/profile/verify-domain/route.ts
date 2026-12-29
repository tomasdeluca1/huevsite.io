import { NextRequest, NextResponse } from 'next/server';
import dns from 'dns/promises';
import { createClient } from '@/lib/supabase/server';
import { rateLimit, getIdentifier } from '@/lib/rate-limit';
import { captureApiError, withApiMonitoring } from '@/lib/observability/sentry-api';

export const dynamic = 'force-dynamic';

const VERCEL_TOKEN = process.env.VERCEL_TOKEN;
const PROJECT_ID = process.env.VERCEL_PROJECT_ID;
const TEAM_ID = process.env.VERCEL_TEAM_ID;
const ACCEPTED_VERCEL_A_RECORDS = ['216.150.1.1', '76.76.21.21'];

// Sólo un hostname público entra a la URL de la API de Vercel (que va con el token del
// proyecto) y a las consultas DNS. Sin esto, "x?teamId=..." o "../otra-ruta" llegaban tal cual.
const HOSTNAME = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const limiter = rateLimit({ interval: 10 * 60_000, uniqueTokenPerInterval: 1000 });

function isVercelCname(record: string) {
    return (
        record.includes('vercel-dns') ||   // cname.vercel-dns.com, *.vercel-dns-016.com, etc.
        record.includes('vercel.pub') ||
        record.includes('huevsite.io')
    );
}

export const POST = withApiMonitoring({ route: '/api/profile/verify-domain', method: 'POST' }, async (req: NextRequest) => {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            return NextResponse.json({ isValid: false, error: 'No autorizado', message: 'No autorizado' }, { status: 401 });
        }
        if (!limiter.check(30, getIdentifier(req, user.id)).success) {
            return NextResponse.json({ isValid: false, error: 'Demasiados intentos. Probá en unos minutos.', message: 'Demasiados intentos. Probá en unos minutos.' }, { status: 429 });
        }

        const { domain } = await req.json().catch(() => ({ domain: null }));

        if (!domain || typeof domain !== 'string') {
            return NextResponse.json({ error: 'Dominio requerido' }, { status: 400 });
        }

        const cleanDomain = domain.trim().toLowerCase().replace(/^(?:https?:\/\/)?(?:www\.)?/i, "").split('/')[0];
        if (!HOSTNAME.test(cleanDomain)) {
            return NextResponse.json({ isValid: false, error: 'Dominio inválido', message: 'Dominio inválido' }, { status: 400 });
        }

        // 1. Verificar primero con Vercel API (más preciso)
        if (VERCEL_TOKEN && PROJECT_ID) {
            try {
                const url = `https://api.vercel.com/v9/projects/${PROJECT_ID}/domains/${cleanDomain}${TEAM_ID ? `?teamId=${TEAM_ID}` : ''}`;
                const res = await fetch(url, {
                    headers: { Authorization: `Bearer ${VERCEL_TOKEN}` }
                });

                if (res.ok) {
                    const data = await res.json();

                    // Dominio verificado y activo
                    if (data.verified && data.configuredBy) {
                        return NextResponse.json({
                            isValid: true,
                            method: 'Vercel API',
                            message: '¡Dominio correctamente configurado y verificado en Vercel!'
                        });
                    }

                    // Dominio en el proyecto pero necesita verificación de ownership (otra cuenta Vercel)
                    const txtVerification = (data.verification || []).find(
                        (v: any) => v.type === 'TXT' && v.reason === 'pending_domain_verification'
                    );
                    if (txtVerification) {
                        return NextResponse.json({
                            isValid: false,
                            needsTxtVerification: true,
                            txtRecord: {
                                host: txtVerification.domain,   // e.g. _vercel.azanello.com
                                value: txtVerification.value,   // vc-domain-verify=...
                            },
                            message: 'El dominio está vinculado a otra cuenta de Vercel. Agregá el registro TXT para verificar ownership.'
                        });
                    }
                }
            } catch (e) {
                console.error('Error fetching Vercel domain status:', e);
            }
        }

        // 2. Fallback a DNS manual (si Vercel aún no lo ve o no hay tokens)
        let resolved = false;
        let method = '';

        // Intento CNAME
        try {
            const cnameRecords = await dns.resolveCname(cleanDomain);
            if (cnameRecords.some(isVercelCname)) {
                resolved = true;
                method = 'CNAME';
            }
        } catch (e) {}

        // Intento A Record
        if (!resolved) {
            try {
                const aRecords = await dns.resolve4(cleanDomain);
                if (aRecords.some(record => ACCEPTED_VERCEL_A_RECORDS.includes(record))) {
                    resolved = true;
                    method = 'A Record';
                }
            } catch (e) {}
        }

        return NextResponse.json({
            isValid: resolved,
            method,
            domain: cleanDomain,
            message: resolved
                ? `Los registros DNS parecen estar bien (${method}), pero Vercel aún está procesando el SSL. Esperá unos minutos.`
                : 'No se detectaron los registros DNS. Asegurate de haber configurado el CNAME o el registro A correctamente.'
        });

    } catch (error) {
        console.error('Error verifying domain:', error);
        await captureApiError(error);
        return NextResponse.json({ 
            isValid: false, 
            error: 'Error interno al verificar el dominio' 
        }, { status: 500 });
    }
});
