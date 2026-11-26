---
phase: 81-patient-connect
plan: 19
subsystem: TerenDesk (кабинет врача)
tags: [gap-closure, WR-08, connect-wizard]
requirements: [INVITE-01, INVITE-05]
key-files:
  modified:
    - /Users/smatov/GitLab/TerenDesk/components/patients/ConnectWizard.tsx
    - /Users/smatov/GitLab/TerenDesk/lib/connectErrors.ts
    - /Users/smatov/GitLab/TerenDesk/lib/connectErrors.test.ts
    - /Users/smatov/GitLab/TerenDesk/lib/convexApi.ts
metrics:
  completed: 2026-11-26
---

# Phase 81 Plan 19: WR-08, блокировка ввода кода (TerenDesk) Summary

В мастере подключения ввод кода и кнопка «Подтвердить номер» заблокированы, пока код отправляется или отправка не удалась. Ответ сервера `code_sending` показывается своим текстом, а не «Код устарел».

## Коммиты (TerenDesk, main, не запушены)

- `11fc9df` fix(81-19): текст и тип для ответа code_sending (connectErrors.ts, connectErrors.test.ts, convexApi.ts)
- `163f8f2` fix(81-19): блокировка ввода кода в мастере до sent (ConnectWizard.tsx).

## Что сделано

1. `connectMessage("code_sending")` возвращает «Код ещё отправляется. Дождитесь сообщения в WhatsApp и введите код.». В `ConfirmPhoneResult` добавлен `code_sending`. Манифест `convexApi.manifest.json` не менялся. Тесты: новый текст, а `code_expired` по-прежнему «Код устарел. Отправьте новый код.».
2. В `ConnectWizard.tsx` добавлено вычисляемое `codeBlocked = connectionId !== null && (sendState === "sending" || sendState === "failed")`. Оно используется в раннем выходе `confirmCode`, в `disabled` у `CodeInput` и у `SubmitButton`. Состояние `timeout` не блокируется: код мог прийти, сервер сам ответит `code_sending`. Разблокировка при переходе в `sent` происходит автоматически.

## Проверки

`npx tsc --noEmit`, `npm run lint`, `npx vitest run` (58 тестов), `npm run build` зелёные. Ручная проверка поведения вынесена в 81-22 (UAT).

## Отклонения от плана

Нет. Белого списка кодов в `app/actions/connect.ts` нет: `toConnectOutcome` передаёт `code` в `connectMessage` напрямую. `console.*` в мастере не добавлялся.

## Self-Check: PASSED
