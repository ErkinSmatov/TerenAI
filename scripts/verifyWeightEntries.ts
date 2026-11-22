import assert from "node:assert/strict";
import {
  WEIGHT_MAX_KG,
  WEIGHT_MIN_KG,
  isWeightValid,
  shouldRecordWeight,
} from "@/lib/weights/weightEntryRules";

// shouldRecordWeight
assert.strictEqual(
  shouldRecordWeight({ previous: 80, next: 80, hasWeightUpdatedAt: false }),
  false
);
assert.strictEqual(
  shouldRecordWeight({ previous: 80, next: 80, hasWeightUpdatedAt: true }),
  true
);
assert.strictEqual(
  shouldRecordWeight({ previous: 80, next: 79.5, hasWeightUpdatedAt: false }),
  true
);
assert.strictEqual(
  shouldRecordWeight({
    previous: 80,
    next: undefined,
    hasWeightUpdatedAt: true,
  }),
  false
);
assert.strictEqual(
  shouldRecordWeight({
    previous: undefined,
    next: 70,
    hasWeightUpdatedAt: false,
  }),
  true
);

// isWeightValid
assert.strictEqual(WEIGHT_MIN_KG, 20);
assert.strictEqual(WEIGHT_MAX_KG, 400);
assert.strictEqual(isWeightValid(20), true);
assert.strictEqual(isWeightValid(400), true);
for (const bad of [19.9, 400.1, NaN, Infinity]) {
  assert.strictEqual(isWeightValid(bad), false);
}

console.log("verifyWeightEntries: OK");
