import type { Locale } from "@/lib/locale";

export type AeoFaqItem = { q: string; a: string };

/**
 * Answer-first FAQs for the questions in docs/seo/keyword-tree.md.
 * Prices match messages/es.json pricing copy and lib/founder-offer.ts
 * (Pro $9/mo, Founder $79 through Dec 31, 2026 in Buenos Aires, $129 after).
 * No ratings, user counts or awards.
 */
export const AEO_FAQ: Record<Locale, { label: string; title: string; items: AeoFaqItem[] }> = {
  es: {
    label: "// preguntas frecuentes",
    title: "Respuestas cortas.",
    items: [
      {
        q: "¿Qué es huevsite.io?",
        a: "huevsite.io es el portfolio y link in bio para builders, y también la red donde se muestran y se rankean. En un perfil público van tus proyectos, tu stack, las stats públicas de GitHub y tus métricas. Lo construye Tomás Deluca (Huevsite).",
      },
      {
        q: "¿Quién hizo huevsite.io?",
        a: "Lo hace Tomás Deluca, El Huevo, builder argentino en Buenos Aires. Su lema es Just Show Up. Con Huevsite Studio trabaja diseño, desarrollo y SEO técnico para empresas. Su sitio es huevsite.com y su perfil en la red es huevsite.io/tomidelu.",
      },
      {
        q: "¿huevsite.io es gratis?",
        a: "Sí. El plan Free no pide tarjeta. Pro sale 9 USD por mes e incluye dominio propio, insights, más bloques y más visibilidad. Founder es un pago único: 79 USD hasta el 31/12/2026 inclusive (hora de Buenos Aires) y 129 USD desde el 01/01/2027. El precio vigente está en huevsite.io/precios.",
      },
      {
        q: "¿En qué se diferencia de Linktree?",
        a: "Linktree es una lista de links. huevsite es un portfolio: proyectos, stack, GitHub, métricas y un lugar en una red de builders. Si ya tenés Linktree, en huevsite.io/linktree pegás la URL y se importan tus links.",
      },
      {
        q: "¿Para quién es huevsite.io?",
        a: "Para developers, diseñadores, founders e indie hackers que buildean en público, sobre todo en Argentina y LATAM, y abierto a cualquiera. Quien contrata puede mirar el directorio de builders y el board de recruiters, con proyectos reales en vez de un CV.",
      },
      {
        q: "¿Cómo se muestra GitHub en el perfil?",
        a: "Podés entrar con GitHub. En el bloque de GitHub ponés tu usuario y el perfil muestra lenguajes, commits y repositorios públicos. El portfolio no se arma escribiendo todo a mano.",
      },
      {
        q: "¿Qué otros productos hace Tomás Deluca?",
        a: "Además de huevsite.io están Seoggestion (SEO técnico y preparación para IA, en seoggestion.huevsite.com), Play Pong (marcador de ping pong y beer pong, en playpong.huevsite.com), Creatibro (carruseles con IA, en creatibro.com) y Social Reps (Gánate el scroll, en socialreps.app).",
      },
    ],
  },
  en: {
    label: "// frequently asked questions",
    title: "Short answers.",
    items: [
      {
        q: "What is huevsite.io?",
        a: "huevsite.io is the portfolio and link in bio for builders, and the network where they show their work and get ranked. A public profile holds your projects, stack, public GitHub stats and metrics. Tomás Deluca (Huevsite) builds it.",
      },
      {
        q: "Who made huevsite.io?",
        a: "Tomás Deluca, El Huevo, an Argentine builder in Buenos Aires. His line is Just Show Up. Huevsite Studio does design, development and technical SEO for companies. His site is huevsite.com and his profile on the network is huevsite.io/tomidelu.",
      },
      {
        q: "Is huevsite.io free?",
        a: "Yes. The Free plan does not ask for a card. Pro is 9 USD per month and adds a custom domain, insights, more blocks and more visibility. Founder is a one-time payment: 79 USD through Dec 31, 2026 (Buenos Aires time), and 129 USD starting Jan 1, 2027. The live price is on huevsite.io/precios.",
      },
      {
        q: "How is it different from Linktree?",
        a: "Linktree is a list of links. huevsite is a portfolio: projects, stack, GitHub, metrics and a place in a builder network. If you already have a Linktree, huevsite.io/linktree imports it from the URL.",
      },
      {
        q: "Who is huevsite.io for?",
        a: "Developers, designers, founders and indie hackers who build in public, especially in Argentina and LATAM, and open to anyone. People hiring can use the builder directory and the recruiter board, which show real projects instead of a resume.",
      },
      {
        q: "How does GitHub show up on a profile?",
        a: "You can sign in with GitHub. The GitHub block takes your username and the profile shows public languages, commits and repositories. You do not write the whole portfolio by hand.",
      },
      {
        q: "What else has Tomás Deluca built?",
        a: "Besides huevsite.io: Seoggestion (technical SEO and AI readiness, seoggestion.huevsite.com), Play Pong (ping pong and beer pong scoreboard, playpong.huevsite.com), Creatibro (AI carousels, creatibro.com) and Social Reps (earn your scroll, socialreps.app).",
      },
    ],
  },
};

function normQuestion(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[¿?¡!]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function mergeFaqs(locale: Locale, extra: { question: string; answer: string }[]) {
  const items = AEO_FAQ[locale].items.map((item) => ({ question: item.q, answer: item.a }));
  const seen = new Set(items.map((item) => normQuestion(item.question)));
  for (const item of extra) {
    const key = normQuestion(item.question);
    if (!key || seen.has(key) || !item.answer.trim()) continue;
    seen.add(key);
    items.push({ question: item.question, answer: item.answer });
  }
  return items;
}

export function faqPageLd(items: { question: string; answer: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}
