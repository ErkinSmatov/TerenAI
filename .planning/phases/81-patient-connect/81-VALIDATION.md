---
phase: 81
slug: patient-connect
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-11-26
---

# Phase 81 — Validation Strategy

> Контракт валидации фазы: что и как проверяется во время исполнения. Подробная карта «требование → тест» в `81-RESEARCH.md` (раздел Validation Architecture).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | CalYo: vitest 5.1.1 + convex-test 0.0.41 + `@convex-dev/rate-limiter/test` (edge-runtime); TerenDesk: vitest 5.1.1 |
| **Config file** | `/Users/smatov/GitLab/CalYo/vitest.config.ts` (`include: convex/**/*.test.ts`), `/Users/smatov/GitLab/TerenDesk/vitest.config.ts` |
| **Quick run command** | `npx vitest run <затронутый файл> && npm run check:doctorGate && npx tsc --noEmit` (CalYo) |
| **Full suite command** | CalYo: `npx vitest run && npm run check:doctorGate && npm run check:doctorApi && node scripts/checks/observerGate.check.mjs && npx tsc --noEmit && npx eslint .`; TerenDesk: `npx vitest run && npx tsc --noEmit && npx eslint . && npm run build` |
| **Estimated runtime** | ~60 секунд |

---

## Sampling Rate

- **After every task commit:** quick run command
- **After every plan wave:** full suite command обоих репозиториев
- **Before `/gsd:verify-work`:** full suite зелёный; ручной UAT (см. ниже)
- **Max feedback latency:** 60 секунд

---

## Per-Task Verification Map

Заполняется планировщиком по таблице «Phase Requirements -> Test Map» из `81-RESEARCH.md`. Каждая задача плана обязана иметь `<automated>` команду или зависеть от задачи Wave 0.

| Req | Behavior | Test Type | Automated Command | File Exists | Status |
|-----|----------|-----------|-------------------|-------------|--------|
| INVITE-01 | лимит нового номера (20/сутки), верный/неверный/истёкший/заблокированный код, BOLA, отсутствие номера и кода в БД и аудите | unit (convex-test) | `npx vitest run convex/doctor/connect` | ❌ W0 | ⬜ pending |
| INVITE-02 | сопоставление при входе по подтверждённому номеру; «призрак» (неподтверждённый users) не матчится; срок 30 дней | unit | `npx vitest run convex/connect` | ❌ W0 | ⬜ pending |
| INVITE-03 | путь Б: нейтральные ответы, лимиты `observerCode*`; характеризационные тесты `redeemCode` до рефакторинга | unit | `npx vitest run convex/observers/redeemCode.test.ts convex/doctor/connect/redeemPatientCode.test.ts` | ❌ W0 | ⬜ pending |
| INVITE-04 | список только своих строк, маска, отмена, очистка номера при accept/decline/expire/cancel | unit | `npx vitest run convex/doctor/connect convex/connect` | ❌ W0 | ⬜ pending |
| INVITE-05 | ни один путь не создаёт `active`; нет `throw` после списания лимитов (статически); R1–R8; манифест TerenDesk | unit + static | `npm run check:doctorGate && npm run check:doctorApi && node scripts/checks/observerGate.check.mjs` | ✅ (расширить) | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `convex/observers/redeemCode.test.ts` — характеризация до выноса ядра в общий `requestObservation`
- [ ] `convex/test.fixtures.ts` — фикстура `seedPhonePatient(t, phone, { verified })`
- [ ] тесты `convex/doctor/connect/*.test.ts` и `convex/connect/*.test.ts` по таблице выше (заглушки)
- [ ] чистые модули `normalizePhone`/`phoneMask`: `scripts/checks/phone.check.mjs` (по образцу `phoneCountries.check.mjs`) или `include` для `lib/**/*.test.ts` в `vitest.config.ts`
- [ ] обновить `scripts/checks/observerGate.check.mjs` и `doctorGate.check.mjs` под новую структуру файлов
- [ ] новых пакетов для тестов не требуется

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Реальная отправка WhatsApp-кода врачом, повторная отправка с `CustomCode` в 10-минутном окне | INVITE-01 | Поведение Twilio не документировано, нужен реальный номер | в TerenDesk на dev ввести свой номер, получить код, повторить отправку, ввести код |
| Вход пациента по номеру → запрос «Врач · Клиника» → push | INVITE-02, INVITE-05 | Нужно приложение и реальное устройство | зарегистрировать подключение по номеру, поставить приложение/войти по номеру, проверить запрос и push |
| Вход пациента через Google/Apple не ломается (регрессия), код из приложения (путь Б) | INVITE-03 | Приложение на устройстве | ввести код пациента в TerenDesk, проверить `pending` в приложении |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 60s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
