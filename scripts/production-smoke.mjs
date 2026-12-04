import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

async function fetchOK(origin, path, request) {
  const response = await request(new URL(path, origin), {
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  assert.equal(response.status, 200, path + " did not return HTTP 200");
  return response;
}

export async function verifyDeployment(profile, deploymentUrl, revision, request = fetch) {
  assert.match(revision ?? "", /^[a-f0-9]{40}$/, "Expected a full Git SHA");
  assert.match(deploymentUrl ?? "", new RegExp("^(?:" + profile.deploymentPattern + ")$"), "Unexpected deployment URL");
  const deployment = new URL(deploymentUrl);
  assert.equal(deployment.origin, deploymentUrl, "Expected an immutable origin");
  assert.equal(deployment.protocol, "https:");

  const origins = profile.protectedDeployment ? [profile.publicOrigin] : [profile.publicOrigin, deploymentUrl];
  for (const origin of origins) {
    for (const [path, marker] of profile.pages) {
      const response = await fetchOK(origin, path, request);
      assert.ok(response.headers.get("x-app-revision") === revision, "Web serves a different revision");
      assert.ok(response.headers.get("x-app-deployment") === deployment.hostname, "Web serves a different deployment");
      const sections = (await response.text()).split(/<!--[\s\S]*?(?:-->|$)/g);
      assert.ok(sections.some(section => section.includes(marker)), path + " did not show the expected app content");
    }
  }

  for (const [origin, path] of profile.health) {
    const response = await fetchOK(origin, path, request);
    assert.ok(response.headers.get("x-app-revision") === revision, "API serves a different revision");
    assert.ok(await profile.healthy(response), "API health check did not pass");
  }
  return { result: "passed", revision, deploymentUrl, origin: profile.publicOrigin };
}

export function runProbe(profile, deploymentUrl, revision) {
  verifyDeployment(profile, deploymentUrl, revision).then(
    (result) => console.log(JSON.stringify(result)),
    (error) => {
      // Assertion messages avoid including live response bodies or headers.
      console.error(error.message);
      process.exitCode = 1;
    },
  );
}

export const profile = {
  publicOrigin: "https://fleet-dashboard-pied.vercel.app",
  deploymentPattern: "^https://fleet-dashboard-[a-z0-9]+-perrysmithmoss-projects\\.vercel\\.app$",
  protectedDeployment: true,
  pages: [["/","Total Vehicles"]],
  health: [["https://fleet-api.perrysmithmoss.com","/health/ready"]],
  healthy: async (response) => (await response.json()).data?.status === "UP",
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runProbe(profile, process.argv[2], process.argv[3]);
}
