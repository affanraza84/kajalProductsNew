import test from "node:test";
import assert from "node:assert/strict";
import { checkRateLimit } from "../lib/rateLimitRules.ts";

test("checkRateLimit allows requests within window and blocks excess requests", () => {
  const key = `test-scope:${Date.now()}`;
  const t0 = 1_700_000_000_000;

  const r1 = checkRateLimit(key, 2, 60_000, t0);
  const r2 = checkRateLimit(key, 2, 60_000, t0 + 100);
  const r3 = checkRateLimit(key, 2, 60_000, t0 + 200);
  const r4AfterWindow = checkRateLimit(key, 2, 60_000, t0 + 61_000);

  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 1);
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 0);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSeconds >= 1);
  assert.equal(r4AfterWindow.allowed, true);
});
