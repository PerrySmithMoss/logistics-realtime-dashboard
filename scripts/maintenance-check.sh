#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

export CI=true NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_NODE_ENV=test
export FLEET_API_BASE_URL=http://127.0.0.1:4000 NEXT_PUBLIC_FLEET_API_BASE_URL=http://127.0.0.1:4000
export FLEET_API_INTERNAL_KEY=test-internal-key
export FLEET_STREAM_SIGNING_SECRET=test_stream_signing_secret_32_chars
export SESSION_SIGNING_SECRET=test_session_signing_secret_32_chars

pnpm install --frozen-lockfile
node --test security/picomatch.test.mjs scripts/production-smoke.test.mjs scripts/verify-api-release.test.mjs
node security/picomatch.mjs audit pnpm .
pnpm --filter @fleet/common run build
pnpm --recursive --workspace-concurrency=1 run lint
pnpm --recursive --workspace-concurrency=1 run type-check
pnpm --recursive --workspace-concurrency=1 run test
pnpm --filter server run build
pnpm --filter client run build
FLEET_TEST_BUILT_WEB=1 pnpm --filter client run test:e2e
