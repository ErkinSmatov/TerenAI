import assert from "node:assert/strict";
import {
  isValidDateKey,
  isValidTimezoneOffset,
  localDateKey,
  localDayRangeFromKey,
} from "@/lib/aggregates/dayKey";
import {
  computeDayAggregate,
  type DayAggregateSources,
} from "@/lib/aggregates/computeDayAggregate";

const empty: DayAggregateSources = {
  meals: [],
  glucose: [],
  bloodPressure: [],
  movement: null,
  weights: [],
};

// dayKey
assert.strictEqual(localDateKey(Date.UTC(2026, 10, 21, 23, 30), -180), "2026-11-22");
const range = localDayRangeFromKey("2026-11-22", -180);
assert.strictEqual(range.startUtc, Date.UTC(2026, 10, 21, 21, 0));
assert.strictEqual(range.endUtc, range.startUtc + 86_400_000);
for (const off of [-180, 0, 300]) {
  for (const ms of [
    Date.UTC(2026, 0, 1, 0, 0),
    Date.UTC(2026, 2, 29, 1, 30),
    Date.UTC(2026, 5, 15, 12, 0),
    Date.UTC(2026, 10, 22, 23, 59),
    Date.UTC(2026, 11, 31, 23, 59, 59),
  ]) {
    const r = localDayRangeFromKey(localDateKey(ms, off), off);
    assert.ok(r.startUtc <= ms && ms < r.endUtc);
  }
}
assert.strictEqual(isValidDateKey("2026-11-22"), true);
for (const bad of ["2026-13-01", "2026-11-2", "abc"]) {
  assert.strictEqual(isValidDateKey(bad), false);
}
assert.strictEqual(isValidTimezoneOffset(-180), true);
for (const bad of [841, 1.5, NaN]) {
  assert.strictEqual(isValidTimezoneOffset(bad), false);
}

// пустой день
assert.strictEqual(computeDayAggregate(empty), null);

// блюда: error/deleted исключаются, округления
const macro = (calories: number, protein: number, fat: number, carbs: number) => ({
  calories,
  protein,
  fat,
  carbs,
});
const mealsAgg = computeDayAggregate({
  ...empty,
  meals: [
    { status: "done", totalMacros: macro(250.4, 10.04, 5.04, 20.04) },
    { status: "done", totalMacros: macro(100.3, 1.02, 1.02, 1.02) },
    { status: "error", totalMacros: macro(999, 99, 99, 99) },
    { status: "deleted", totalMacros: macro(999, 99, 99, 99) },
  ],
});
assert.ok(mealsAgg);
assert.strictEqual(mealsAgg.mealsCount, 2);
assert.strictEqual(mealsAgg.calories, 351);
assert.strictEqual(mealsAgg.protein, 11.1);
assert.strictEqual(mealsAgg.fat, 6.1);
assert.strictEqual(mealsAgg.carbs, 21.1);

// блюдо без totalMacros считается нулём
const noMacro = computeDayAggregate({
  ...empty,
  meals: [{ status: "pending" }],
});
assert.ok(noMacro);
assert.strictEqual(noMacro.mealsCount, 1);
assert.strictEqual(noMacro.calories, 0);

// глюкоза: единица самого свежего показания
const glucoseReadings = [
  { value: 5.5, unit: "mmol/L" as const, recordedAt: 1000 },
  { value: 100, unit: "mg/dL" as const, recordedAt: 4000 },
  { value: 110, unit: "mg/dL" as const, recordedAt: 3000 },
  { value: 121, unit: "mg/dL" as const, recordedAt: 2000 },
];
const gAgg = computeDayAggregate({ ...empty, glucose: glucoseReadings });
assert.ok(gAgg?.glucose);
assert.deepStrictEqual(gAgg.glucose, {
  unit: "mg/dL",
  average: 110.3,
  min: 100,
  max: 121,
  count: 3,
});

// давление
const bpAgg = computeDayAggregate({
  ...empty,
  bloodPressure: [
    { systolic: 120, diastolic: 80, pulse: 60, recordedAt: 1000, _creationTime: 1 },
    { systolic: 125, diastolic: 85, recordedAt: 3000, _creationTime: 2 },
    { systolic: 130, diastolic: 90, pulse: 71, _creationTime: 2000 },
  ],
});
assert.ok(bpAgg?.bloodPressure);
assert.strictEqual(bpAgg.bloodPressure.count, 3);
assert.strictEqual(bpAgg.bloodPressure.avgSystolic, 125);
assert.strictEqual(bpAgg.bloodPressure.avgDiastolic, 85);
assert.strictEqual(bpAgg.bloodPressure.avgPulse, 66);
assert.strictEqual(bpAgg.bloodPressure.lastSystolic, 125);
assert.strictEqual(bpAgg.bloodPressure.lastDiastolic, 85);
assert.strictEqual(bpAgg.bloodPressure.lastPulse, undefined);
assert.strictEqual(bpAgg.bloodPressure.lastRecordedAt, 3000);

// давление без пульса вообще
const bpNoPulse = computeDayAggregate({
  ...empty,
  bloodPressure: [{ systolic: 120, diastolic: 80, _creationTime: 5 }],
});
assert.ok(bpNoPulse?.bloodPressure);
assert.strictEqual("avgPulse" in bpNoPulse.bloodPressure, false);
assert.strictEqual("lastPulse" in bpNoPulse.bloodPressure, false);
assert.strictEqual(bpNoPulse.bloodPressure.lastRecordedAt, 5);

// вес и движение
const wmAgg = computeDayAggregate({
  ...empty,
  movement: { steps: 5000, activeEnergyKcal: 300, distanceMeters: 4000 },
  weights: [
    { weight: 80, recordedAt: 1000 },
    { weight: 79.5, recordedAt: 2000 },
  ],
});
assert.ok(wmAgg);
assert.strictEqual(wmAgg.weight, 79.5);
assert.strictEqual(wmAgg.steps, 5000);
assert.strictEqual(wmAgg.activeEnergyKcal, 300);
assert.strictEqual(wmAgg.distanceMeters, 4000);

// только вес — день не пустой
const onlyWeight = computeDayAggregate({
  ...empty,
  weights: [{ weight: 70, recordedAt: 1 }],
});
assert.ok(onlyWeight);
assert.strictEqual(onlyWeight.mealsCount, 0);

// нет undefined-значений
const hasUndefined = (o: object): boolean =>
  Object.values(o).some(
    (value) =>
      value === undefined ||
      (typeof value === "object" && value !== null && hasUndefined(value as object))
  );
assert.strictEqual(hasUndefined(mealsAgg), false);
assert.strictEqual(hasUndefined(bpAgg), false);
assert.strictEqual(hasUndefined(bpNoPulse), false);
assert.strictEqual(hasUndefined(wmAgg), false);
assert.strictEqual(hasUndefined(onlyWeight), false);

// эквивалентность с getPatientHistory (копия алгоритма)
const eqMeals = [
  { status: "done" as const, totalMacros: macro(310.6, 1, 1, 1) },
  { status: "pending" as const, totalMacros: macro(120.2, 1, 1, 1) },
  { status: "done" as const },
];
const eqReadings = [
  { value: 6.1, unit: "mmol/L" as const, recordedAt: 100 },
  { value: 7.4, unit: "mmol/L" as const, recordedAt: 400 },
  { value: 140, unit: "mg/dL" as const, recordedAt: 200 },
  { value: 5.2, unit: "mmol/L" as const, recordedAt: 300 },
];
const sortedReadings = [...eqReadings].sort((a, b) => b.recordedAt - a.recordedAt);
const refUnit = sortedReadings[0].unit;
const refValues = sortedReadings
  .filter((reading) => reading.unit === refUnit)
  .map((reading) => reading.value);
const refSum = refValues.reduce((acc, value) => acc + value, 0);
const refGlucose = {
  unit: refUnit,
  average: Math.round((refSum / refValues.length) * 10) / 10,
  min: Math.min(...refValues),
  max: Math.max(...refValues),
  count: refValues.length,
};
const refCalories = Math.round(
  eqMeals.reduce((sum, meal) => sum + (meal.totalMacros?.calories ?? 0), 0)
);
const eqAgg = computeDayAggregate({ ...empty, meals: eqMeals, glucose: eqReadings });
assert.ok(eqAgg);
assert.strictEqual(eqAgg.mealsCount, eqMeals.length);
assert.strictEqual(eqAgg.calories, refCalories);
assert.deepStrictEqual(eqAgg.glucose, refGlucose);

console.log("verifyDailyAggregates: OK");
