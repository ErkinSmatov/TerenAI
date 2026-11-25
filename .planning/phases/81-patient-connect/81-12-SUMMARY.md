---
phase: 81-patient-connect
plan: 12
subsystem: terendesk-ui
tags: [terendesk, patients, connect-wizard, nextjs]
requires: ["81-11"]
provides: ["страница /patients", "ConnectWizard", "PendingList", "CabinetNav"]
affects: ["81-13"]
key-files:
  created:
    - TerenDesk/app/(cabinet)/patients/page.tsx
    - TerenDesk/components/patients/PendingList.tsx
    - TerenDesk/components/patients/ConnectWizard.tsx
    - TerenDesk/components/cabinet/CabinetNav.tsx
  modified:
    - TerenDesk/components/cabinet/CabinetHeader.tsx
    - TerenDesk/components/cabinet/VerifiedEmpty.tsx
    - TerenDesk/components/auth/CodeInput.tsx
requirements: [INVITE-01, INVITE-03, INVITE-04]
metrics:
  completed: 2026-11-26
---

# Phase 81 Plan 12: раздел «Пациенты» в TerenDesk Summary

Раздел «Пациенты» в TerenDesk: страница `/patients`, мастер подключения (по номеру с кодом из WhatsApp и по 5-значному коду из приложения), список неподтверждённых подключений с отменой, навигация в шапке для verified-врача.

## Коммиты (репозиторий TerenDesk, не отправлены)

- d8c5d06 — страница «Пациенты», PendingList, CabinetNav, правки CabinetHeader и VerifiedEmpty (задача 1)
- 510a521 — ConnectWizard и CodeInput на 5 цифр (задача 2)

## Что сделано

- `/patients`: неверифицированный врач видит PendingScreen или RejectedScreen; verified получает `listPending`. При пустом списке показывается VerifiedEmpty с мастером внутри, при непустом кнопка «Подключить» стоит в заголовке (на экране одна primary-кнопка).
- PendingList: маска номера, статусы «Ждёт установки», «Ждёт подтверждения пациентом», «Истекло» (подпись «Подключите заново»), срок, «Отменить»/«Убрать» с AlertDialog. Полный номер не выводится.
- ConnectWizard: опрос состояния отправки каждые 1,5 с, максимум 60 с, очистка интервала при закрытии и размонтировании. По таймауту показывается «Не удалось подтвердить отправку, отправьте код ещё раз» и «Отправить ещё раз»; поле кода остаётся доступным. Результаты awaiting_patient, awaiting_install, already_connected, unavailable. Редиректы идут через router.replace.
- CodeInput: длина 5 | 6 | 8; для нечётной длины одна группа без разделителя.

## Проверка

`npx tsc --noEmit`, `npm run lint`, `npx vitest run` (57/57) и `npm run build` пройдены; маршрут `/patients` присутствует в выводе build.

## Отклонения от плана

- Коммит задачи 1 сам по себе не собирается: `page.tsx` импортирует ConnectWizard, который коммитится в задаче 2. Сборка проверена на итоговом состоянии обеих задач.
- Кнопка «Отправить новый код» вместо «Отправить код повторно» показывается после любой ошибки подтверждения кода, а не только для code_expired/too_many_attempts. Action не отдаёт код ошибки, а оба варианта вызывают тот же повторный startPhoneAction с тем же номером.
- Кнопка «Подключить» рендерится в одном месте: либо в заголовке, либо внутри VerifiedEmpty.

## Known Stubs

Нет.

## Threat Flags

Нет новых поверхностей: все вызовы идут через Server Actions, в разметку попадает только phoneMasked.

## Self-Check: PASSED

Файлы созданы, коммиты d8c5d06 и 510a521 есть в TerenDesk.
