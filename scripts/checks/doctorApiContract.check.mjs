// Сверка манифеста функций TerenDesk с публичными функциями CalYo (Фаза 80, план 14).
// Запуск из корня: node scripts/checks/doctorApiContract.check.mjs
// Путь к TerenDesk: переменная TERENDESK_DIR или ../TerenDesk.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";

const PUBLIC_BUILDERS = [
  "authedQuery",
  "authedMutation",
  "doctorQuery",
  "doctorMutation",
  "verifiedDoctorMutation",
  "adminQuery",
  "adminMutation",
];

const strip = (src) =>
  src
    .split("\n")
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
    .join("\n");

const manifestPath = `${process.env.TERENDESK_DIR ?? "../TerenDesk"}/lib/convexApi.manifest.json`;
if (!existsSync(manifestPath)) {
  console.log("doctorApiContract: SKIP (TerenDesk не найден)");
  process.exit(0);
}

const actual = [];
for (const dir of ["convex/doctor", "convex/admin"]) {
  if (!existsSync(dir)) continue;
  for (const rel of readdirSync(dir, { recursive: true })) {
    const name = String(rel);
    if (!name.endsWith(".ts")) continue;
    // Тесты и фикстуры (две и более точки в имени) не деплоятся.
    if (name.split("/").pop().split(".").length > 2) continue;
    const code = strip(readFileSync(`${dir}/${name}`, "utf8"));
    const m = code.match(/export\s+default\s+(\w+)\s*\(/);
    if (m && PUBLIC_BUILDERS.includes(m[1])) {
      actual.push(`${dir.replace(/^convex\//, "")}/${name.replace(/\.ts$/, "")}:default`);
    }
  }
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const expected = [...manifest.functions].sort();
actual.sort();

const missingInCalyo = expected.filter((n) => !actual.includes(n));
const missingInManifest = actual.filter((n) => !expected.includes(n));
assert.deepEqual(
  { missingInCalyo, missingInManifest },
  { missingInCalyo: [], missingInManifest: [] },
  `doctorApiContract: дрейф. В манифесте TerenDesk, но нет в CalYo: [${missingInCalyo.join(", ")}]; публичные в CalYo, но нет в манифесте: [${missingInManifest.join(", ")}]`
);

console.log("doctorApiContract: OK");
