import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import { NextIntlClientProvider } from "next-intl";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { Simulate } from "react-dom/test-utils";
import { LaunchOnHuevsiteModal } from "@/components/dashboard/LaunchOnHuevsiteModal";
import type { CreateProjectResult, LaunchTarget, ProjectDraft } from "@/lib/launch-submission";
import type { ProjectBlockData } from "@/lib/profile-types";
import es from "@/messages/es.json";

const copy = es.dashboard.submitBuild;

const project = (id: string, extra: Partial<ProjectBlockData> = {}): ProjectBlockData => ({
  id, type: "project", order: 0, col_span: 1, row_span: 2, visible: true,
  title: id, description: "", link: `https://${id}.dev`, stack: [], ...extra,
});

const NEXT_MONDAY = "2027-01-04T00:00:00.000Z"; // la hora de los tests es el miércoles 30/12, 2026-W53
const open = { used: 0, limit: 1, blockedBy: null, nextAvailableAt: null, existingLaunchId: null, launch: null };
const FREE_SLOT = {
  isPro: true,
  launchedBlockIds: [] as string[],
  weeklyQuota: { ...open, launchWeek: "2026-W53", startsAt: "2026-12-28T00:00:00.000Z" },
  nextWeekQuota: { ...open, launchWeek: "2027-W01", startsAt: NEXT_MONDAY },
};
const ship = { id: "launch-1", title: "Ship", link: "https://ship.dev", faviconUrl: "", upvoteCount: 7, scheduledFor: null };
const later = { id: "launch-2", title: "Later", link: "https://later.dev", faviconUrl: "", upvoteCount: 0, scheduledFor: NEXT_MONDAY };
/** Esta semana usada, la próxima libre. */
const USED_SLOT = {
  ...FREE_SLOT,
  launchedBlockIds: ["ship"],
  weeklyQuota: { ...FREE_SLOT.weeklyQuota, used: 1, blockedBy: "weekly_limit", nextAvailableAt: NEXT_MONDAY, existingLaunchId: "launch-1", launch: ship },
};
const NEXT_USED = { ...FREE_SLOT.nextWeekQuota, used: 1, blockedBy: "weekly_limit", nextAvailableAt: "2027-01-11T00:00:00.000Z", existingLaunchId: "launch-2", launch: later };
const BOTH_USED = {
  ...USED_SLOT,
  weeklyQuota: { ...USED_SLOT.weeklyQuota, nextAvailableAt: "2027-01-11T00:00:00.000Z" },
  nextWeekQuota: NEXT_USED,
};

type Call = { url: string; method: string; body: any };
type Options = {
  respond: (call: Call, calls: Call[]) => Response;
  blocks?: ProjectBlockData[];
  initialBlockId?: string;
  initialTarget?: LaunchTarget;
  atBlockLimit?: boolean;
  onCreateProject?: (draft: ProjectDraft) => Promise<CreateProjectResult>;
};

async function openModal(t: TestContext, { respond, blocks = [project("ship")], onCreateProject = async () => ({ ok: false, error: "generic" }), ...props }: Options) {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-30T12:00:00.000Z") });
  const { window } = new JSDOM("<main></main>", { url: "http://localhost/dashboard" });
  const restore = Object.entries({
    window, self: window, document: window.document, navigator: window.navigator, IS_REACT_ACT_ENVIRONMENT: true,
  }).map(([key, value]) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    return () => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    };
  });
  const container = window.document.querySelector("main")!;
  const root = createRoot(container);
  t.after(async () => {
    await act(async () => root.unmount());
    window.close();
    restore.forEach((fn) => fn());
  });
  const calls: Call[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const call = { url: String(input), method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : null };
    calls.push(call);
    return respond(call, calls);
  });
  let closed = 0;
  await act(async () => root.render(createElement(NextIntlClientProvider, {
    locale: "es",
    timeZone: "UTC",
    messages: { dashboard: es.dashboard, shared: es.shared } as never,
    children: createElement(LaunchOnHuevsiteModal, { open: true, onClose: () => { closed++; }, blocks, onCreateProject, ...props }),
  })));

  const button = (label: string) => Array.from(container.querySelectorAll("button")).find((el) => el.textContent?.includes(label));
  return {
    container,
    calls,
    text: () => container.textContent!,
    button,
    click: async (label: string) => {
      const el = button(label);
      assert.ok(el, `Expected a "${label}" button in: ${container.textContent}`);
      await act(async () => el.click());
    },
    radio: (value: LaunchTarget) => container.querySelector(`input[type="radio"][value="${value}"]`) as HTMLInputElement,
    choose: async (value: LaunchTarget) => {
      await act(async () => (container.querySelector(`input[type="radio"][value="${value}"]`) as HTMLInputElement).click());
    },
    type: async (selector: string, value: string) => {
      const input = container.querySelector(selector) as HTMLInputElement;
      assert.ok(input, selector);
      await act(async () => { input.value = value; Simulate.change(input); });
    },
    submitForm: async () => { await act(async () => Simulate.submit(container.querySelector("form")!)); },
    posts: (path: string) => calls.filter((call) => call.method === "POST" && call.url === path),
    closed: () => closed,
  };
}

test("with the slot free: pick a project, one confirmation, done with share options", async (t) => {
  const { text, click, posts, container } = await openModal(t, {
    respond: ({ method }) => Response.json(method === "POST" ? { ok: true, launchId: "launch-9" } : FREE_SLOT),
  });
  assert.match(text(), /Paso 1 de 2/);
  await click("ship");
  assert.match(text(), /Paso 2 de 2/);
  assert.match(text(), /1 build por builder por semana/);
  assert.equal(text().includes(copy.ruleFree), false, "the monthly cap is only for Free");
  await click(copy.confirm);
  assert.deepEqual(posts("/api/launches").map((call) => call.body), [{ blockId: "ship" }], "no week is sent: it joins the current one");
  assert.ok(text().includes(copy.doneTitle));
  assert.ok(container.querySelector('a[href="/feed?launch=launch-9"]'));
  assert.ok(container.querySelector('a[href^="https://x.com/intent/tweet"]'));
});

test("with this week used there is no form: the build, its votes, share and the offer to schedule", async (t) => {
  const { container, text, button } = await openModal(t, { respond: () => Response.json(USED_SLOT), initialBlockId: "other", blocks: [project("ship"), project("other")] });
  assert.ok(text().includes(copy.usedWeekTitle));
  assert.match(text(), /Ship/);
  assert.match(text(), /7 votos/);
  assert.match(text(), /lunes 4 de enero/);
  assert.ok(button(copy.scheduleCta));
  assert.ok(container.querySelector('img[src*="ship.dev"]'), "the build shows its favicon");
  assert.ok(container.querySelector('a[href="/feed?launch=launch-1"]'));
  assert.ok(container.querySelector('a[href^="https://x.com/intent/tweet"]'));
  assert.ok(button("Copiar"));
  assert.equal(container.querySelector("form, input"), null);
  assert.equal(button(copy.confirm), undefined);
});

test("this week used: scheduling for next Monday sends that week and ends without share links", async (t) => {
  const { click, text, posts, radio, container, button } = await openModal(t, {
    blocks: [project("ship"), project("other")],
    respond: ({ method }) => Response.json(
      method === "POST" ? { ok: true, launchId: "launch-2", week: "2027-W01", scheduled: true, startsAt: NEXT_MONDAY } : USED_SLOT),
  });
  await click(copy.scheduleCta);
  assert.match(text(), /Este build se publica el lunes 4 de enero/);
  await click("other");
  assert.deepEqual([radio("this").disabled, radio("next").checked], [true, true]);
  assert.ok(text().includes(copy.whenUsed));
  assert.equal(button("Postular"), undefined);
  await click(copy.confirmNext);
  assert.deepEqual(posts("/api/launches").map((call) => call.body), [{ blockId: "other", week: "2027-W01" }]);
  assert.ok(text().includes(copy.doneScheduledTitle));
  assert.match(text(), /Agendado para el lunes 4 de enero/);
  assert.equal(container.querySelector('a[href^="/feed"], a[href^="https://x.com"]'), null, "nothing to share or vote yet");
});

test("with both weeks open the builder chooses, and this week is the default", async (t) => {
  const { click, choose, radio, text, posts } = await openModal(t, {
    initialBlockId: "ship",
    respond: ({ method }) => Response.json(method === "POST" ? { ok: true, launchId: "l", scheduled: true, startsAt: NEXT_MONDAY } : FREE_SLOT),
  });
  assert.deepEqual([radio("this").checked, radio("next").checked], [true, false]);
  assert.ok(text().includes(copy.confirmBody));
  await choose("next");
  assert.equal(text().includes(copy.confirmBody), false);
  assert.match(text(), /Se publica solo el lunes 4 de enero/);
  await click(copy.confirmNext);
  assert.deepEqual(posts("/api/launches")[0].body, { blockId: "ship", week: "2027-W01" });
});

test("with both weeks used it says so, shows both builds and offers no form", async (t) => {
  const { text, container, button } = await openModal(t, { respond: () => Response.json(BOTH_USED), initialTarget: "next" });
  assert.ok(text().includes(copy.usedBothTitle));
  assert.match(text(), /7 votos/);
  assert.match(text(), /Later\s*Agendado para el lunes 4 de enero/);
  assert.match(text(), /lunes 11 de enero/);
  assert.equal(button(copy.scheduleCta), undefined);
  assert.equal(container.querySelector("form, input"), null);
  assert.equal(container.querySelector('a[href="/feed?launch=launch-2"]'), null, "the scheduled build has no public link");
});

test("next week used and this one open: the owner sees the scheduled build and can only pick this week", async (t) => {
  const { text, click, radio } = await openModal(t, { respond: () => Response.json({ ...FREE_SLOT, nextWeekQuota: NEXT_USED }), initialTarget: "next" });
  assert.match(text(), /Later ya está agendado para el lunes 4 de enero/);
  await click("ship");
  assert.deepEqual([radio("this").checked, radio("next").disabled], [true, true]);
});

test("losing next week while confirming falls back to this week and says it, without submitting", async (t) => {
  const { click, choose, radio, container, posts } = await openModal(t, {
    initialBlockId: "ship",
    respond: ({ method }, calls) => method === "POST"
      ? Response.json({ error: "x", code: "WEEKLY_LAUNCH_LIMIT" }, { status: 429 })
      : Response.json(calls.length > 1 ? { ...FREE_SLOT, nextWeekQuota: NEXT_USED } : FREE_SLOT),
  });
  await choose("next");
  await click(copy.confirmNext);
  assert.equal(container.querySelector('[role="alert"]')?.textContent, copy.errorNextTaken);
  assert.deepEqual([radio("this").checked, radio("next").disabled], [true, true]);
  assert.equal(posts("/api/launches").length, 1);
});

test("the Free monthly cap says so, with the date and the way to Pro", async (t) => {
  const { container, text } = await openModal(t, {
    respond: () => Response.json({
      ...USED_SLOT,
      isPro: false,
      weeklyQuota: { ...USED_SLOT.weeklyQuota, blockedBy: "monthly_limit", nextAvailableAt: "2027-01-01T00:00:00.000Z" },
      nextWeekQuota: { ...FREE_SLOT.nextWeekQuota, blockedBy: "monthly_limit", nextAvailableAt: "2027-01-01T00:00:00.000Z", existingLaunchId: "launch-1", launch: ship },
    }),
  });
  assert.ok(text().includes(copy.usedMonthTitle));
  assert.match(text(), /viernes 1 de enero/);
  assert.ok(container.querySelector('a[href="/precios"]'));
  assert.equal(container.querySelector("form, input"), null);
});

test("opened from a project it goes straight to the confirmation", async (t) => {
  const { text } = await openModal(t, { respond: () => Response.json({ ...FREE_SLOT, isPro: false }), initialBlockId: "ship" });
  assert.match(text(), /Paso 2 de 2/);
  assert.ok(text().includes(copy.ruleFree));
});

test("projects the server would reject cannot be picked", async (t) => {
  const { button, text } = await openModal(t, {
    respond: () => Response.json({ ...FREE_SLOT, launchedBlockIds: ["old"] }),
    blocks: [project("old"), project("nolink", { link: "" })],
    initialBlockId: "old",
  });
  assert.match(text(), /Paso 1 de 2/);
  assert.equal(button("old"), undefined);
  assert.equal(button("nolink"), undefined);
  assert.ok(text().includes(copy.projectLaunched));
  assert.ok(text().includes(copy.projectNeedsLink));
});

test("a new link is analyzed, edited, saved with its favicon and then submitted", async (t) => {
  const drafts: ProjectDraft[] = [];
  const { click, type, submitForm, text, posts, container } = await openModal(t, {
    blocks: [],
    respond: ({ url }) => Response.json(
      url === "/api/projects/analyze" ? { url: "https://new.dev/", title: "New", description: "Old text", imageUrl: "", faviconUrl: "https://new.dev/apple-touch-icon.png", reachable: true }
        : url === "/api/launches" ? { ok: true, launchId: "launch-2" } : FREE_SLOT),
    onCreateProject: async (draft) => { drafts.push(draft); return { ok: true, project: project("block-new", draft) }; },
  });
  await type("input", "new.dev");
  await submitForm();
  assert.ok(container.querySelector('img[src="https://new.dev/apple-touch-icon.png"]'));
  await type('input[type="text"]', "New name");
  await type("textarea", "What it does");
  await submitForm();
  assert.deepEqual(drafts, [{ link: "https://new.dev/", title: "New name", description: "What it does", imageUrl: "", faviconUrl: "https://new.dev/apple-touch-icon.png" }]);
  assert.match(text(), /Paso 2 de 2/);
  assert.match(text(), /New name/);
  assert.equal(posts("/api/launches").length, 0, "nothing is submitted before the confirmation");
  await click(copy.confirm);
  assert.deepEqual(posts("/api/launches")[0].body, { blockId: "block-new" });
});

test("a full profile is told about the block limit instead of getting the new-link form", async (t) => {
  const { text, container, button } = await openModal(t, { respond: () => Response.json(FREE_SLOT), atBlockLimit: true });
  assert.ok(text().includes(copy.blockLimit));
  assert.equal(container.querySelector("input"), null);
  assert.ok(button("ship"), "existing projects can still be submitted");
});

test("if saving hits the block limit the draft stays and says why", async (t) => {
  const { type, submitForm, container } = await openModal(t, {
    blocks: [],
    respond: ({ method }) => Response.json(method === "POST" ? { url: "https://new.dev/", title: "New", reachable: true } : FREE_SLOT),
    onCreateProject: async () => ({ ok: false, error: "block_limit" }),
  });
  await type("input", "new.dev");
  await submitForm();
  await submitForm();
  assert.equal(container.querySelector('[role="alert"]')?.textContent, copy.blockLimit);
  assert.equal((container.querySelector('input[type="text"]') as HTMLInputElement).value, "New");
});

test("losing the slot between opening and confirming lands on the used-slot card", async (t) => {
  const { click, text, container } = await openModal(t, {
    initialBlockId: "ship",
    respond: ({ method }, calls) => method === "POST"
      ? Response.json({ error: "x", code: "WEEKLY_LAUNCH_LIMIT", nextAvailableAt: NEXT_MONDAY, existingLaunchId: "launch-1" }, { status: 429 })
      : Response.json(calls.length > 1 ? USED_SLOT : FREE_SLOT),
  });
  await click(copy.confirm);
  assert.ok(text().includes(copy.usedWeekTitle));
  assert.match(text(), /7 votos/);
  assert.equal(container.querySelector('[role="alert"]'), null);
});

test("if the slot lookup fails the builder can still try, and the limits from the server are understood", async (t) => {
  for (const [status, body, title] of [
    [429, { error: "x", code: "WEEKLY_LAUNCH_LIMIT", nextAvailableAt: NEXT_MONDAY, existingLaunchId: "launch-1" }, copy.usedWeekTitle],
    [403, { error: "monthly_limit" }, copy.usedMonthTitle],
  ] as const) {
    await t.test(String(status), async (t) => {
      const { click, text } = await openModal(t, {
        initialBlockId: "ship",
        respond: ({ method }) => method === "POST" ? Response.json(body, { status }) : Response.json({ error: "server_error" }, { status: 500 }),
      });
      await click(copy.confirm);
      assert.ok(text().includes(title));
    });
  }
});

test("a generic failure keeps the confirmation on screen to retry", async (t) => {
  const { click, container, button } = await openModal(t, {
    initialBlockId: "ship",
    respond: ({ method }) => method === "POST" ? Response.json({ error: "server_error" }, { status: 500 }) : Response.json(FREE_SLOT),
  });
  await click(copy.confirm);
  assert.equal(container.querySelector('[role="alert"]')?.textContent, copy.errorGeneric);
  assert.equal(button(copy.confirm)?.disabled, false);
});

test("Escape closes and the dialog takes the focus when it opens", async (t) => {
  const { container, closed } = await openModal(t, { respond: () => Response.json(FREE_SLOT) });
  const document = container.ownerDocument;
  assert.equal(document.activeElement, container.querySelector('[role="dialog"]'));
  await act(async () => document.dispatchEvent(new document.defaultView!.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
  assert.equal(closed(), 1);
});
