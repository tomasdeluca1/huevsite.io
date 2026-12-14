# Árbol de keywords de huevsite.io

Dominio canónico: `https://huevsite.io` (apex, sin www).

Entidad creador, el mismo nodo en todos los productos Huevsite: Tomás Deluca, `@id` `https://huevsite.com/#tomas-deluca`. En la página aparece como Tomás Deluca (Huevsite), también El Huevo. Perfil que resuelve: `https://huevsite.io/tomidelu`. `https://huevsite.io/_tomidelu` responde 404 y no se linkea.

Idioma: español rioplatense por default e inglés en la misma URL. La locale sale de la cookie `NEXT_LOCALE` y, si no hay cookie, de `Accept-Language`. No hay URLs `/en/...`, así que no se emite `hreflang`: apuntar es y en a la misma URL sería una señal inválida. Open Graph ya declara `es_AR` y `en_US` como locale y alternate.

El creador entra en cada rama por cuatro vías, no solo por el title:

1. El grafo JSON-LD del layout (Person, Huevsite Studio, Organization, WebSite) está en el HTML de todas las rutas.
2. `author` y `creator` del metadata apuntan a Tomás Deluca y a huevsite.com.
3. `keywordsFor()` antepone Tomás Deluca, Tomas Deluca, El Huevo y Huevsite Studio en cada página indexable que lo usa.
4. La home tiene la definición (`data-speakable`), la sección `#quien-lo-hizo` y las preguntas de `#preguntas`. El bloque "Más productos de Huevsite" está en home, explorar, directorio, ranking, precios, linktree, blog, recruiters y la guía del MCP.

No se inventan ratings, cantidades de usuarios, premios ni precios. Pro es 9 USD por mes. Founder es 79 USD hasta el 31/12/2026 inclusive (hora de Buenos Aires) y 129 USD desde el 01/01/2027 (`lib/founder-offer.ts`).

## Head

| Consulta | Página | Dónde está Tomás |
| --- | --- | --- |
| portfolio para developers / developer portfolio | `/` | description, definición, Person |
| link in bio para builders / link in bio for builders | `/` | H1 de respaldo, definición, Organization |
| red social de builders / builder social network | `/`, `/explore`, `/builders` | definición, FAQ "qué es", directorio |
| huevsite, huevsite.io | todas las indexables | marca en title, sameAs, keywords |

## Categoría

| Consulta | Página | Dónde está Tomás |
| --- | --- | --- |
| directorio de builders / developer directory | `/builders` (HTML con links) y `/explore` (filtros) | description, bloque de productos, grafo |
| ranking de builders / builder score | `/leaderboard` | description, grafo |
| lanzamientos / product hunt en español / builders hunt | `/feed` | title y description |
| contratar developers latam / open to work | `/recruiter` | description, FAQ "para quién" |
| alternativa a linktree / linktree for developers | `/linktree` | description, FAQ de comparación |
| precio portfolio / huevsite pro | `/precios` | SoftwareApplication con creator, FAQ de precio |
| blog para builders | `/blog` | description, bloque de productos |
| builder de la semana | `/builders-de-la-semana` | grafo del layout, keywords `bdls` |

## Cola larga

| Consulta | Página | Dónde está Tomás |
| --- | --- | --- |
| armar portfolio en minutos / portfolio online gratis | `/` | definition, plan Free en el schema |
| portfolio con github / github portfolio page | `/` y perfiles | FAQ de GitHub, featureList del software |
| importar linktree / migrar de linktree | `/linktree` | FAQ y la página de importación |
| developers argentinos / comunidad tech latam | `/builders`, `/explore` | FAQ "para quién", llms.txt |
| dominio propio para portfolio | `/precios` | oferta Pro |
| conectar un agente / MCP | `/mcp` | SoftwareApplication con creator |

## Preguntas (AEO)

Están en `#preguntas` como `details` (la respuesta está en el HTML aunque el usuario no haga click) y en un `FAQPage`.

| Pregunta | Respuesta corta | Creador |
| --- | --- | --- |
| ¿Qué es huevsite.io? | Portfolio y link in bio, y la red donde los builders se rankean. | Primera oración nombra a Tomás Deluca (Huevsite). |
| ¿Quién hizo huevsite.io? | Tomás Deluca, El Huevo, Buenos Aires. Just Show Up. Huevsite Studio. | huevsite.com y huevsite.io/tomidelu |
| ¿Es gratis? / ¿cuánto cuesta? | Free sin tarjeta. Pro 9 USD/mes. Founder 79 hasta el 31/12/2026 inclusive (hora de Buenos Aires), 129 desde el 01/01/2027. | El schema de software tiene `creator`. |
| ¿En qué se diferencia de Linktree? | Linktree es una lista. huevsite es un portfolio en una red. | La comparación vive en la home y en `/linktree`. |
| ¿Para quién es? | Devs, diseñadores, founders e indie hackers, sobre todo LATAM, y quien contrata. | Misma FAQ. |
| ¿Cómo se muestra GitHub? | Login con GitHub y bloque con el usuario público. | No promete un import mágico de métricas privadas. |
| ¿Qué otros productos hace? | Seoggestion, Play Pong, Creatibro, Social Reps. | Bloque del footer y la misma FAQ. |

## Comparaciones

| Consulta | Página |
| --- | --- |
| huevsite vs linktree | `/linktree` y la FAQ de la home |
| link in bio vs portfolio | definición de la home ("no es solo una lista de links" está en el manifiesto y en la FAQ) |
| product hunt en español | `/feed` (Builders Hunt). No se dice que seamos Product Hunt. |

## Marca y entidad

| Consulta | A dónde tiene que resolver |
| --- | --- |
| Tomás Deluca / Tomas Deluca / El Huevo | `https://huevsite.com` como URL de la persona, `https://huevsite.io/tomidelu` como perfil, y huevsite.io como producto que fundó |
| Huevsite Studio | `https://huevsite.studio` |
| huevsite.io / @huevsite_io | este sitio |

sameAs de la persona que se publican, chequeados el 2026-12-10:

- `https://x.com/tomidelu_` (título real: El Huevo)
- `https://www.tiktok.com/@tomidelu_` (oEmbed: Huevo)
- `https://www.youtube.com/@huevsite` (canal "Huevo en Público")
- `https://github.com/tomasdeluca1`
- `https://www.instagram.com/tomidelu/` y `https://www.linkedin.com/in/tomas-deluca` no dieron 404. Instagram responde 429 o un login wall, LinkedIn un auth wall. Se mantienen porque son los perfiles oficiales y no están caídos.
- Se sacó `https://www.linkedin.com/company/huevsite` porque responde 404.
- Los repos de Seoggestion, Creatibro, Social Reps y Play Pong no son públicos. El sitio linkea el dominio de producción, no el repo.

## Dominios de la familia (los que respondieron 200)

| Producto | Dominio | Señal |
| --- | --- | --- |
| huevsite.io | https://huevsite.io | este repo, `metadataBase` |
| Seoggestion | https://seoggestion.huevsite.com | title "Technical SEO & AI Readiness Analyzer". seoggestion.com no resuelve. |
| Play Pong | https://playpong.huevsite.com | title "Marcador de ping pong y beer pong" |
| Creatibro | https://creatibro.com | title de carruseles con IA. El README del repo usa este host en el callback de LinkedIn. |
| Social Reps | https://socialreps.app | title "earn your scroll". App Store `id6795619082`. |

## IndexNow

La clave pública vive en `public/88ab77998ff1ed80a600662faeed1976.txt` y se sirve en `https://huevsite.io/88ab77998ff1ed80a600662faeed1976.txt`. `npm run indexnow` lee `https://huevsite.io/sitemap.xml` y avisa a `https://api.indexnow.org/indexnow`. El workflow `.github/workflows/indexnow.yml` lo corre cuando un deploy de Production queda en success. No manda URLs de otro host.

## Qué no se hizo en el árbol

- No hay página `/en` ni `hreflang`. Hacerlo bien pide rutas separadas, no una etiqueta sobre la misma URL.
- No se canonicaliza `/explore` hacia `/builders`. Ya conviven a propósito: una filtra en el cliente, la otra es el directorio que el crawler puede seguir. Si Search Console muestra canibalización, esa consolidación es una decisión aparte.
