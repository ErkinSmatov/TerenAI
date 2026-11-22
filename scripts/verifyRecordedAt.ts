import assert from "node:assert/strict";
import {
  MIN_RECORDED_AT_MS,
  resolveRecordedAt,
} from "@/convex/utils/resolveRecordedAt";
import { getBloodPressureTime } from "@/lib/health/getBloodPressureTime";
import {
  MEASUREMENT_DAY_OPTIONS,
  buildRecordedAt,
  isFutureMeasurement,
} from "@/lib/health/measurementTime";

// resolveRecordedAt
const now = Date.now();
assert.strictEqual(resolveRecordedAt(undefined, now), now);
const twoYearsAgo = now - 2 * 365 * 24 * 60 * 60 * 1000;
assert.strictEqual(resolveRecordedAt(twoYearsAgo, now), twoYearsAgo);
assert.strictEqual(resolveRecordedAt(now + 60_000, now), now + 60_000);
assert.strictEqual(MIN_RECORDED_AT_MS, Date.UTC(2000, 0, 1));
for (const bad of [
  now + 6 * 60_000,
  NaN,
  Infinity,
  0,
  -1,
  Date.UTC(1999, 11, 31),
]) {
  assert.throws(() => resolveRecordedAt(bad, now), /Invalid recordedAt/);
}

// getBloodPressureTime
assert.strictEqual(getBloodPressureTime({ _creationTime: 100 }), 100);
assert.strictEqual(
  getBloodPressureTime({ _creationTime: 100, recordedAt: 50 }),
  50
);

// buildRecordedAt / isFutureMeasurement
assert.ok(MEASUREMENT_DAY_OPTIONS > 0);
const fixedNow = new Date(2026, 10, 22, 12, 0, 0, 0).getTime();
const later = { dayOffset: 0, hour: 23, minute: 59 };
assert.strictEqual(buildRecordedAt(later, fixedNow), fixedNow);
assert.strictEqual(isFutureMeasurement(later, fixedNow), true);
const earlier = { dayOffset: 0, hour: 8, minute: 15 };
assert.strictEqual(isFutureMeasurement(earlier, fixedNow), false);
assert.strictEqual(
  new Date(buildRecordedAt(earlier, fixedNow)).getHours(),
  8
);
const yesterdayLate = new Date(
  buildRecordedAt({ dayOffset: 1, hour: 23, minute: 30 }, fixedNow)
);
assert.strictEqual(yesterdayLate.getDate(), 21);
assert.strictEqual(yesterdayLate.getHours(), 23);
assert.strictEqual(yesterdayLate.getMinutes(), 30);

console.log("verifyRecordedAt: OK");
