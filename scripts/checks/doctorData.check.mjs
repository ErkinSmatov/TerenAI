// Статическая проверка Фазы 79. Запуск из корня: node scripts/checks/doctorData.check.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = (p) => readFileSync(p, "utf8");

// 1) все писатели ставят пересчёт дневного агрегата
const writers = [
  "convex/meals/createMeal.ts",
  "convex/meals/confirmMeal.ts",
  "convex/meals/updateMeal.ts",
  "convex/meals/updateMealInternal.ts",
  "convex/meals/replaceMealItems.ts",
  "convex/meals/replaceMealItemsInternal.ts",
  "convex/meals/updateMealTotals.ts",
  "convex/meals/retryProcessDetectedItems.ts",
  "convex/glucose/createReading.ts",
  "convex/glucose/deleteReading.ts",
  "convex/utils/importGlucoseBatch.ts",
  "convex/movement/syncDays.ts",
  "convex/bloodPressure/createReading.ts",
  "convex/bloodPressure/deleteReading.ts",
  "convex/utils/recordWeightEntry.ts",
];
for (const f of writers) {
  const src = read(f);
  assert.ok(
    src.includes("scheduleRecalcForTimes(") || src.includes("scheduleDayRecalc("),
    `${f}: нет вызова пересчёта агрегата`
  );
}

// 2) recalcDay только внутренний
const recalc = read("convex/aggregates/recalcDay.ts");
assert.ok(recalc.includes("internalMutation"), "recalcDay: нет internalMutation");
assert.ok(recalc.includes("ctx.db.get(userId)"), "recalcDay: нет ctx.db.get(userId)");
assert.ok(!recalc.includes("= mutation("), "recalcDay: публичная mutation запрещена");

// 3) logAccess: шлюз, дроссель, нет observerId в args
const log = read("convex/observers/logAccess.ts");
const handler = log.indexOf("handler:");
const gate = log.indexOf("await assertObserverAccess(ctx, patientId)");
assert.ok(gate >= 0, "logAccess: нет await assertObserverAccess(ctx, patientId)");
const firstDb = log.indexOf("ctx.db", handler);
assert.ok(firstDb === -1 || gate < firstDb, "logAccess: шлюз должен быть раньше первого ctx.db");
assert.ok(!/observerId:\s*v\./.test(log), "logAccess: observerId не должен приходить в args");
assert.ok(log.includes("shouldLogAccess("), "logAccess: нет shouldLogAccess(");

// 4) deleteUser чистит новые таблицы
const del = read("convex/users/deleteUser.ts");
for (const k of [
  "accessLogs",
  "byObserverId",
  "byPatientIdAndAccessedAt",
  "doctorNotesAsPatient",
  "weightEntries",
  "dailyAggregates",
  "aggregateRecalcQueue",
]) {
  assert.ok(del.includes(k), `deleteUser: нет очистки ${k}`);
}

// 5) запись веса при смене профиля и онбординге
for (const f of ["convex/profiles/updateProfile.ts", "convex/profiles/completeOnboarding.ts"]) {
  assert.ok(read(f).includes("recordWeightEntry("), `${f}: нет recordWeightEntry(`);
}

// 6) давление: recordedAt через resolveRecordedAt, без ...args
const bp = read("convex/bloodPressure/createReading.ts");
assert.ok(bp.includes("resolveRecordedAt("), "bloodPressure/createReading: нет resolveRecordedAt(");
assert.ok(!bp.includes("...args"), "bloodPressure/createReading: ...args запрещён");

// 7) разделы журнала совпадают с валидатором
const sectionsSrc = read("lib/observers/accessLog.ts");
const arr = sectionsSrc.match(/ACCESS_SECTIONS\s*=\s*\[([\s\S]*?)\]\s*as const/);
assert.ok(arr, "lib/observers/accessLog.ts: не найден ACCESS_SECTIONS");
const sections = [...arr[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const table = read("convex/tables/accessLogs.ts");
// Только блок accessSectionValidator: channel/outcome (Фаза 80) не разделы.
const sectionBlock = table.match(/accessSectionValidator\s*=\s*v\.union\(([\s\S]*?)\);/);
assert.ok(sectionBlock, "convex/tables/accessLogs.ts: не найден accessSectionValidator");
const literals = [...sectionBlock[1].matchAll(/v\.literal\("([^"]+)"\)/g)].map((m) => m[1]);
for (const s of sections) {
  assert.ok(literals.includes(s), `convex/tables/accessLogs.ts: нет v.literal("${s}")`);
}
assert.equal(literals.length, sections.length, "accessLogs: число разделов не совпадает с ACCESS_SECTIONS");

// 8) планировщик вызывает внутренний recalcDay
assert.ok(
  read("convex/aggregates/scheduleDayRecalc.ts").includes("internal.aggregates.recalcDay.default"),
  "scheduleDayRecalc: нет internal.aggregates.recalcDay.default"
);

// 9) деплой B давления: чтения по recordedAt
for (const f of ["getWeekReadings", "getMonthReadings", "getAllReadings"]) {
  const src = read(`convex/bloodPressure/${f}.ts`);
  assert.ok(!src.includes("_creationTime"), `bloodPressure/${f}: остался _creationTime`);
  assert.ok(src.includes("byUserIdAndRecordedAt"), `bloodPressure/${f}: нет byUserIdAndRecordedAt`);
}
for (const f of ["convex/observers/getPatientToday.ts", "convex/reports/getMonthlyReport.ts"]) {
  assert.ok(read(f).includes("byUserIdAndRecordedAt"), `${f}: нет byUserIdAndRecordedAt`);
}
for (const f of [
  "app/app/(home)/bloodPressureLog.tsx",
  "components/home/HomeBloodPressureSummary.tsx",
  "components/charts/BloodPressureLineChart.tsx",
]) {
  const src = read(f);
  assert.ok(src.includes("getBloodPressureTime("), `${f}: нет getBloodPressureTime(`);
  assert.ok(!src.includes("reading._creationTime"), `${f}: остался reading._creationTime`);
}

// 10) шаг 2: recordedAt обязателен; история наблюдателя из агрегатов
{
  const bp = read("convex/tables/bloodPressureReadings.ts");
  assert.ok(bp.includes("recordedAt: v.number()"), "bloodPressureReadings: нет recordedAt: v.number()");
  assert.ok(!bp.includes("recordedAt: v.optional"), "bloodPressureReadings: recordedAt всё ещё optional");
  const h = read("convex/observers/getPatientHistory.ts");
  assert.ok(h.includes("dailyAggregates"), "getPatientHistory: нет dailyAggregates");
  assert.ok(!h.includes('query("meals")'), 'getPatientHistory: остался query("meals")');
}

console.log("doctorData.check: OK");
