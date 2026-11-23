---
phase: 80-terendesk
plan: 12
subsystem: ui
tags: [nextjs, cabinet, stage-guard, status-badge]
requires: [80-09, 80-07]
provides:
  - Кабинет врача (app/(cabinet)) с серверной проверкой стадии
  - Шапка со статусом, клиникой и ролью; экраны pending, rejected, пустой verified
  - lib/labels.ts (clinicRoleLabel, doctorStatusLabel) для /admin (80-13)
affects: [80-13, 80-14]
tech-stack:
  added: []
  patterns: [серверный guard в layout с redirect(routeForStage), повторный getMyProfile в page]
key-files:
  created: [lib/labels.ts, lib/labels.test.ts, "app/(cabinet)/layout.tsx", "app/(cabinet)/page.tsx", components/cabinet/*]
  modified: []
  deleted: [app/page.tsx]
key-decisions:
  - "Админ платформы перенаправляется в /admin по isPlatformAdmin из getMyStage"
requirements-completed: [DAUTH-02, DAUTH-03]
completed: 2026-11-23
---

# Phase 80 Plan 12: кабинет врача Summary

Серверный layout кабинета пускает только стадию ready (иначе redirect по routeForStage, админ уходит в /admin), шапка 64px показывает ФИО, бейдж статуса и для verified клинику с ролью; экраны pending (недоступное + данные только для чтения, без действий), rejected (с «Выйти») и пустой verified.

## Коммиты (TerenDesk, remote нет)

- 849906e (коммит плана 80-11): файлы задачи 1 (labels, StatusBadge, CabinetHeader, layout кабинета, удаление app/page.tsx) попали в этот коммит, см. Deviations
- 96f37b7 feat(80-12): экраны pending, rejected, VerifiedEmpty, HeroBlob, app/(cabinet)/page.tsx

## Проверки

vitest 42 passed (labels 2), npm run lint чистый, npm run build зелёный (маршрут `/` динамический, ƒ). `tsc --noEmit` во время параллельной работы 80-11 показал ошибки только в app/(auth)/totp*, не в файлах плана. PendingScreen: 0 вхождений button.

## Deviations from Plan

**1. [Параллельное выполнение] Общий индекс git.** Файлы задачи 1 были добавлены в индекс (git add) и до моего коммита их захватил коммит 849906e плана 80-11. Отдельного коммита задачи 1 нет; историю не переписывал (чужой параллельный коммит). Задача 2 закоммитована отдельно через pathspec.

**2.** SignOutButton в DropdownMenuItem asChild (onSelect preventDefault), чтобы меню не закрывалось до завершения выхода.

## Known Stubs

Нет. VerifiedEmpty осознанно пустой (список пациентов в Фазе 82).

## Self-Check: PASSED
