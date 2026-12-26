import assert from "node:assert/strict";
import { test } from "node:test";
import type { BlockData, ProjectBlockData } from "@/lib/profile-types";
import { findProjectByUrl, hasLaunchIntent, submittableProjects, withoutLaunchIntent, SUBMIT_BUILD_HREF } from "./launch-submission";

const project = (id: string, extra: Partial<ProjectBlockData> = {}): ProjectBlockData => ({
  id, type: "project", order: 0, col_span: 1, row_span: 2, visible: true,
  title: id, description: "", link: `https://${id}.dev`, stack: [], ...extra,
});

test("only live projects are offered, and the ones the server would reject go last with their reason", () => {
  const blocks = [
    project("done"),
    project("nolink", { link: "" }),
    project("mail", { link: "mailto:hi@x.dev" }),
    project("ok"),
    project("archived", { archived: true }),
    project("hidden", { visible: false }),
    project("temp-project-1"),
    { id: "hero", type: "hero" } as BlockData,
  ];
  assert.deepEqual(
    submittableProjects(blocks, ["done"]).map(({ project: p, state }) => [p.id, state]),
    [["ok", "ready"], ["nolink", "needs_link"], ["mail", "needs_link"], ["done", "launched"]],
  );
});

test("pasting the link of an existing project finds it instead of duplicating it", () => {
  const items = submittableProjects([project("foo", { link: "https://www.foo.com/" }), project("app", { link: "https://foo.com/app" })], []);
  assert.equal(findProjectByUrl(items, "foo.com")?.project.id, "foo");
  assert.equal(findProjectByUrl(items, "http://foo.com/app/?ref=x")?.project.id, "app");
  assert.equal(findProjectByUrl(items, "https://bar.com"), undefined);
  assert.equal(findProjectByUrl(items, "   "), undefined);
});

test("the ?launch=1 intent is read once and removed without touching the rest of the URL", () => {
  assert.equal(SUBMIT_BUILD_HREF, "/dashboard?launch=1");
  assert.equal(hasLaunchIntent("?launch=1"), true);
  assert.equal(hasLaunchIntent("?launch=f3eb3815"), false);
  assert.equal(hasLaunchIntent(""), false);
  assert.equal(withoutLaunchIntent("https://huevsite.io/dashboard?launch=1"), "/dashboard");
  assert.equal(withoutLaunchIntent("https://huevsite.io/dashboard?tab=stats&launch=1#x"), "/dashboard?tab=stats#x");
});
