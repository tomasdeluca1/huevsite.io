const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";

interface InterviewData {
  builderName: string;
  builderUsername: string;
  introWhoAreYou: string;
  introOriginStory: string;
  introBuildInPublic: string;
  projectsMainProject: string;
  projectsProblemSolved: string;
  projectsStack: string;
  projectsBiggestChallenge: string;
  projectsUsersTraction: string;
  projectsLinks: string;
  quickfireTool: string;
  quickfireInspiration: string;
  quickfireAdvice: string;
  quickfireWhatsNext: string;
  quickfireWhereToFind: string;
  // Other builders that won the same week. When present, the per-builder
  // posts (blog/twitter/linkedin) cross-reference them. The carousel prompt
  // produced here is SOLO — when there are co-winners, the API route
  // overrides it with `generateJointCarouselPrompt` once all forms arrive.
  coWinners?: Array<{ name: string; username: string }>;
  weekLabel?: string;
  // Canonical URL of this interview's blog post. Passed in so the model uses
  // the REAL link in the LinkedIn/Twitter CTAs instead of hallucinating one.
  blogUrl?: string;
  // Optional builder review round: apply this feedback on top of the previous
  // generated note instead of writing from scratch.
  revisionFeedback?: string;
  previousBlogMarkdown?: string;
  previousTwitterPost?: string;
  previousLinkedinPost?: string;
  previousInstagramCaption?: string;
}

// Subset of InterviewData carried per-builder for the joint carousel prompt.
export interface JointCarouselBuilder {
  name: string;
  username: string;
  introWhoAreYou: string;
  projectsMainProject: string;
  projectsProblemSolved: string;
  projectsStack: string;
}

interface GeneratedContent {
  blogMarkdown: string;
  blogTitle: string;
  blogExcerpt: string;
  blogTags: string[];
  linkedinPost: string;
  twitterPost: string;
  instagramCaption: string;
  // Natural-language briefs designed to be pasted into Creatibro
  // (creatibro.com) — a 1-2 sentence brief is what the tool expects;
  // it picks slide layout, copy, and hashtags using Voice DNA.
  instagramCarouselPrompt: string;
  instagramStoryPrompt: string;
}

const SYSTEM_PROMPT = `Sos un redactor de contenido para huevsite.io, una plataforma de builders que construyen productos en público.

Tu tarea es procesar las respuestas de una entrevista escrita al "Builder de la Semana" y generar 6 piezas de contenido.

REGLAS GENERALES:
- Todo en español argentino (usá "vos", no "tú")
- Tono: cercano, directo, como contarle a un amigo sobre alguien interesante que conociste
- Usá quotes textuales del builder (entre comillas) para darle autenticidad
- No seas corporativo. Sé real.
- NUNCA inventes citas, datos, métricas, usuarios ni anécdotas. Toda quote tiene que ser copia textual de una respuesta del builder.
- Si una respuesta dice "(sin respuesta)", omití ese tema: no lo completes ni lo supongas. Si no hay ninguna frase para citar, no pongas quote.
- El blog post debe usar Markdown

FORMATO DE RESPUESTA (JSON estricto):
{
  "blogTitle": "Título atrapante del blog post (máx 80 chars)",
  "blogExcerpt": "2-3 líneas que resuman la historia y den ganas de leer (máx 200 chars)",
  "blogTags": ["entrevista", "builder-de-la-semana", "comunidad", ...tags relevantes del stack o tema],
  "blogMarkdown": "Post completo en Markdown con esta estructura:\\n> Quote potente del builder\\n\\n## Quién es [nombre]\\n(2-3 párrafos)\\n\\n## Lo que está construyendo\\n(3-4 párrafos sobre proyecto, problema, solución, stack)\\n\\n## El momento clave\\n(1-2 párrafos sobre el desafío más grande)\\n\\n## Para la comunidad\\n(1-2 párrafos con consejos y visión)\\n\\n## Dónde encontrarlo\\n- huevsite: huevsite.io/username\\n- links del builder\\n\\n---\\n*Esta entrevista es parte de la serie Builder de la Semana de huevsite.io.*",
  "linkedinPost": "Post para LinkedIn ESCRITO EN PRIMERA PERSONA por el fundador de huevsite (voz personal y cálida: 'esta semana quiero compartir', 'me quedo con'). El reconocimiento lo da LA COMUNIDAD de huevsite (la comunidad eligió a este builder como Builder de la Semana), no vos solo — dejalo claro. Mencioná al builder con su @handle. Dale CONTEXTO concreto: quién es, qué construye (proyecto + problema que resuelve + stack), y una quote textual potente entre comillas. Informativo pero SIN estirarse: máx ~1100 chars, párrafos cortos y escaneables. Cerrá con un CTA y el link EXACTO al blog (campo 'URL del blog' de la entrevista — NO inventes). Hashtags al final: #buildinpublic #huevsite",
  "twitterPost": "Tweet único PUNCHY, MÁXIMO 220 caracteres TOTALES contando el link. Estructura: '🏆 Builder de la Semana: @handle' + 1 línea de qué construye + 1 quote corta entre comillas + el link EXACTO al blog (campo 'URL del blog' — NO inventes). Para el @handle usá el de X/Twitter del builder si aparece en sus respuestas, si no su nombre. SIN hashtags. Sin relleno ni signos de más.",
  "instagramCaption": "Caption para IG (máx 2200 chars). Storytelling con saltos de línea, emojis moderados, hashtags al final",
  "instagramCarouselPrompt": "Brief de 1-3 oraciones para Creatibro que produzca un carrusel de 7 slides sobre este builder. Ver REGLAS PROMPT CREATIBRO abajo.",
  "instagramStoryPrompt": "Brief de 1-2 oraciones para Creatibro que produzca UNA story de IG (1 slide) reflejando el perfil individual de este builder. Ver REGLAS PROMPT CREATIBRO abajo."
}

REGLAS PROMPT CREATIBRO (instagramCarouselPrompt + instagramStoryPrompt):
- Creatibro toma briefs cortos en lenguaje natural y arma el visual él solo (no le mandes JSON ni listas de slides).
- Estructura recomendada: "[Mensaje central en 1 oración]. Para [audiencia: builders/founders early-stage en LATAM]. Quiero que sientan [emoción] y [CTA: visiten el perfil / lean el blog / lo sigan]. Tono: [directo, informal argentino, build-in-public]. [Detalle puntual: nombre, proyecto, quote, stack]."
- Carrusel: pedí explícitamente "7 slides" en el brief y mencioná cover + cuerpo + CTA final.
- Story: pedí "1 slide vertical 9:16, copy ultra corto (max 8 palabras visibles)".
- NO incluyas hashtags dentro del prompt (Creatibro los agrega).
- Largo objetivo: carousel 4-6 oraciones, story 2-3 oraciones.

CARROUSEL — qué información incluir en el brief:
- Nombre y @handle del builder
- 1 línea de quién es (ciudad/role)
- Nombre del proyecto + qué problema resuelve
- 1 quote textual potente del builder (entre comillas)
- CTA: "conocelo en huevsite.io/[username]"

STORY — qué información incluir en el brief:
- Nombre del builder + foto/avatar
- 1 hook ("Builder de la Semana en huevsite.io")
- CTA: link al perfil`;

const JOINT_CAROUSEL_SYSTEM_PROMPT = `Sos un redactor de contenido para huevsite.io.

Tu tarea: armar UN solo prompt en lenguaje natural para Creatibro (creatibro.com) que produzca un carrusel de Instagram de 7 slides presentando a VARIOS builders que ganaron Builder de la Semana en la misma semana (empate).

REGLAS:
- Español argentino (usá "vos")
- Tono: directo, informal, build-in-public
- Devolvé SOLO el prompt como string JSON: { "prompt": "..." }
- El prompt debe ser de 5-8 oraciones, sin JSON ni listas de slides adentro
- Mencioná a cada builder por nombre y @handle, qué construye cada uno (1 línea), y un punto en común que justifique el empate
- CTA final: "conocelos en huevsite.io"
- NO incluyas hashtags dentro del prompt (Creatibro los agrega)
- Estructura sugerida: hook → presentación de cada builder → qué los une → CTA

FORMATO DE RESPUESTA (JSON estricto):
{ "prompt": "..." }`;

function formatInterviewForAI(data: InterviewData): string {
  const answer = (value: string) => value.trim() || "(sin respuesta)";
  const hasCoWinners = (data.coWinners || []).length > 0;
  const coWinnersBlock = hasCoWinners
    ? `\n--- CO-GANADORES DE LA MISMA SEMANA ---\nEsta semana${data.weekLabel ? ` (${data.weekLabel})` : ""} hubo empate. Además de ${data.builderName}, también ganaron:\n${data.coWinners!
        .map((c) => `- ${c.name} (@${c.username}) — https://huevsite.io/${c.username}`)
        .join("\n")}

INSTRUCCIÓN IMPORTANTE: Este blog post + tweet + LinkedIn + caption son SOBRE ${data.builderName} (post individual). En el blog, antes del footer, agregá una nota corta "Esta semana también ganaron:" listando a los co-ganadores con link al perfil. En tweet y LinkedIn mencioná a los co-ganadores con "@" + handle. En la caption sumá una línea final mencionándolos. Para los prompts de Creatibro (carrusel + story): el carrusel acá lo generás SOLO sobre ${data.builderName} — el sistema lo va a sobrescribir con un carrusel JOINT cuando todos los co-ganadores hayan completado el form. La story SIEMPRE es individual sobre ${data.builderName}.`
    : "";

  return `ENTREVISTA — Builder de la Semana

Builder: ${data.builderName} (@${data.builderUsername})
Perfil: https://huevsite.io/${data.builderUsername}
URL del blog de esta entrevista (USÁ EXACTAMENTE ESTA en los CTAs de LinkedIn y Twitter — NO inventes ni acortes URLs): ${data.blogUrl || `https://huevsite.io/${data.builderUsername}`}
${coWinnersBlock}

--- INTRO ---
¿Quién sos?
${answer(data.introWhoAreYou)}

¿Cómo arrancaste a buildear?
${answer(data.introOriginStory)}

¿Qué significa build in public para vos?
${answer(data.introBuildInPublic)}

--- PROYECTOS ---
¿En qué proyecto estás laburando?
${answer(data.projectsMainProject)}

¿Qué problema resuelve?
${answer(data.projectsProblemSolved)}

¿Qué stack usás?
${answer(data.projectsStack)}

¿Cuál fue el momento más difícil?
${answer(data.projectsBiggestChallenge)}

¿Tenés usuarios reales?
${answer(data.projectsUsersTraction)}

Links de tus proyectos:
${answer(data.projectsLinks)}

--- RÁPIDAS ---
Herramienta que no podrías dejar de usar: ${answer(data.quickfireTool)}
Builder/creador que te inspire: ${answer(data.quickfireInspiration)}
Un consejo para builders: ${answer(data.quickfireAdvice)}
¿Qué viene después?: ${answer(data.quickfireWhatsNext)}
¿Dónde te encuentran?: ${answer(data.quickfireWhereToFind)}${
    data.revisionFeedback
      ? `

--- REVISIÓN DEL BUILDER ---
El builder pidió cambios sobre la nota ya generada. Aplicá este feedback sin inventar hechos nuevos ni cambiar datos que no mencionó.
Feedback:
${data.revisionFeedback}

Nota anterior (blog):
${data.previousBlogMarkdown || "(sin nota previa)"}

Tweet anterior:
${data.previousTwitterPost || "(sin tweet previo)"}

LinkedIn anterior:
${data.previousLinkedinPost || "(sin post previo)"}

Caption de Instagram anterior:
${data.previousInstagramCaption || "(sin caption previa)"}`
      : ""
  }`;
}

function formatJointBuildersForAI(
  builders: JointCarouselBuilder[],
  weekLabel?: string
): string {
  return `Co-ganadores Builder de la Semana${weekLabel ? ` (${weekLabel})` : ""}:

${builders
  .map(
    (b, i) => `BUILDER ${i + 1}
Nombre: ${b.name}
Handle: @${b.username}
Perfil: https://huevsite.io/${b.username}
Quién es: ${b.introWhoAreYou}
Proyecto principal: ${b.projectsMainProject}
Problema que resuelve: ${b.projectsProblemSolved}
Stack: ${b.projectsStack}`
  )
  .join("\n\n")}`;
}

async function callOpenRouter(
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY not configured");

  const res = await fetch(OPENROUTER_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://huevsite.io",
      "X-Title": "huevsite.io",
    },
    body: JSON.stringify({
      model: "google/gemini-3.8-flash",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      response_format: { type: "json_object" },
      temperature: 0.7,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw Object.assign(new Error(`OpenRouter API error ${res.status}: ${text}`), { httpStatus: res.status });
  }

  const json = await res.json();
  const content = json.choices?.[0]?.message?.content;
  if (!content) throw new Error("No content in OpenRouter response");
  return content;
}

// Deterministically guarantee the tweet fits within `max` chars and carries the
// correct blog URL — LLMs count characters poorly, so the prompt cap isn't
// reliable. Strip any URL the model embedded, trim the prose to a word boundary,
// then re-append the canonical blog URL.
const TWEET_MAX = 220;
export function enforceTweetLimit(tweet: string, blogUrl?: string, max = TWEET_MAX): string {
  if (!tweet) return tweet;
  if (!blogUrl) {
    return tweet.length <= max
      ? tweet
      : tweet.slice(0, max - 1).replace(/\s+\S*$/, "").trim() + "…";
  }
  const text = tweet.replace(/https?:\/\/\S+/g, "").replace(/\n{3,}/g, "\n\n").trim();
  const suffix = `\n${blogUrl}`;
  const budget = max - suffix.length;
  const trimmed =
    text.length > budget
      ? text.slice(0, budget - 1).replace(/\s+\S*$/, "").trim() + "…"
      : text;
  return `${trimmed}${suffix}`;
}

export async function generateInterviewContent(
  data: InterviewData
): Promise<GeneratedContent> {
  const content = await callOpenRouter(SYSTEM_PROMPT, formatInterviewForAI(data));
  const parsed = JSON.parse(content) as GeneratedContent;
  // Hard cap the tweet (the prompt asks for <=220 but the model overshoots).
  parsed.twitterPost = enforceTweetLimit(parsed.twitterPost, data.blogUrl, TWEET_MAX);
  return parsed;
}

// Generate ONE Creatibro prompt presenting all co-winners of the same week.
// The result replaces `generated_instagram_carousel_prompt` on every
// co-winner's interview row once the last form is submitted.
export async function generateJointCarouselPrompt(
  builders: JointCarouselBuilder[],
  weekLabel?: string
): Promise<string> {
  const content = await callOpenRouter(
    JOINT_CAROUSEL_SYSTEM_PROMPT,
    formatJointBuildersForAI(builders, weekLabel)
  );
  const parsed = JSON.parse(content) as { prompt?: string };
  if (!parsed.prompt || typeof parsed.prompt !== "string") {
    throw new Error("Joint carousel response missing 'prompt' field");
  }
  return parsed.prompt;
}
