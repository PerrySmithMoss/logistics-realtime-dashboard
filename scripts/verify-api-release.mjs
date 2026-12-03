import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

export async function verifyApiRelease(origin, revision, request = fetch) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Expected a full release revision');
  const url = new URL('/health/ready', origin);
  for (const method of ['GET', 'HEAD']) {
    const response = await request(url, {
      method,
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.status, 200, `${method} /health/ready must return HTTP 200`);
    assert.equal(response.headers.get('x-app-revision'), revision,
      `${method} /health/ready must report the requested release revision`);
    if (method === 'GET') assert.equal((await response.json()).data?.status, 'UP');
  }
}

export async function waitForApiRelease(origin, revision, request = fetch, wait = () => delay(5000)) {
  assert.match(revision ?? '', /^[a-f0-9]{40}$/, 'Expected a full release revision');
  for (let attempt = 1; ; attempt++) {
    try {
      await verifyApiRelease(origin, revision, request);
      return;
    } catch (error) {
      if (attempt === 6) throw error;
      await wait();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await waitForApiRelease(process.argv[2], process.argv[3]);
  console.log('The GET and HEAD readiness endpoints report the requested API revision.');
}
