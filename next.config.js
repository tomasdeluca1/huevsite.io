const createNextIntlPlugin = require('next-intl/plugin');
const withNextIntl = createNextIntlPlugin('./i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
    experimental: {
        // Next 14 no corre instrumentation.ts sin este flag.
        instrumentationHook: true,
        serverComponentsExternalPackages: ['@sparticuz/chromium', 'playwright-core', 'playwright'],
    },
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'sdijcsgsfvwwdehcllsm.supabase.co',
            },
            {
                protocol: 'https',
                hostname: 'images.unsplash.com',
            },
            // BDLS blog posts inherit the builder's avatar; most builders
            // have a GitHub-hosted avatar (profile.image from the OAuth flow).
            {
                protocol: 'https',
                hostname: 'avatars.githubusercontent.com',
            },
        ],
    },
    async headers() {
        return [
            {
                source: '/oauth/:path*',
                headers: [
                    { key: 'X-Frame-Options', value: 'DENY' },
                    { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
                ],
            },
            {
                source: '/',
                headers: [
                    {
                        key: 'Link',
                        value: '<https://huevsite.io/mcp>; rel="help", <https://huevsite.io/llms.txt>; rel="describedby"; type="text/plain", <https://huevsite.io/.well-known/ai-catalog.json>; rel="service"; type="application/ai-catalog+json"',
                    },
                ],
            },
        ];
    },
    async redirects() {
        return [
            // The testimonial page is /testimonio; accept the plural too.
            { source: '/testimonios', destination: '/testimonio', permanent: false },
            // Launch de Product Hunt (2026-09-22). Va en el campo "website" de
            // la página de PH y en todo el copy, para que también el tráfico
            // directo desde PH llegue atribuido. El ?lang=en lo consume el
            // middleware, que fija la cookie y limpia la URL conservando el UTM.
            {
                source: '/r/ph',
                destination: '/?lang=en&utm_source=product_hunt&utm_medium=launch',
                permanent: false,
            },
        ];
    },
}

const config = withNextIntl(nextConfig)

// Sin DSN no se aplica: ni wrappers en el servidor ni SDK en el navegador.
const hasSentryDsn = !!(process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN)
// Con solo una parte de las credenciales el upload fallaría.
const canUploadSourcemaps = !!(process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT)

/** @type {import('@sentry/nextjs/config').SentryBuildOptions} */
const sentryBuildOptions = {
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT,
    authToken: process.env.SENTRY_AUTH_TOKEN,
    silent: true,
    telemetry: false,
    sourcemaps: { disable: !canUploadSourcemaps },
    release: { create: canUploadSourcemaps },
    // Un problema con Sentry no puede frenar un deploy.
    errorHandler: (error) => console.warn('[sentry] sourcemaps:', error.message),
    // Solo monitoreamos errores: el código de tracing no hace falta.
    buildTimeInstrumentation: false,
    bundleSizeOptimizations: { excludeTracing: true, excludeDebugStatements: true },
}

module.exports = hasSentryDsn
    ? require('@sentry/nextjs/config').withSentryConfig(config, sentryBuildOptions)
    : config
