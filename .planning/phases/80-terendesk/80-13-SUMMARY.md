---
phase: 80-terendesk
plan: 13
subsystem: ui
tags: [nextjs, admin, server-actions, verification]
requires: [80-08, 80-09, 80-12]
provides:
  - Раздел /admin TerenDesk: заявки, врачи, клиники, карточка врача
  - Server Actions админских мутаций (app/actions/admin.ts)
affects: [80-14, 80-15]
key-files:
  created:
    - app/actions/admin.ts
    - lib/adminGuard.ts
    - app/admin/layout.tsx
    - app/admin/page.tsx
    - app/admin/requests/page.tsx
    - app/admin/doctors/page.tsx
    - "app/admin/doctors/[doctorId]/page.tsx"
    - app/admin/clinics/page.tsx
    - components/admin/AdminNav.tsx
    - components/admin/DoctorsTable.tsx
    - components/admin/DoctorActions.tsx
    - components/admin/CreateClinicDialog.tsx
requirements-completed: [DAUTH-02, DAUTH-03]
completed: 2026-11-23
---

# Phase 80 Plan 13: раздел /admin Summary

Раздел /admin с серверной проверкой isPlatformAdmin и стадии ready, фильтром заявок, карточкой врача (клиника, роль, подтверждение, отказ и сброс 2FA через AlertDialog) и Server Actions с zod-валидацией; все страницы динамические.

## Коммиты (TerenDesk)
- 4a8fbb8: Server Actions, layout, навигация, lib/adminGuard.ts
- 527e520: заявки, врачи, клиники, DoctorsTable, CreateClinicDialog
- d315f6a: карточка врача и DoctorActions

## Проверки
tsc, npm run lint, npm run build (все маршруты /admin динамические), vitest 42 passed. type="file" в карточке врача: 0.

## Deviations from Plan
**1. [Rule 3] lib/adminGuard.ts (redirectDenied)**: общий хелпер отказов шлюза для страниц /admin (not_admin уходит на "/", остальное по routeForStage). В плане не указан.
**2.** Фильтр статусов реализован Link-пилюлями с aria-current, а не Radix Tabs (это навигация по searchParams).
**3.** Выбор клиники и роли применяется сразу (linkClinic/setRole независимы на сервере); verifyDoctor всё равно проверяет clinic_required на сервере.
**4.** Задача 1-3 закоммичены отдельно, но файлы написаны вместе; ручная проверка в браузере не проводилась (нет пользователя-админа, TOTP_ENC_KEY не задан).

## Pending действия пользователя
Prod-деплой и переменные окружения не затрагивались (по указанию). Остаются из 80-08: TOTP_ENC_KEY и AUTH_RESEND_KEY на dev/prod, создание платформенного админа, деплой на prod по ROADMAP.

## Known Stubs
Нет.

## Self-Check: PASSED
