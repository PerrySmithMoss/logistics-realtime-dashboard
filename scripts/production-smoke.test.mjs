import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { profile, verifyDeployment } from "./production-smoke.mjs";

const revision = "a".repeat(40);
const deployment = "https://fleet-dashboard-fixture-perrysmithmoss-projects.vercel.app";
const hostname = new URL(deployment).hostname;
const healthBody = "{\"success\":true,\"data\":{\"status\":\"UP\"}}";

test("web release headers participate in the build cache key", () => {
  const config = JSON.parse(readFileSync(new URL("../turbo.json", import.meta.url), "utf8"));
  assert.ok(config.tasks.build.env.includes("VERCEL_GIT_COMMIT_SHA"));
  assert.ok(config.tasks.build.env.includes("VERCEL_URL"));
});

function responses(overrides = {}) {
  return async (url, options) => {
    assert.equal(options.redirect, "manual");
    assert.equal(options.cache, "no-store");
    if (profile.health.some(([origin, path]) => url.origin === origin && url.pathname === path)) {
      return new Response(healthBody, {
        status: overrides.apiStatus ?? 200,
        headers: { "x-app-revision": overrides.apiRevision ?? revision },
      });
    }
    const marker = profile.pages.find(([path]) => path === url.pathname)?.[1];
    assert.ok(marker);
    if (profile.protectedDeployment) assert.equal(url.origin, profile.publicOrigin);
    else assert.ok([profile.publicOrigin, deployment].includes(url.origin));
    return new Response(overrides.body ?? marker, {
      headers: {
        "x-app-revision": overrides.webRevision ?? revision,
        "x-app-deployment": overrides.webDeployment ?? hostname,
      },
    });
  };
}

test("verified public web journey and API health identify the selected deployment", async () => {
  assert.deepEqual(await verifyDeployment(profile, deployment, revision, responses()), {
    result: "passed", revision, deploymentUrl: deployment, origin: profile.publicOrigin,
  });
});

test("the public alias cannot pass on a stale web SHA or another deployment at the same SHA", async () => {
  await assert.rejects(verifyDeployment(profile, deployment, revision, responses({ webRevision: "b".repeat(40) })),
    /Web serves a different revision/);
  await assert.rejects(verifyDeployment(profile, deployment, revision, responses({ webDeployment: "stale.vercel.app" })),
    /Web serves a different deployment/);
});

test("stale API, unavailable API and off-journey web output fail", async () => {
  await assert.rejects(verifyDeployment(profile, deployment, revision, responses({ apiRevision: "b".repeat(40) })),
    /API serves a different revision/);
  await assert.rejects(verifyDeployment(profile, deployment, revision, responses({ apiStatus: 503 })), /HTTP 200/);
  await assert.rejects(verifyDeployment(profile, deployment, revision, responses({ body: "Unavailable" })),
    /expected app content/);
  await assert.rejects(verifyDeployment(profile, "https://example.org", revision, responses()), /Unexpected deployment URL/);
});

test("ignores markers inside comments and does not join markup across comments", async () => {
  const marker = profile.pages[0][1];
  const firstPage = { ...profile, pages: [profile.pages[0]] };
  const splitAt = Math.floor(marker.length / 2);
  for (const body of [
    `<!-- ${marker} -->`,
    `<!-- ${marker}`,
    `${marker.slice(0, splitAt)}<!-- omitted -->${marker.slice(splitAt)}`,
  ]) {
    await assert.rejects(
      verifyDeployment(firstPage, deployment, revision, responses({ body })),
      /expected app content/,
    );
  }
  const before = "<!-- a comment -->";
  await verifyDeployment(firstPage, deployment, revision, responses({ body: before + marker }));
});
