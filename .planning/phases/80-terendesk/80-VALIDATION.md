---
phase: 80
slug: terendesk
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-11-23
---

# Phase 80 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | CalYo: vitest + convex-test + @edge-runtime/vm (добавляется в Wave 0; сейчас только `scripts/checks/*.check.mjs` на `node:assert`). TerenDesk: vitest |
| **Config file** | none — Wave 0 создаёт `vitest.config.ts` в CalYo (`environment: "edge-runtime"` для `convex/**`) и в TerenDesk |
| **Quick run command** | `node scripts/checks/doctorGate.check.mjs` |
| **Full suite command** | CalYo: `npx vitest run && node scripts/checks/doctorGate.check.mjs && node scripts/checks/observerGate.check.mjs && npx tsc --noEmit && npx eslint .`; TerenDesk: `npm run build && npx vitest run` |
| **Estimated runtime** | ~60 seconds |

---

## Sampling Rate

- **After every task commit:** `node scripts/checks/doctorGate.check.mjs` + `npx tsc --noEmit` + `npx vitest run <затронутый файл>`
- **After every plan wave:** полный набор из Full suite (оба репозитория)
- **Before `/gsd:verify-work`:** Full suite green + ручной e2e-чек-лист (регистрация → TOTP → pending-экран → верификация админом → вход)
- **Max feedback latency:** 90 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 80-XX-XX | — | — | DAUTH-01 | — | Без `doctorSessions` / с просроченным `expiresAt` doctor-функция возвращает `2fa_required` | unit (convex-test) | `npx vitest run convex/doctor/gateway.test.ts -t "2fa"` | ❌ W0 | ⬜ pending |
| 80-XX-XX | — | — | DAUTH-01 | — | TOTP: верный код проходит, повтор шага отклоняется, 6-я ошибка блокирует | unit | `npx vitest run convex/doctor/totp.test.ts` | ❌ W0 | ⬜ pending |
| 80-XX-XX | — | — | DAUTH-01 | — | Секрет TOTP в БД зашифрован, расшифровывается с AAD userId | unit | `npx vitest run convex/utils/totpCrypto.test.ts` | ❌ W0 | ⬜ pending |
| 80-XX-XX | — | — | DAUTH-02 | — | `pending`/`rejected` получают `not_verified`; после `verifyDoctor` проходят | unit | `npx vitest run convex/doctor/gateway.test.ts -t "status"` | ❌ W0 | ⬜ pending |
| 80-XX-XX | — | — | DAUTH-02 | — | Не-админ не может вызвать `admin/*` | unit | `npx vitest run convex/admin/admin.test.ts` | ❌ W0 | ⬜ pending |
| 80-XX-XX | — | — | DAUTH-03 | — | `createClinic`/`linkClinic`/`setRole` пишут `clinicId/clinicRole` и `auditEvents`; роль вне union отклоняется | unit | `npx vitest run convex/admin/admin.test.ts -t "clinic"` | ❌ W0 | ⬜ pending |
| 80-XX-XX | — | — | DAUTH-04 | — | Каждая функция `convex/doctor/**` и `convex/admin/**` построена через wrapper | static | `node scripts/checks/doctorGate.check.mjs` | ❌ W0 | ⬜ pending |
| 80-XX-XX | — | — | DAUTH-04 | — | Отказ создаёт строку аудита и не откатывается | unit | `npx vitest run convex/doctor/gateway.test.ts -t "audit"` | ❌ W0 | ⬜ pending |
| 80-XX-XX | — | — | DAUTH-04 | — | Доступ к пациенту без active `observerLink` отказывает | unit | `npx vitest run convex/doctor/gateway.test.ts -t "link"` | ❌ W0 | ⬜ pending |
| 80-XX-XX | — | — | регресс | — | Вход пациента не линкуется с `doctor-password`-пользователем | unit/manual | `npx vitest run convex/auth.test.ts` | ❌ W0 | ⬜ pending |
| 80-XX-XX | — | — | Критерий 1 | — | TerenDesk собирается | build | `npm run build` (TerenDesk) | ❌ W0 | ⬜ pending |

*Task ID / Plan / Wave уточняются планировщиком после создания PLAN.md.*
*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] vitest + convex-test + @edge-runtime/vm в CalYo, `vitest.config.ts`, скрипт `test` в package.json
- [ ] `convex/doctor/gateway.test.ts`, `totp.test.ts`, `convex/admin/admin.test.ts`, `convex/utils/totpCrypto.test.ts`
- [ ] `scripts/checks/doctorGate.check.mjs` и скрипт в `package.json`
- [ ] Spike: Convex Auth 0.0.90 + Next 16 (middleware/proxy), `createOrUpdateUser` для `doctor-password`
- [ ] Каркас TerenDesk: `create-next-app`, shadcn init, vitest, `npm run build` зелёный
- [ ] Фикстуры: врач pending/verified/rejected, платформенный админ, пациент с active/revoked `observerLinks`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Регистрация → код → профиль → TOTP → кабинет; сессия 12 ч; повторный вход требует TOTP | DAUTH-01 | Сквозной сценарий через браузер и приложение-аутентификатор | Пройти флоу на dev-деплое TerenDesk, проверить повторный вход после истечения сессии |
| Деплой TerenDesk на Vercel (домен terenai-desk.kz) | Критерий 1 | Внешняя инфраструктура | Открыть деплой, убедиться что страница входа рендерится |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 90s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
