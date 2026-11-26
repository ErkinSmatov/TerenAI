---
phase: 82
slug: terendesk
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-11-27
---

# Phase 82 — Validation Strategy

> Контракт валидации фазы для выборочной обратной связи во время исполнения. Источник: раздел Validation Architecture в 82-RESEARCH.md.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (оба репо), convex-test через `makeTest` (`convex/test.setup.ts`), фикстуры `convex/test.fixtures.ts` |
| **Config file** | `vitest.config.ts` (CalYo), `/Users/smatov/GitLab/TerenDesk/vitest.config.ts` |
| **Quick run command** | `npx vitest run convex/doctor/patients lib/doctor` (CalYo); `npx vitest run lib` (TerenDesk) |
| **Full suite command** | `npm test` + `npm run check:doctorGate` + `npm run check:doctorApi` + `node scripts/checks/doctorData.check.mjs` (CalYo); `npm test && npm run lint` (TerenDesk) |
| **Estimated runtime** | ~90 секунд |

---

## Sampling Rate

- **After every task commit:** quick run по затронутому каталогу
- **After every plan wave:** full suite обоих репо + `check:*`
- **Before `/gsd:verify-work`:** всё зелёное, `tsc` и `eslint` чистые
- **Max feedback latency:** 120 секунд

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 82-XX-XX | — | — | DPAT-01 | — | Светофор: границы, worst wins, окно 24 ч, no_data 3 дня | unit | `npx vitest run lib/doctor/trafficLight.test.ts` | ❌ W0 | ⬜ pending |
| 82-XX-XX | — | — | DPAT-01 | T-82 BOLA | Список только active-связей этого врача; дедуп аудита 15 мин | convex-test | `npx vitest run convex/doctor/patients/list.test.ts` | ❌ W0 | ⬜ pending |
| 82-XX-XX | — | — | DPAT-02 | T-82 BOLA | Карточка: чужой/неактивный → `no_active_link`; ряды 7/30/90 | convex-test | `npx vitest run convex/doctor/patients/get.test.ts` | ❌ W0 | ⬜ pending |
| 82-XX-XX | — | — | DPAT-02 | T-82 audit | Дедуп accessLogs, denied пишется | convex-test | `npx vitest run convex/doctor/patients/audit.test.ts` | ❌ W0 | ⬜ pending |
| 82-XX-XX | — | — | DPAT-03 | T-82 PII | Нет `photoStorageId`/ссылок/`mealItems` в ответе и аудите | convex-test | `npx vitest run convex/doctor/patients/noPhoto.test.ts` | ❌ W0 | ⬜ pending |
| 82-XX-XX | — | — | DPAT-04 | T-82 BOLA | Заметки: клиника, автор-only edit/delete, отзыв связи скрывает | convex-test | `npx vitest run convex/doctor/notes/notes.test.ts` | ❌ W0 | ⬜ pending |
| 82-XX-XX | — | — | DPAT-04 | T-82 PII | `deleteUser` пациента удаляет заметки | convex-test | `npx vitest run convex/users/deleteUser.test.ts` | проверить | ⬜ pending |
| 82-XX-XX | — | — | DPAT-01..04 | — | Правила R2/R3/R5/R6, манифест TerenDesk | static | `npm run check:doctorGate && npm run check:doctorApi` | ✅ | ⬜ pending |
| 82-XX-XX | — | — | DPAT-01 | — | Расписание опроса: пауза в hidden, backoff | unit (TerenDesk) | `npx vitest run lib/pollingSchedule.test.ts` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky. Task ID уточняются после появления PLAN.md.*

---

## Wave 0 Requirements

- [ ] `lib/doctor/trafficLight.test.ts` — DPAT-01 (нужны утверждённые пороги)
- [ ] фикстуры в `convex/test.fixtures.ts`: пациент с glucose/BP/weight/movement/meals (с `photoStorageId`)
- [ ] `convex/doctor/patients/*.test.ts`, `convex/doctor/notes/*.test.ts`
- [ ] тест нагрузки CGM (лимит чтения мутации Convex)
- [ ] TerenDesk: `lib/pollingSchedule.test.ts`

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Графики, адаптив, доступность | DPAT-02 | В TerenDesk нет e2e-инфраструктуры | Открыть карточку на 375/768/1280 px, проверить переключатель периода, текстовую сводку и таблицу значений |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
