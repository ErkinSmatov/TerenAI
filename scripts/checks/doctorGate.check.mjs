// Статическая проверка шлюза врача TerenDesk (Фаза 80, план 04, D-14).
// Запуск из корня: node scripts/checks/doctorGate.check.mjs
import { existsSync, readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";

const GATEWAY = "convex/doctor/gateway.ts";
const BUILDERS = [
  "authedQuery",
  "authedMutation",
  "doctorQuery",
  "doctorMutation",
  "verifiedDoctorMutation",
  "adminQuery",
  "adminMutation",
];
const INTERNALS = ["internalQuery", "internalMutation", "internalAction"];

// Строки-комментарии не участвуют в проверках.
const strip = (src) =>
  src
    .split("\n")
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join("\n");

const files = [];
for (const dir of ["convex/doctor", "convex/admin"]) {
  if (!existsSync(dir)) continue;
  for (const rel of readdirSync(dir, { recursive: true })) {
    const name = String(rel);
    if (!name.endsWith(".ts")) continue;
    const base = name.split("/").pop();
    // Тесты и фикстуры (две и более точки в имени) не деплоятся.
    if (base.split(".").length > 2) continue;
    const path = `${dir}/${name}`;
    files.push({ path, dir, code: strip(readFileSync(path, "utf8")) });
  }
}
assert.ok(files.some((f) => f.path === GATEWAY), "нет convex/doctor/gateway.ts");

for (const { path, dir, code } of files) {
  const isGateway = path === GATEWAY;

  // R1: query/mutation/action/httpAction из _generated/server только в gateway.ts.
  if (!isGateway) {
    for (const m of code.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*["'][^"']*_generated\/server["']/g)) {
      const names = m[1].split(",").map((s) => s.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]);
      const bad = names.filter((n) => ["query", "mutation", "action", "httpAction"].includes(n));
      assert.equal(bad.length, 0, `R1 ${path}: импорт ${bad.join(", ")} из _generated/server запрещён, используйте билдеры шлюза`);
    }
  }

  // R2: export default определён билдером шлюза или internal-функцией.
  if (!isGateway) {
    const m = code.match(/export\s+default\s+(\w+)\s*\(/);
    assert.ok(m, `R2 ${path}: нет export default <builder>(...)`);
    assert.ok(
      [...BUILDERS, ...INTERNALS].includes(m[1]),
      `R2 ${path}: export default создан через ${m[1]}, разрешены ${[...BUILDERS, ...INTERNALS].join(", ")}`
    );
  }

  // R3: актор не принимается аргументом.
  assert.ok(
    !/(userId|observerId|actorUserId|adminId):\s*v\./.test(code),
    `R3 ${path}: userId/observerId/actorUserId/adminId нельзя принимать аргументами`
  );
  if (dir === "convex/doctor") {
    assert.ok(!/doctorId:\s*v\./.test(code), `R3 ${path}: в convex/doctor/** doctorId нельзя принимать аргументом`);
  }

  // R4: после writeAudit( до ближайшего return нет throw (иначе аудит откатится).
  if (isGateway) {
    const re = /writeAudit\(/g;
    let m;
    while ((m = re.exec(code))) {
      if (/function\s+$/.test(code.slice(0, m.index))) continue;
      const rest = code.slice(m.index);
      const ret = rest.search(/\breturn\b/);
      const seg = ret === -1 ? rest : rest.slice(0, ret);
      assert.ok(!/\bthrow\b/.test(seg), `R4 ${path}: throw после writeAudit( откатит запись аудита`);
    }
  }

  // R5: accessPatient( только в verifiedDoctorMutation и раньше первого ctx.db.
  if (!isGateway && code.includes("accessPatient(")) {
    assert.ok(code.includes("verifiedDoctorMutation"), `R5 ${path}: accessPatient( допустим только в verifiedDoctorMutation`);
    const handler = code.indexOf("handler");
    const gate = code.indexOf("await accessPatient(", handler);
    assert.ok(gate >= 0, `R5 ${path}: нет await accessPatient( в handler`);
    const firstDb = code.indexOf("ctx.db", handler);
    assert.ok(firstDb === -1 || gate < firstDb, `R5 ${path}: await accessPatient( должен быть раньше первого ctx.db`);
  }

  // R6: журналы неизменяемы.
  if (code.includes("auditEvents") || code.includes("accessLogs")) {
    assert.ok(
      !/ctx\.db\.(delete|patch|replace)\b/.test(code),
      `R6 ${path}: ctx.db.delete/patch/replace запрещены в файлах, работающих с auditEvents/accessLogs`
    );
  }

  // R7: verifiedDoctorQuery не существует; platformAdmins пишется только internalMutation.
  assert.ok(!/export\s+(const|function)\s+verifiedDoctorQuery\b/.test(code), `R7 ${path}: verifiedDoctorQuery запрещён (D-15)`);
  if (code.includes('ctx.db.insert("platformAdmins"')) {
    assert.ok(
      code.includes("internalMutation") && !BUILDERS.some((b) => code.includes(b)),
      `R7 ${path}: insert в platformAdmins допустим только в internalMutation`
    );
  }

  // R8: секреты и URI не логируются.
  assert.ok(!/console\.log/.test(code), `R8 ${path}: console.log запрещён`);
  assert.ok(!code.includes("otpauth://"), `R8 ${path}: otpauth:// не должен встречаться в коде функций`);

  // R9 (Фаза 81, INVITE-05, T-78-19): функции подключения пациента врачом.
  if (path.startsWith("convex/doctor/connect/")) {
    // (a) лимитеры вызываются без throws, ok проверяется вручную.
    assert.ok(!/throws:\s*true/.test(code), `R9 ${path}: throws: true запрещён, проверяйте ok вручную`);
    // (b) после rateLimiter.limit( нет throw: исключение откатит записи лимитера и attempts.
    const lim = code.indexOf("rateLimiter.limit(");
    if (lim !== -1) {
      assert.ok(!/\bthrow\b/.test(code.slice(lim)), `R9 ${path}: throw после rateLimiter.limit( откатит списание лимита`);
    }
    // (c) запись status "active" в базу запрещена (согласие пациента обязательно).
    assert.ok(
      !/\b(insert|patch|replace|patchPairLinks)\([^)]*status:\s*"active"/s.test(code),
      `R9 ${path}: запись status "active" через insert/patch/replace/patchPairLinks запрещена`
    );
    assert.ok(
      !/\b(?:const|let|var)\s+\w+\s*(?::[^=]+)?=\s*\{[^}]*status:\s*"active"\s*[,}]/s.test(code),
      `R9 ${path}: объект со status "active" в переменной запрещён (обход insert/patch)`
    );
  }
}

console.log("doctorGate: OK");
