import assert from 'node:assert/strict';
import {
  checkRateLimit,
  createSlidingWindowRateLimiter,
} from './rateLimit.ts';
import { checkRateLimit as reExportedCheckRateLimit } from './meNetwork.ts';

async function runTests(): Promise<void> {
  let passed = 0;

  // 1. Re-export identity from server/meNetwork.ts preserves shared state and signature
  assert.equal(
    reExportedCheckRateLimit,
    checkRateLimit,
    'meNetwork.ts must re-export the exact shared checkRateLimit function'
  );
  passed += 1;
  console.log('[PASS] 1. meNetwork.ts re-exports exact shared checkRateLimit reference');

  // 2. Deterministic sliding-window allowance, blocking, retryAfterSeconds, and expiry
  let fakeNow = 1_000_000;
  const limiter = createSlidingWindowRateLimiter(() => fakeNow);

  assert.deepEqual(limiter.check('academy-grade:u1', 2, 10_000), { allowed: true });
  fakeNow += 2_000;
  assert.deepEqual(limiter.check('academy-grade:u1', 2, 10_000), { allowed: true });

  fakeNow += 1_000; // t = 1_003_000; oldest = 1_000_000 -> remaining = 7_000ms -> 7s
  assert.deepEqual(limiter.check('academy-grade:u1', 2, 10_000), {
    allowed: false,
    retryAfterSeconds: 7,
  });

  // Separate bucket remains independent
  assert.deepEqual(limiter.check('academy-verify:u1', 2, 10_000), { allowed: true });

  // Once oldest timestamp falls outside windowMs, slot opens again
  fakeNow += 7_000; // t = 1_010_000; now - 1_000_000 === 10_000 (not < windowMs)
  assert.deepEqual(limiter.check('academy-grade:u1', 2, 10_000), { allowed: true });
  passed += 1;
  console.log('[PASS] 2. Sliding-window allowance, blocking, retryAfterSeconds, isolation, and expiry match original semantics');

  // 3. Minimum retryAfterSeconds floor of 1 second
  let subSecNow = 500_000;
  const subSecLimiter = createSlidingWindowRateLimiter(() => subSecNow);
  assert.deepEqual(subSecLimiter.check('floor-test', 1, 1_000), { allowed: true });
  subSecNow += 950; // 50ms remaining -> Math.ceil(0.05) = 1
  assert.deepEqual(subSecLimiter.check('floor-test', 1, 1_000), {
    allowed: false,
    retryAfterSeconds: 1,
  });
  passed += 1;
  console.log('[PASS] 3. Sub-second remaining window rounds retryAfterSeconds up to 1s floor');

  // 4. Default singleton works identically across server & legacy re-export callers
  const uniqueKey = `phase-b1-shared-${Date.now()}-${Math.random()}`;
  assert.deepEqual(checkRateLimit(uniqueKey, 2, 60_000), { allowed: true });
  assert.deepEqual(reExportedCheckRateLimit(uniqueKey, 2, 60_000), { allowed: true });
  const blocked = checkRateLimit(uniqueKey, 2, 60_000);
  assert.equal(blocked.allowed, false);
  if (!blocked.allowed) {
    assert.ok(blocked.retryAfterSeconds >= 1 && blocked.retryAfterSeconds <= 60);
  }
  passed += 1;
  console.log('[PASS] 4. Default singleton enforces shared limit across direct and re-exported imports');

  console.log(`Phase B1 Rate Limiter Summary: ${passed}/4 tests passed.`);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
