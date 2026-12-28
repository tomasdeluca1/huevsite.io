import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import { NextRequest } from "next/server";

// Supabase, Buffer, Resend y OpenRouter en memoria, detrás de fetch: los tests
// corren el código real, con supabase-js incluido. Cualquier otra URL falla.

export type Row = Record<string, any>;
type BufferPost = { channelId: string; text: string; imageUrl?: string; metadata?: unknown };
type Mail = { to: string; subject: string; html: string };

export const NOTIFY = "ops@example.test";
export const CHANNELS = { x: "ch-x", linkedin: "ch-li", instagram: "ch-ig" };

const ENV: Record<string, string | undefined> = {
  NEXT_PUBLIC_SUPABASE_URL: "http://supabase.test",
  SUPABASE_SERVICE_ROLE_KEY: "mock-service-role-key",
  NEXT_PUBLIC_SITE_URL: "https://huevsite.io",
  CRON_SECRET: "cron-test-secret",
  ADMIN_SECRET: "admin-test-secret",
  RESEND_API_KEY: "re_test_fake_backend",
  OPENROUTER_API_KEY: "or_test_fake_backend",
  NOTIFY_EMAIL: NOTIFY,
  BUFFER_API_KEY: "buffer-test-key",
  BUFFER_X_CHANNEL_ID: CHANNELS.x,
  BUFFER_LINKEDIN_CHANNEL_ID: CHANNELS.linkedin,
  BUFFER_IG_CHANNEL_ID: CHANNELS.instagram,
};

const UNIQUE: Record<string, string[]> = {
  social_post_deliveries: ["kind", "entity_id", "network"],
  ops_alert_cooldowns: ["alert_key"],
  build_of_the_week_winners: ["week"],
};

export const bufferOk = () => Response.json({ data: { createPost: { post: { id: "buffer-post" } } } });
export const httpError = (status: number, message = "nope") =>
  Response.json({ errors: [{ message }] }, { status });

export function fakeBackend(
  t: TestContext,
  opts: {
    now?: string;
    tables?: Record<string, Row[]>;
    /** Tablas que todavía no se migraron. */
    missingTables?: string[];
    /** Columnas que todavía no se migraron. */
    missingColumns?: string[];
    env?: Record<string, string | undefined>;
  } = {}
) {
  const env = { ...ENV, ...opts.env };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  const setEnv = (values: Record<string, string | undefined>) => {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  setEnv(env);
  t.after(() => setEnv(previous));
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "log", () => {});
  if (opts.now) t.mock.timers.enable({ apis: ["Date"], now: new Date(opts.now) });

  const state = {
    tables: { ...opts.tables } as Record<string, Row[]>,
    missingTables: new Set(opts.missingTables),
    missingColumns: opts.missingColumns ?? [],
    posts: [] as BufferPost[],
    mails: [] as Mail[],
    aiCalls: [] as string[],
    /** Respuesta de Buffer por canal. */
    buffer: (_channelId: string): Response | Promise<Response> => bufferOk(),
    resend: (_mail: Mail): Response => Response.json({ id: "email" }),
    ai: (): Response => Response.json({ choices: [{ message: { content: JSON.stringify(AI_NOTE) } }] }),
    alerts: () => state.mails.filter((mail) => mail.to === NOTIFY),
    rows: (table: string) => (state.tables[table] ??= []),
    advance: (ms: number) => t.mock.timers.setTime(Date.now() + ms),
  };

  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = typeof init?.body === "string" && init.body ? JSON.parse(init.body) : null;

    if (url.origin === "https://api.buffer.com") {
      const post = body.variables.input;
      state.posts.push({
        channelId: post.channelId,
        text: post.text,
        imageUrl: post.assets?.[0].image.url,
        metadata: post.metadata,
      });
      return state.buffer(post.channelId);
    }
    if (url.origin === "https://api.resend.com") {
      state.mails.push(body);
      return state.resend(body);
    }
    if (url.origin === "https://openrouter.ai") {
      state.aiCalls.push(body.messages[1].content);
      return state.ai();
    }
    assert.equal(url.origin, "http://supabase.test", `Unexpected fetch: ${url}`);
    return supabase(url, init, body);
  });

  function supabase(url: URL, init: RequestInit | undefined, body: any): Response {
    const user = /^\/auth\/v1\/admin\/users\/(.+)$/.exec(url.pathname);
    if (user) return Response.json({ id: user[1], email: `${user[1]}@example.test` });

    const rpc = /^\/rest\/v1\/rpc\/(.+)$/.exec(url.pathname);
    if (rpc) {
      if (rpc[1] === "admin_pick_winner") {
        for (const user_id of body.p_winner_ids) state.rows("showcase_winners").push({ id: `w-${user_id}`, user_id, week: body.p_week });
      }
      return Response.json(1);
    }

    const table = url.pathname.replace("/rest/v1/", "");
    if (state.missingTables.has(table)) {
      return Response.json({ code: "PGRST205", message: `Could not find the table 'public.${table}'` }, { status: 404 });
    }
    const missing = state.missingColumns.find((column) => (url.search + JSON.stringify(body)).includes(column));
    if (missing) {
      return Response.json({ code: "PGRST204", message: `Could not find the '${missing}' column` }, { status: 400 });
    }

    const headers = new Headers(init?.headers);
    const respond = (rows: Row[], status = 200) => {
      if (headers.get("Accept") !== "application/vnd.pgrst.object+json") return Response.json(rows, { status });
      return rows.length === 1
        ? Response.json(rows[0], { status })
        : Response.json({ code: "PGRST116", message: "0 rows", details: "The result contains 0 rows" }, { status: 406 });
    };

    if (init?.method === "POST") {
      const added: Row[] = [];
      for (const row of Array.isArray(body) ? body : [body]) {
        const unique = UNIQUE[table];
        if (unique && state.rows(table).some((other) => unique.every((column) => other[column] === row[column]))) {
          return Response.json({ code: "23505", message: "duplicate key value" }, { status: 409 });
        }
        const saved = { id: `${table}-${state.rows(table).length + 1}`, ...row };
        if (table === "builder_interviews") saved.invited_at ??= new Date().toISOString();
        state.rows(table).push(saved);
        added.push(saved);
      }
      return respond(added, 201);
    }

    let rows = state.rows(table).filter((row) => matches(row, url.searchParams));
    if (init?.method === "PATCH") {
      for (const row of rows) Object.assign(row, body);
      return respond(rows);
    }
    const order = url.searchParams.get("order");
    if (order) {
      const [column, direction] = order.split(".");
      rows = [...rows].sort((a, b) => (a[column] < b[column] ? -1 : 1) * (direction === "desc" ? -1 : 1));
    }
    const limit = url.searchParams.get("limit");
    return respond((limit ? rows.slice(0, Number(limit)) : rows).map((row) => ({ ...row })));
  }

  return state;
}

function matches(row: Row, params: URLSearchParams): boolean {
  return Array.from(params).every(([column, filter]) => {
    if (["select", "order", "limit", "columns", "on_conflict"].includes(column)) return true;
    const value = row[column] ?? null;
    const [op, ...rest] = filter.split(".");
    const arg = rest.join(".");
    if (op === "eq") return String(value) === arg;
    if (op === "neq") return value !== null && String(value) !== arg;
    if (op === "is") return value === null;
    if (op === "not" && arg === "is.null") return value !== null;
    if (op === "in") return arg.slice(1, -1).split(",").map((v) => v.replace(/^"|"$/g, "")).includes(String(value));
    if (value === null) return false;
    const [left, right] = typeof value === "number" ? [value, Number(arg)] : [String(value), arg];
    if (op === "gte") return left >= right;
    if (op === "lte") return left <= right;
    if (op === "lt") return left < right;
    return assert.fail(`Unexpected filter: ${column}=${filter}`);
  });
}

export const AI_NOTE = {
  blogTitle: "La nota",
  blogExcerpt: "Excerpt",
  blogTags: ["builder-de-la-semana"],
  blogMarkdown: "# Nota",
  linkedinPost: "LinkedIn aprobado",
  twitterPost: "Tweet aprobado",
  instagramCaption: "Caption aprobada",
  instagramCarouselPrompt: "carousel",
  instagramStoryPrompt: "story",
};

export function cronRequest(path: string): NextRequest {
  return new NextRequest(`http://localhost${path}`, { headers: { authorization: "Bearer cron-test-secret" } });
}
