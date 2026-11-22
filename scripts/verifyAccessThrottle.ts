import assert from "node:assert/strict";
import {
  ACCESS_LOG_THROTTLE_MS,
  ACCESS_SECTIONS,
  shouldLogAccess,
} from "@/lib/observers/accessLog";

const now = Date.now();
assert.strictEqual(ACCESS_LOG_THROTTLE_MS, 15 * 60_000);
assert.strictEqual(shouldLogAccess(undefined, now), true);
assert.strictEqual(shouldLogAccess(now - 15 * 60_000, now), true);
assert.strictEqual(shouldLogAccess(now - 15 * 60_000 + 1000, now), false);
assert.deepStrictEqual(
  [...ACCESS_SECTIONS],
  ["meals", "glucose", "bloodPressure", "steps", "weight", "history"]
);

console.log("verifyAccessThrottle: OK");
