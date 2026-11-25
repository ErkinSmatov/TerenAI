// Статическая проверка шлюза доступа наблюдателя и проверок роли (Фаза 78, план 04).
// Запуск из корня: node scripts/checks/observerGate.check.mjs
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const read = (p) => readFileSync(p, "utf8");

const auth = read("convex/utils/observerAuth.ts");
assert.ok(auth.includes("links.some(isActiveLink)"), "observerAuth: нет links.some(isActiveLink)");
assert.ok(auth.includes(".collect()"), "observerAuth: нет .collect()");
const authCode = auth
  .split("\n")
  .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
  .join("\n");
assert.ok(!authCode.includes(".first()"), "observerAuth: .first() запрещён, доступ решает любая активная строка");

for (const f of ["convex/observers/getPatientToday.ts", "convex/observers/getPatientHistory.ts"]) {
  const src = read(f);
  const gate = src.indexOf("await assertObserverAccess(ctx, patientId)");
  assert.ok(gate >= 0, `${f}: нет await assertObserverAccess(ctx, patientId)`);
  const handler = src.indexOf("handler:");
  const firstDb = src.indexOf("ctx.db", handler);
  assert.ok(firstDb === -1 || gate < firstDb, `${f}: шлюз должен быть раньше первого чтения ctx.db`);
}

const revoke = read("convex/observers/revokeLink.ts");
assert.ok(!revoke.includes("ctx.db.delete"), "revokeLink: физическое удаление запрещено (D-09)");

const respond = read("convex/observers/respondToRequest.ts");
assert.ok(respond.includes("link.patientId !== callerId"), "respondToRequest: нет проверки роли пациента");
const cancel = read("convex/observers/cancelRequest.ts");
assert.ok(cancel.includes("link.observerId !== callerId"), "cancelRequest: нет проверки роли наблюдателя");

for (const [name, src] of [
  ["respondToRequest", respond],
  ["cancelRequest", cancel],
  ["revokeLink", revoke],
]) {
  assert.ok(
    !/(observerId|patientId):\s*v\./.test(src),
    `${name}: observerId/patientId нельзя принимать аргументами`
  );
}

const observed = read("convex/observers/getObservedPatients.ts");
const firstDbGet = observed.indexOf("ctx.db.get(");
assert.ok(firstDbGet >= 0, "getObservedPatients: нет ctx.db.get(");
const pendingIdx = observed.indexOf('status === "pending"');
assert.ok(pendingIdx >= 0 && pendingIdx < firstDbGet, "getObservedPatients: ветка pending должна быть раньше первого ctx.db.get(");
const pickIdx = observed.indexOf("pickEffectiveLink(");
assert.ok(pickIdx >= 0 && pickIdx < firstDbGet, "getObservedPatients: pickEffectiveLink( должен быть раньше первого ctx.db.get(");

const redeem = read("convex/observers/redeemCode.ts");
const limitIdx = redeem.indexOf("rateLimiter.limit");
const catchIdx = redeem.indexOf("} catch");
assert.ok(limitIdx >= 0 && catchIdx > limitIdx, "redeemCode: не найден участок после rateLimiter.limit");
assert.ok(
  !redeem.slice(limitIdx, catchIdx).includes("throw new Error("),
  "redeemCode: после списания лимитов бросать ошибку нельзя (откатит лимиты), возвращайте { ok: false }"
);

assert.ok(
  observed.includes("supportsPending !== true"),
  "getObservedPatients: pending должен отдаваться только клиентам с supportsPending (старое приложение 1.2.1(24) падает на заглушке)"
);

assert.ok(
  !/[^\w]failure\(/.test(redeem.slice(limitIdx, catchIdx)),
  "redeemCode: после списания лимитов используйте failureCharged(), а не failure() — она бросает Error в legacy-ветке и откатывает лимитеры (T-78-19)"
);

// Фаза 81, план 03: ядро requestObservation и convex/connect/**.
const stripComments = (src) =>
  src
    .split("\n")
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join("\n");

// Запись status "active" в базу: объект внутри insert/patch/replace/patchPairLinks
// либо объект со status "active", присвоенный переменной (обход через переменную).
// Типы ("pending" | "active"), возвращаемые значения и сравнения не флагуются.
const writesActive = (stripped) =>
  /\b(insert|patch|replace|patchPairLinks)\([^)]*status:\s*"active"/s.test(stripped) ||
  /\b(?:const|let|var)\s+\w+\s*(?::[^=]+)?=\s*\{[^}]*status:\s*"active"\s*[,}]/s.test(stripped);

const reqObs = stripComments(read("convex/observers/utils/requestObservation.ts"));
assert.ok(!/\bthrow\b/.test(reqObs), "requestObservation: throw запрещён, ядро вызывается после списания лимитов");
assert.ok(reqObs.includes("resolveTransition("), "requestObservation: нет resolveTransition(");
assert.ok(reqObs.includes('status: "pending"'), 'requestObservation: нет status: "pending"');
assert.ok(!writesActive(reqObs), 'requestObservation: запись status "active" запрещена (согласие даёт пациент)');
assert.ok(
  redeem.includes("requestObservation(ctx"),
  "redeemCode: создание запроса должно идти через ядро requestObservation(ctx"
);

function listTs(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listTs(full));
    else if (name.endsWith(".ts") && name.split(".").length <= 2) out.push(full);
  }
  return out;
}

if (existsSync("convex/connect")) {
  for (const f of listTs("convex/connect")) {
    const code = stripComments(read(f));
    assert.ok(!writesActive(code), `${f}: запись status "active" запрещена`);
    assert.ok(!/throws:\s*true/.test(code), `${f}: throws: true запрещён, проверяйте ok вручную`);
    assert.ok(!code.includes("console.log"), `${f}: console.log запрещён`);
  }
}

console.log("observerGate.check: OK");
