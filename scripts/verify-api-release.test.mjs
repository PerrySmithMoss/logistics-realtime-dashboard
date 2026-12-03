import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyApiRelease, waitForApiRelease } from './verify-api-release.mjs';

const origin = 'https://fleet-api.example.test';
const revision = 'a'.repeat(40);

function fixture(overrides = {}) {
  return async (url, { method, cache, redirect }) => {
    assert.equal(url.href, `${origin}/health/ready`);
    assert.equal(cache, 'no-store');
    assert.equal(redirect, 'manual');
    const { status = 200, stamp = revision, body = '{"data":{"status":"UP"}}' } = overrides[method] ?? {};
    return new Response(method === 'GET' ? body : null, {
      status,
      headers: stamp ? { 'x-app-revision': stamp } : {},
    });
  };
}

test('GET and HEAD must both identify the requested revision', async () => {
  const methods = [];
  await verifyApiRelease(origin, revision, (url, options) => {
    methods.push(options.method);
    return fixture()(url, options);
  });
  assert.deepEqual(methods, ['GET', 'HEAD']);
});

test('a healthy stale release or unstamped rollback is rejected', async () => {
  await assert.rejects(verifyApiRelease(origin, revision, fixture({ GET: { stamp: 'b'.repeat(40) } })),
    /GET \/health\/ready must report the requested release revision/);
  await assert.rejects(verifyApiRelease(origin, revision, fixture({ HEAD: { stamp: null } })),
    /HEAD \/health\/ready must report the requested release revision/);
});

test('an unavailable or unhealthy API is rejected even if its revision matches', async () => {
  await assert.rejects(verifyApiRelease(origin, revision, fixture({ HEAD: { status: 503 } })),
    /HEAD \/health\/ready must return HTTP 200/);
  await assert.rejects(verifyApiRelease(origin, revision, fixture({ GET: { body: '{"data":{"status":"DOWN"}}' } })),
    { code: 'ERR_ASSERTION' });
});

test('release verification retries both methods after a transient HEAD failure', async () => {
  const methods = [];
  const request = (url, options) => {
    methods.push(options.method);
    return fixture(methods.length === 2 ? { HEAD: { status: 503 } } : {})(url, options);
  };
  let waited = 0;
  await waitForApiRelease(origin, revision, request, async () => { waited++; });
  assert.deepEqual(methods, ['GET', 'HEAD', 'GET', 'HEAD']);
  assert.equal(waited, 1);
});

test('release verification stops retrying when a stale deployment persists', async () => {
  let waited = 0;
  await assert.rejects(waitForApiRelease(origin, revision, fixture({ GET: { stamp: 'b'.repeat(40) } }),
    async () => { waited++; }), /requested release revision/);
  assert.equal(waited, 5);
});
