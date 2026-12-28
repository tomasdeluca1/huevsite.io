import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

type Row = Record<string, any>;

type FakeDb = {
  showcase_winners: Row[];
  blog_posts: Row[];
  blocks: Row[];
  builder_interviews: Row[];
  profiles: Row[];
  emails: { id: string; email: string }[];
};

type FakeTable = Exclude<keyof FakeDb, "emails">;

function createFakeDb(overrides: Partial<FakeDb> = {}): FakeDb {
  return {
    showcase_winners: [],
    blog_posts: [],
    blocks: [],
    builder_interviews: [],
    profiles: [
      {
        id: "user-1",
        username: "giannidona",
        name: "Gianni",
        tagline: "builder",
        location: "AR",
        github_handle: null,
        image: null,
      },
    ],
    emails: [{ id: "user-1", email: "gianni@example.test" }],
    ...overrides,
  };
}

class FakeQuery {
  private filters: Array<(row: Row) => boolean> = [];
  private op: "select" | "insert" | "update" = "select";
  private payload: any;
  private want: "many" | "maybe" | "one" = "many";
  private returning = false;
  private orderCol?: string;
  private orderAsc = true;
  private limitN?: number;

  constructor(
    private table: FakeTable,
    private db: FakeDb,
  ) {}

  select(_cols?: string) {
    if (this.op === "insert" || this.op === "update") this.returning = true;
    return this;
  }

  insert(payload: any) {
    this.op = "insert";
    this.payload = payload;
    return this;
  }

  update(payload: any) {
    this.op = "update";
    this.payload = payload;
    return this;
  }

  eq(col: string, val: any) {
    this.filters.push((row) => row[col] === val);
    return this;
  }

  neq(col: string, val: any) {
    this.filters.push((row) => row[col] !== val);
    return this;
  }

  is(col: string, val: any) {
    this.filters.push((row) => row[col] === val);
    return this;
  }

  in(col: string, vals: any[]) {
    this.filters.push((row) => vals.includes(row[col]));
    return this;
  }

  not(col: string, op: string, val: any) {
    if (op === "is" && val === null) {
      this.filters.push((row) => row[col] != null);
    }
    return this;
  }

  gte(col: string, val: any) {
    this.filters.push((row) => row[col] >= val);
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orderCol = col;
    this.orderAsc = opts?.ascending !== false;
    return this;
  }

  limit(n: number) {
    this.limitN = n;
    return this;
  }

  maybeSingle() {
    this.want = "maybe";
    return this.execute();
  }

  single() {
    this.want = "one";
    return this.execute();
  }

  then(resolve: (value: any) => any, reject?: (reason: any) => any) {
    return this.execute().then(resolve, reject);
  }

  private rows(): Row[] {
    let rows = this.db[this.table].filter((row) => this.filters.every((fn) => fn(row)));
    if (this.orderCol) {
      const col = this.orderCol;
      rows = [...rows].sort((a, b) => {
        if (a[col] === b[col]) return 0;
        const cmp = a[col] > b[col] ? 1 : -1;
        return this.orderAsc ? cmp : -cmp;
      });
    }
    if (this.limitN != null) rows = rows.slice(0, this.limitN);
    return rows;
  }

  private async execute() {
    if (this.op === "insert") {
      const incoming = Array.isArray(this.payload) ? this.payload : [this.payload];
      const inserted = incoming.map((row, i) => ({
        id: row.id || `${String(this.table)}-${this.db[this.table].length + i + 1}`,
        invited_at: row.invited_at || new Date().toISOString(),
        ...row,
      }));
      this.db[this.table].push(...inserted);
      const data = this.want === "many" && !this.returning ? inserted : inserted[0];
      if (this.want === "many" && !this.returning) {
        return { data: null, error: null };
      }
      return { data: this.returning || this.want !== "many" ? data : inserted, error: null };
    }

    if (this.op === "update") {
      const matched = this.rows();
      for (const row of matched) Object.assign(row, this.payload);
      return { data: this.returning ? matched : null, error: null };
    }

    const rows = this.rows();
    if (this.want === "maybe") {
      return { data: rows[0] ?? null, error: null };
    }
    if (this.want === "one") {
      if (!rows[0]) return { data: null, error: { message: "not found" } };
      return { data: rows[0], error: null };
    }
    return { data: rows, error: null };
  }
}

function createFakeSupabase(db: FakeDb) {
  return {
    from(table: FakeTable) {
      return new FakeQuery(table, db);
    },
    auth: {
      admin: {
        async getUserById(id: string) {
          const found = db.emails.find((row) => row.id === id);
          return { data: { user: found ? { email: found.email } : null }, error: null };
        },
      },
    },
  };
}

function restoreEnv(t: TestContext, keys: string[]) {
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

function configureEnv(t: TestContext) {
  restoreEnv(t, [
    "RESEND_API_KEY",
    "NOTIFY_EMAIL",
    "NEXT_PUBLIC_SITE_URL",
    "NEXT_PUBLIC_SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "CRON_SECRET",
  ]);
  process.env.RESEND_API_KEY = "re_test_winner_email";
  process.env.NEXT_PUBLIC_SITE_URL = "https://huevsite.io";
  delete process.env.NOTIFY_EMAIL;
}

function mockNetwork(
  t: TestContext,
  opts: { resend?: "ok" | "fail" } = {},
) {
  const calls: { url: string; body: string }[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = typeof init?.body === "string" ? init.body : "";
    calls.push({ url, body });

    if (url.startsWith("https://api.resend.com/")) {
      if (opts.resend === "fail") {
        return Response.json(
          { name: "validation_error", message: "Invalid `to` field", statusCode: 422 },
          { status: 422 },
        );
      }
      return Response.json({ id: "email_123" });
    }

    assert.fail(`Unexpected fetch: ${url}`);
  });
  return calls;
}

const PROFILE = {
  id: "user-1",
  username: "giannidona",
  name: "Gianni",
};

// mockNetwork falla ante cualquier URL que no sea Resend, así que estos tests
// también prueban que elegir al ganador no llama a la IA.
test("elegir al ganador crea la invitación y manda WinnerEmail, sin armar ninguna nota", async (t) => {
  configureEnv(t);
  const db = createFakeDb();
  const calls = mockNetwork(t, { resend: "ok" });
  const { processWinnerForWeek } = await import("./bdls-content-pipeline");

  const result = await processWinnerForWeek(createFakeSupabase(db), {
    profile: PROFILE,
    week: "2026-W51",
    sendEmail: true,
  });

  assert.equal(db.builder_interviews.length, 1);
  assert.equal(db.builder_interviews[0].builder_username, "giannidona");
  assert.equal(db.builder_interviews[0].status, "invited");
  assert.ok(db.builder_interviews[0].token);
  assert.equal(db.builder_interviews[0].intro_who_are_you, undefined);
  assert.equal(db.builder_interviews[0].generated_blog_markdown, undefined);
  assert.equal(db.blog_posts.length, 0);
  assert.equal(result.interviewId, db.builder_interviews[0].id);
  assert.ok(result.formUrl?.includes(db.builder_interviews[0].token));
  assert.equal(result.emailSent, true);
  assert.equal(
    calls.some((call) => call.url.startsWith("https://api.resend.com/emails")),
    true,
  );
});

test("si Resend devuelve { error } no reporta sent: true", async (t) => {
  configureEnv(t);
  const db = createFakeDb();
  mockNetwork(t, { resend: "fail" });
  const { processWinnerForWeek } = await import("./bdls-content-pipeline");

  const result = await processWinnerForWeek(createFakeSupabase(db), {
    profile: PROFILE,
    week: "2026-W51",
    sendEmail: true,
  });

  assert.equal(result.emailSent, false);
  assert.match(String(result.emailError), /Invalid `to` field/);
});

test("el ganador manual dispara WinnerEmail", async (t) => {
  configureEnv(t);
  const db = createFakeDb();
  const calls = mockNetwork(t, { resend: "ok" });
  const { processManualShowcaseWinner } = await import("./bdls-content-pipeline");

  const result = await processManualShowcaseWinner(createFakeSupabase(db), {
    userId: "user-1",
    week: "2026-W51",
  });

  assert.equal(result.emailSent, true);
  assert.equal(db.builder_interviews.length, 1);
  assert.equal(
    calls.some((call) => call.url.startsWith("https://api.resend.com/emails")),
    true,
  );
});

test("el ganador manual no duplica la invitación si ya existía para esa semana", async (t) => {
  configureEnv(t);
  const db = createFakeDb({
    builder_interviews: [
      {
        id: "interview-existing",
        token: "existing-token",
        builder_username: "giannidona",
        status: "invited",
        expires_at: new Date(Date.now() + 86400000).toISOString(),
        invited_at: new Date().toISOString(),
      },
    ],
  });
  mockNetwork(t, { resend: "ok" });
  const { processManualShowcaseWinner } = await import("./bdls-content-pipeline");

  const result = await processManualShowcaseWinner(createFakeSupabase(db), {
    userId: "user-1",
    week: "2026-W51",
  });

  assert.equal(db.builder_interviews.length, 1);
  assert.equal(db.builder_interviews[0].token, "existing-token");
  assert.equal(result.formUrl, "https://huevsite.io/builder-de-la-semana/existing-token");
  assert.equal(result.emailSent, true);
});

test("una entrevista abierta de un ciclo anterior no se reusa", async (t) => {
  configureEnv(t);
  const db = createFakeDb({
    builder_interviews: [
      {
        id: "interview-old",
        token: "old-token",
        builder_username: "giannidona",
        status: "ready",
        expires_at: new Date(Date.now() + 86400000).toISOString(),
        invited_at: new Date(Date.now() - 21 * 86400000).toISOString(),
      },
    ],
  });
  mockNetwork(t);
  const { processManualShowcaseWinner } = await import("./bdls-content-pipeline");
  const result = await processManualShowcaseWinner(createFakeSupabase(db), { userId: "user-1", week: "2026-W51" });
  assert.equal(db.builder_interviews.length, 2);
  assert.doesNotMatch(result.formUrl!, /old-token/);
});
