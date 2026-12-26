import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { JSDOM } from "jsdom";
import { NextIntlClientProvider } from "next-intl";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { LaunchOnHuevsiteModal } from "@/components/dashboard/LaunchOnHuevsiteModal";
import es from "@/messages/es.json";

const FREE_SLOT = { used: 0, limit: 1, launchWeek: "2026-W52", nextAvailableAt: null, existingLaunchId: null };
const USED_SLOT = { ...FREE_SLOT, used: 1, nextAvailableAt: "2026-12-28T00:00:00.000Z", existingLaunchId: "launch-1" };

async function openModal(t: TestContext, respond: (method: string) => Response) {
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
  const posts: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "POST") posts.push(String(input));
    return respond(init?.method ?? "GET");
  });
  await act(async () => root.render(createElement(NextIntlClientProvider, {
    locale: "es",
    timeZone: "UTC",
    messages: { dashboard: es.dashboard, shared: es.shared } as never,
    children: createElement(LaunchOnHuevsiteModal, { open: true, onClose() {}, blockId: "block", title: "Ship", isPro: true }),
  })));
  const buttons = () => Array.from(container.querySelectorAll("button"));
  return { container, posts, submit: () => buttons()[buttons().length - 1] };
}

test("with the slot free, the modal explains the rule and lets the builder launch", async (t) => {
  const { container, submit } = await openModal(t, () => Response.json({ weeklyQuota: FREE_SLOT }));
  assert.match(container.textContent!, /1 producto por semana/);
  assert.equal(submit().disabled, false);
  assert.equal(submit().textContent?.trim(), es.dashboard.projects.launchConfirm);
});

test("with the slot used, the modal shows when to come back, links the build and blocks the submit", async (t) => {
  const { container, submit, posts } = await openModal(t, () => Response.json({ weeklyQuota: USED_SLOT }));
  assert.match(container.querySelector('[role="status"]')!.textContent!, /lunes 28 de diciembre/);
  assert.ok(container.querySelector('a[href="/feed?launch=launch-1"]'));
  assert.equal(submit().disabled, true);
  await act(async () => submit().click());
  assert.deepEqual(posts, []);
});

test("a 429 from the server lands on the same used-slot state", async (t) => {
  const { container, submit, posts } = await openModal(t, (method) => method === "POST"
    ? Response.json({ error: "x", code: "WEEKLY_LAUNCH_LIMIT", launchWeek: "2026-W52", nextAvailableAt: USED_SLOT.nextAvailableAt, existingLaunchId: "launch-1" }, { status: 429 })
    : Response.json({ error: "server_error" }, { status: 500 }));
  assert.equal(submit().disabled, false, "a failed quota lookup does not lock the form");
  await act(async () => submit().click());
  assert.equal(posts.length, 1);
  assert.match(container.textContent!, /lunes 28 de diciembre/);
  assert.ok(container.querySelector('a[href="/feed?launch=launch-1"]'));
  assert.equal(submit().disabled, true);
});
